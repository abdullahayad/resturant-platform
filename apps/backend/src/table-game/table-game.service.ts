import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { CustomersService } from '../customers/customers.service';
import { baghdadClock } from '../common/baghdadTime';
import { isPromotionLiveNow } from '../promotions/promotion-pricing';
import type { PartnerJwtPayload } from '../auth/jwt-payload';
import {
  FILL_TEMPLATE_KEYS,
  QUESTIONS_PER_PHASE,
  TABLE_GAME_COLOURS,
  TABLE_GAME_TEMPLATES,
  TEMPLATE_KEYS,
  buildTemplate,
  type BuiltQuestion,
  type GameContext,
  type Rng,
} from './table-game-templates';

export const TABLE_GAME_FLAG = 'tableGame';
// The user's rule: a person can play at most twice a day at one restaurant.
export const MAX_GAMES_PER_DAY = 2;
export const MAX_PLAYERS = 12;
const PRICE_FRESH_DAYS = 30;

export interface TableGameSettingsInput {
  isActive: boolean;
  prizeType: 'FREE_ITEM' | 'PERCENT_OFF';
  prizeItemEn: string;
  prizeItemAr: string;
  prizePercent: number | null;
  prizesPerDay: number;
  championPerkEn: string;
  championPerkAr: string;
  floors: number | null;
  tables: number | null;
  yearOpened: number | null;
  chairColour: string | null;
  staffColour: string | null;
  signatureDishId: string | null;
}

export interface QuestionInput {
  text: string;
  choices: string[];
  correctIndex: number;
  isActive?: boolean;
}

// Same seed -> same preview, so the sample in the partner app doesn't jump
// around every time the screen reloads.
function seeded(seed: number): Rng {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const DEFAULT_SETTINGS = {
  isActive: false,
  prizeType: 'FREE_ITEM' as const,
  prizeItemEn: '',
  prizeItemAr: '',
  prizePercent: null,
  prizesPerDay: 3,
  championPerkEn: '',
  championPerkAr: '',
  selectedTemplates: [] as string[],
  floors: null,
  tables: null,
  yearOpened: null,
  chairColour: null,
  staffColour: null,
  signatureDishId: null,
};

// The restaurant side of the table game: settings and prize, game facts,
// phase 3 questions (ready-made templates + the restaurant's own, which an
// admin approves first) and Group Scan. The customer game will read
// gameQuestions() when a game starts.
@Injectable()
export class TableGameService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly flags: FeatureFlagsService,
    private readonly customers: CustomersService,
  ) {}

  // ---- partner: setup ---------------------------------------------------

  async overview(restaurantId: string, now = new Date()) {
    const [row, questions, ctx] = await Promise.all([
      this.prisma.db.tableGameSettings.findUnique({ where: { restaurantId } }),
      this.prisma.db.tableGameQuestion.findMany({ where: { restaurantId }, orderBy: { createdAt: 'desc' } }),
      this.context(restaurantId, now),
    ]);
    const settings = row ?? { restaurantId, ...DEFAULT_SETTINGS };
    const selected = new Set(settings.selectedTemplates);
    const templates = TABLE_GAME_TEMPLATES.map((t, i) => {
      const sample = buildTemplate(t.key, ctx, seeded(i + 7));
      return {
        key: t.key,
        group: t.group,
        label: t.label,
        needs: t.needs,
        selected: selected.has(t.key),
        available: !!sample,
        sample,
      };
    });
    const readyTemplates = templates.filter((t) => t.selected && t.available).length;
    const approvedOwn = questions.filter((q) => q.status === 'APPROVED' && q.isActive).length;
    const chosen = readyTemplates + approvedOwn;
    return {
      settings,
      templates,
      questions,
      colours: TABLE_GAME_COLOURS,
      dishes: ctx.dishes.map((d) => ({ id: d.id, nameEn: d.nameEn, nameAr: d.nameAr })),
      summary: {
        readyTemplates,
        approvedOwn,
        pendingOwn: questions.filter((q) => q.status === 'PENDING').length,
        perGame: QUESTIONS_PER_PHASE,
        // Fewer than 10 chosen: the game tops up with automatic menu questions.
        autoFill: Math.max(0, QUESTIONS_PER_PHASE - chosen),
        priceFresh: ctx.priceFresh,
      },
    };
  }

  async updateSettings(restaurantId: string, input: TableGameSettingsInput) {
    const data = {
      isActive: input.isActive,
      prizeType: input.prizeType,
      prizeItemEn: input.prizeItemEn.trim(),
      prizeItemAr: input.prizeItemAr.trim(),
      prizePercent: input.prizeType === 'PERCENT_OFF' ? input.prizePercent : null,
      prizesPerDay: input.prizesPerDay,
      championPerkEn: input.championPerkEn.trim(),
      championPerkAr: input.championPerkAr.trim(),
      floors: input.floors,
      tables: input.tables,
      yearOpened: input.yearOpened,
      chairColour: input.chairColour,
      staffColour: input.staffColour,
      signatureDishId: input.signatureDishId,
    };
    if (data.isActive) {
      if (data.prizeType === 'FREE_ITEM' && (!data.prizeItemEn || !data.prizeItemAr)) {
        throw new BadRequestException('Write the prize in both languages');
      }
      if (data.prizeType === 'PERCENT_OFF' && !data.prizePercent) throw new BadRequestException('Choose the discount');
    }
    for (const c of [data.chairColour, data.staffColour]) {
      if (c && !TABLE_GAME_COLOURS[c]) throw new BadRequestException('Unknown colour');
    }
    if (data.yearOpened && data.yearOpened > new Date().getFullYear()) throw new BadRequestException('Year opened is in the future');
    if (data.signatureDishId) {
      const dish = await this.prisma.db.dish.findFirst({ where: { id: data.signatureDishId, restaurantId }, select: { id: true } });
      if (!dish) throw new BadRequestException('Unknown dish');
    }
    return this.prisma.db.tableGameSettings.upsert({
      where: { restaurantId },
      create: { restaurantId, ...data },
      update: data,
    });
  }

  async setTemplates(restaurantId: string, keys: string[]) {
    const selectedTemplates = [...new Set(keys)].filter((k) => TEMPLATE_KEYS.has(k));
    return this.prisma.db.tableGameSettings.upsert({
      where: { restaurantId },
      create: { restaurantId, selectedTemplates },
      update: { selectedTemplates },
    });
  }

  async createQuestion(restaurantId: string, input: QuestionInput) {
    const clean = this.cleanQuestion(input);
    return this.prisma.db.tableGameQuestion.create({ data: { restaurantId, ...clean, isActive: input.isActive ?? true } });
  }

  // Changing the wording or answers sends it back to admin; only switching
  // it on/off keeps its approval.
  async updateQuestion(restaurantId: string, id: string, input: Partial<QuestionInput>) {
    const q = await this.prisma.db.tableGameQuestion.findFirst({ where: { id, restaurantId } });
    if (!q) throw new NotFoundException('Question not found');
    const contentChanged = input.text !== undefined || input.choices !== undefined || input.correctIndex !== undefined;
    const clean = contentChanged
      ? this.cleanQuestion({
          text: input.text ?? q.text,
          choices: input.choices ?? q.choices,
          correctIndex: input.correctIndex ?? q.correctIndex,
        })
      : {};
    return this.prisma.db.tableGameQuestion.update({
      where: { id },
      data: {
        ...clean,
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(contentChanged ? { status: 'PENDING' as const, rejectionReason: null, reviewedAt: null } : {}),
      },
    });
  }

  async deleteQuestion(restaurantId: string, id: string) {
    const { count } = await this.prisma.db.tableGameQuestion.deleteMany({ where: { id, restaurantId } });
    if (!count) throw new NotFoundException('Question not found');
    return { deleted: true };
  }

  private cleanQuestion(input: QuestionInput) {
    const text = input.text.trim();
    const choices = input.choices.map((c) => c.trim());
    if (text.length < 5) throw new BadRequestException('Write the question');
    if (choices.length < 2 || choices.length > 4 || choices.some((c) => !c)) {
      throw new BadRequestException('Give 2 to 4 answers');
    }
    if (new Set(choices.map((c) => c.toLowerCase())).size !== choices.length) {
      throw new BadRequestException('The answers must be different');
    }
    if (!Number.isInteger(input.correctIndex) || input.correctIndex < 0 || input.correctIndex >= choices.length) {
      throw new BadRequestException('Mark the right answer');
    }
    return { text, choices, correctIndex: input.correctIndex };
  }

  // ---- admin: approve the restaurants' own questions ---------------------

  adminQuestions(status: 'PENDING' | 'APPROVED' | 'REJECTED' = 'PENDING') {
    return this.prisma.db.tableGameQuestion.findMany({
      where: { status },
      orderBy: { createdAt: status === 'PENDING' ? 'asc' : 'desc' },
      take: 200,
      include: { restaurant: { select: { id: true, nameEn: true, nameAr: true, codeNumber: true } } },
    });
  }

  async review(id: string, approve: boolean, reason?: string) {
    const q = await this.prisma.db.tableGameQuestion.findUnique({ where: { id }, select: { id: true } });
    if (!q) throw new NotFoundException('Question not found');
    if (!approve && !reason?.trim()) throw new BadRequestException('Write a reason');
    return this.prisma.db.tableGameQuestion.update({
      where: { id },
      data: {
        status: approve ? 'APPROVED' : 'REJECTED',
        rejectionReason: approve ? null : reason!.trim(),
        reviewedAt: new Date(),
      },
    });
  }

  // ---- staff: Group Scan ---------------------------------------------------

  private async assertGameOn(restaurantId: string) {
    const enabled = await this.flags.resolveEnabledKeys(restaurantId);
    if (!enabled.includes(TABLE_GAME_FLAG)) throw new ForbiddenException('The table game is not switched on');
    const settings = await this.prisma.db.tableGameSettings.findUnique({ where: { restaurantId }, select: { isActive: true } });
    if (!settings?.isActive) throw new BadRequestException('Turn the game on in Table Game settings first');
  }

  async createGroup(partner: PartnerJwtPayload, input: { tableLabel: string; name: string }, now = new Date()) {
    const restaurantId = partner.sub;
    await this.assertGameOn(restaurantId);
    const tableLabel = input.tableLabel.trim();
    const name = input.name.trim().replace(/\s+/g, ' ');
    if (!tableLabel) throw new BadRequestException('Choose the table');
    if (name.length < 2) throw new BadRequestException('Write the group name');
    // No links or phone numbers in names shown to other tables.
    if (/https?:|www\.|\.com|\d{6,}/i.test(name)) throw new BadRequestException('Choose another group name');
    return this.prisma.db.tableGameGroup.create({
      data: { restaurantId, tableLabel, name, gameDate: baghdadClock(now).date, createdByStaffId: partner.staffId ?? null },
      include: { players: true },
    });
  }

  // Scanning a player's visit code also records their visit, exactly like
  // Scan Visit (and needs it switched on too).
  async scanIntoGroup(partner: PartnerJwtPayload, groupId: string, code: string, now = new Date()) {
    const restaurantId = partner.sub;
    await this.assertGameOn(restaurantId);
    const today = baghdadClock(now).date;
    const group = await this.prisma.db.tableGameGroup.findFirst({
      where: { id: groupId, restaurantId, gameDate: today },
      include: { players: true },
    });
    if (!group) throw new NotFoundException('This group has ended - start a new one');

    const visit = await this.customers.scanVisit(partner, code, now);
    const player = { customerId: visit.customerId, customerName: visit.customerName, level: visit.level };
    if (group.players.some((p) => p.customerId === visit.customerId)) {
      return { ...(await this.groupView(groupId)), scanned: player, alreadyInGroup: true };
    }
    if (group.players.length >= MAX_PLAYERS) throw new BadRequestException(`A group can have up to ${MAX_PLAYERS} players`);

    const gamesToday = await this.prisma.db.tableGamePlayer.count({
      where: { customerId: visit.customerId, group: { restaurantId, gameDate: today } },
    });
    if (gamesToday >= MAX_GAMES_PER_DAY) {
      throw new BadRequestException(`This guest already played ${MAX_GAMES_PER_DAY} games here today`);
    }
    await this.prisma.db.tableGamePlayer.create({ data: { groupId, customerId: visit.customerId } });
    return { ...(await this.groupView(groupId)), scanned: player, alreadyInGroup: false };
  }

  async todayGroups(partner: PartnerJwtPayload, now = new Date()) {
    const groups = await this.prisma.db.tableGameGroup.findMany({
      where: { restaurantId: partner.sub, gameDate: baghdadClock(now).date },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    });
    return Promise.all(groups.map((g) => this.groupView(g.id)));
  }

  private async groupView(groupId: string) {
    const g = await this.prisma.db.tableGameGroup.findUniqueOrThrow({
      where: { id: groupId },
      include: { players: { orderBy: { createdAt: 'asc' }, include: { customer: { select: { name: true } } } } },
    });
    return {
      id: g.id,
      tableLabel: g.tableLabel,
      name: g.name,
      createdAt: g.createdAt,
      // First name only - other staff see this list.
      players: g.players.map((p) => ({ customerId: p.customerId, name: p.customer.name?.split(' ')[0] ?? null })),
    };
  }

  // ---- partner dashboard: Table Game stats ---------------------------------

  // Games = groups with at least one scanned player.
  async stats(restaurantId: string, now = new Date()) {
    const today = baghdadClock(now).date;
    const weekAgo = baghdadClock(new Date(now.getTime() - 6 * 86_400_000)).date;
    const groups = await this.prisma.db.tableGameGroup.findMany({
      where: { restaurantId, players: { some: {} } },
      select: { gameDate: true, tableLabel: true, players: { select: { customerId: true } } },
    });
    const players = groups.flatMap((g) => g.players.map((p) => p.customerId));
    const tableCounts = new Map<string, number>();
    for (const g of groups) tableCounts.set(g.tableLabel, (tableCounts.get(g.tableLabel) ?? 0) + 1);
    const top = [...tableCounts.entries()].sort((a, b) => b[1] - a[1])[0];
    const gamesPerGuest = new Map<string, number>();
    for (const id of players) gamesPerGuest.set(id, (gamesPerGuest.get(id) ?? 0) + 1);
    return {
      gamesToday: groups.filter((g) => g.gameDate === today).length,
      gamesLast7Days: groups.filter((g) => g.gameDate >= weekAgo).length,
      gamesTotal: groups.length,
      players: players.length,
      guests: gamesPerGuest.size,
      // Guests who played here more than once.
      playedAgain: [...gamesPerGuest.values()].filter((n) => n > 1).length,
      averageGroupSize: groups.length ? Math.round((players.length / groups.length) * 10) / 10 : 0,
      topTable: top ? { label: top[0], games: top[1] } : null,
    };
  }

  // ---- the game itself (read by the customer game) ------------------------

  // Phase 3: the restaurant's chosen templates (those that can be built
  // right now) plus its approved own questions, 10 at most; fewer than 10
  // are topped up with automatic menu questions.
  async gameQuestions(restaurantId: string, now = new Date(), rng: Rng = Math.random) {
    const [settings, own, ctx] = await Promise.all([
      this.prisma.db.tableGameSettings.findUnique({ where: { restaurantId }, select: { selectedTemplates: true } }),
      this.prisma.db.tableGameQuestion.findMany({ where: { restaurantId, status: 'APPROVED', isActive: true } }),
      this.context(restaurantId, now),
    ]);
    type GameQuestion = BuiltQuestion | { ownId: string; text: string; choices: string[]; correctIndex: number };
    const pool: GameQuestion[] = [
      ...(settings?.selectedTemplates ?? []).map((k) => buildTemplate(k, ctx, rng)).filter((q): q is BuiltQuestion => !!q),
      ...own.map((q) => ({ ownId: q.id, text: q.text, choices: q.choices, correctIndex: q.correctIndex })),
    ];
    const picked = shuffleWith(pool, rng).slice(0, QUESTIONS_PER_PHASE);
    for (const key of shuffleWith(FILL_TEMPLATE_KEYS, rng)) {
      if (picked.length >= QUESTIONS_PER_PHASE) break;
      const q = buildTemplate(key, ctx, rng);
      if (q) picked.push(q);
    }
    // Still short (a small menu): any other ready question that can be
    // built, then the fill types again with other dishes.
    const used = new Set(picked.map((p) => ('templateKey' in p ? p.templateKey : '')));
    for (const t of shuffleWith(TABLE_GAME_TEMPLATES, rng)) {
      if (picked.length >= QUESTIONS_PER_PHASE) break;
      if (used.has(t.key)) continue;
      const q = buildTemplate(t.key, ctx, rng);
      if (q) picked.push(q);
    }
    for (let tries = 0; picked.length < QUESTIONS_PER_PHASE && tries < 30; tries++) {
      const q = buildTemplate(FILL_TEMPLATE_KEYS[tries % FILL_TEMPLATE_KEYS.length], ctx, rng);
      if (q && !picked.some((p) => 'text' in p && typeof p.text === 'object' && p.text.en === q.text.en)) picked.push(q);
    }
    return picked;
  }

  // Everything the templates are filled from, as it is right now.
  async context(restaurantId: string, now = new Date()): Promise<GameContext> {
    const clock = baghdadClock(now);
    const [restaurant, dishes, categories, promotions, events, chefs, hours, facilities, settings] = await Promise.all([
      this.prisma.db.restaurant.findUnique({
        where: { id: restaurantId },
        select: {
          infoConfirmedAt: true,
          district: { select: { id: true, nameEn: true, nameAr: true, provinceId: true } },
          facilities: { select: { facilityId: true } },
        },
      }),
      this.prisma.db.dish.findMany({
        where: { restaurantId, isActive: true, moderationStatus: 'VISIBLE' },
        select: { id: true, nameEn: true, nameAr: true, price: true, menuCategoryId: true },
      }),
      this.prisma.db.menuCategory.findMany({ where: { isActive: true }, select: { id: true, nameEn: true, nameAr: true } }),
      this.prisma.db.promotion.findMany({
        where: { restaurantId, status: 'APPROVED', isActive: true },
        include: { dishes: { select: { dishId: true } } },
      }),
      this.prisma.db.restaurantEvent.findMany({
        where: {
          restaurantId,
          isActive: true,
          moderationStatus: 'VISIBLE',
          OR: [{ isRecurring: true }, { eventDate: { gte: now } }],
        },
        select: { titleEn: true, titleAr: true, isRecurring: true, recurringDaysOfWeek: true },
      }),
      this.prisma.db.chefProfile.findMany({ where: { restaurantId }, select: { name: true } }),
      this.prisma.db.openingHours.findUnique({ where: { restaurantId_dayOfWeek: { restaurantId, dayOfWeek: clock.day } } }),
      this.prisma.db.facility.findMany({ where: { isActive: true }, select: { id: true, nameEn: true, nameAr: true } }),
      this.prisma.db.tableGameSettings.findUnique({ where: { restaurantId } }),
    ]);
    const district = restaurant?.district ?? null;
    const otherDistricts = district
      ? await this.prisma.db.district.findMany({
          where: { provinceId: district.provinceId, id: { not: district.id } },
          select: { nameEn: true, nameAr: true },
          take: 40,
        })
      : [];
    const has = new Set(restaurant?.facilities.map((f) => f.facilityId));
    const confirmed = restaurant?.infoConfirmedAt;
    return {
      dishes: dishes.map((d) => ({ id: d.id, nameEn: d.nameEn, nameAr: d.nameAr, price: Number(d.price), categoryId: d.menuCategoryId })),
      categories,
      livePromotions: promotions
        .filter((p) => isPromotionLiveNow(p, now))
        .map((p) => ({
          titleEn: p.titleEn,
          titleAr: p.titleAr,
          discountType: p.discountType,
          discountValue: Number(p.discountValue),
          dishIds: p.dishes.map((d) => d.dishId),
        })),
      events: events.map((e) => ({ titleEn: e.titleEn, titleAr: e.titleAr, recurringDaysOfWeek: e.isRecurring ? e.recurringDaysOfWeek : [] })),
      chefs: chefs.map((c) => c.name).filter(Boolean),
      hoursToday: hours && !hours.isClosed && hours.openTime && hours.closeTime ? { openTime: hours.openTime, closeTime: hours.closeTime } : null,
      district: district ? { nameEn: district.nameEn, nameAr: district.nameAr } : null,
      otherDistricts,
      facilities: facilities.map((f) => ({ nameEn: f.nameEn, nameAr: f.nameAr, has: has.has(f.id) })),
      facts: {
        floors: settings?.floors ?? null,
        tables: settings?.tables ?? null,
        yearOpened: settings?.yearOpened ?? null,
        chairColour: settings?.chairColour ?? null,
        staffColour: settings?.staffColour ?? null,
        signatureDishId: settings?.signatureDishId ?? null,
      },
      priceFresh: !!confirmed && now.getTime() - confirmed.getTime() <= PRICE_FRESH_DAYS * 86_400_000,
    };
  }
}

function shuffleWith<T>(items: T[], rng: Rng): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
