import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PushService } from '../push/push.service';
import { CustomerNotificationsService } from '../push/customer-notifications.service';
import { LoyaltyService } from '../loyalty/loyalty.service';
import type { CreateEventDto, ModerateEventDto, UpdateEventDto } from './dto/event.dto';
import type { CreateReservationDto, UpdateReservationStatusDto } from './dto/reservation.dto';
import type { ModerationStatusValue } from '../common/moderation';
import { normalizePhone } from '../common/phone';
import { pageOffset } from '../common/pagination';
import { Prisma } from '../../generated/prisma/client';
import { RestaurantActivityLogService } from '../restaurant-activity-log/restaurant-activity-log.service';
import { diffFields, summarizeChanges } from '../restaurant-activity-log/diff-fields';
import type { PartnerJwtPayload } from '../auth/jwt-payload';

const eventSelect = {
  id: true,
  eventTypeId: true,
  titleEn: true,
  titleAr: true,
  descriptionEn: true,
  descriptionAr: true,
  photoUrl: true,
  price: true,
  capacity: true,
  isRecurring: true,
  eventDate: true,
  recurringDaysOfWeek: true,
  recurringTime: true,
  isActive: true,
  moderationStatus: true,
  createdAt: true,
  eventType: { select: { id: true, nameEn: true, nameAr: true, icon: true } },
} as const;

const reservationSelect = {
  id: true,
  restaurantId: true,
  eventId: true,
  guestName: true,
  guestPhone: true,
  partySize: true,
  reservationDate: true,
  status: true,
  notes: true,
  createdAt: true,
  event: { select: { id: true, titleEn: true, titleAr: true, capacity: true } },
} as const;

// Non-cancelled reservations count against capacity.
const ACTIVE_STATUSES = ['PENDING', 'CONFIRMED', 'COMPLETED'] as const;

// No-shows: a phone with NO_SHOW_LIMIT bookings marked "didn't come" (at
// any restaurant) within the last NO_SHOW_WINDOW_DAYS can't book until the
// oldest of them ages out. The customer terms say so.
export const NO_SHOW_LIMIT = 3;
export const NO_SHOW_WINDOW_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;
// Iraq is UTC+3 all year.
const BAGHDAD_OFFSET_MS = 3 * 60 * 60 * 1000;

@Injectable()
export class EventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly push: PushService,
    private readonly loyalty: LoyaltyService,
    private readonly activityLog: RestaurantActivityLogService,
    private readonly customerNotifications: CustomerNotificationsService,
  ) {}

  async list(restaurantId: string) {
    const events = await this.prisma.db.restaurantEvent.findMany({
      where: { restaurantId, moderationStatus: { not: 'HIDDEN' }, deletedAt: null },
      select: eventSelect,
      orderBy: { createdAt: 'desc' },
    });
    const upcoming = await this.prisma.db.chefTableBooking.groupBy({
      by: ['eventId'],
      where: { restaurantId, ...this.upcomingActiveWhere() },
      _count: { _all: true },
    });
    const upcomingByEvent = new Map(upcoming.map((u) => [u.eventId, u._count._all]));

    // Live capacity, only for events that actually have a capacity set - a
    // recurring event's capacity resets every occurrence (a Friday-night
    // event isn't "full forever" once 12 people have ever booked it across
    // every week), so this counts against the next upcoming occurrence
    // specifically, not an all-time total that would never reset.
    return Promise.all(
      events.map(async (event) => {
        // Bookings still ahead: changing or removing the event tells these guests.
        const upcomingBookings = upcomingByEvent.get(event.id) ?? 0;
        if (event.capacity == null) return { ...event, bookedCount: null, capacityDate: null, upcomingBookings };
        const capacityDate = this.nextOccurrenceDate(event);
        const bookedCount = capacityDate ? await this.reservedCount(event.id, capacityDate) : null;
        return { ...event, bookedCount, capacityDate, upcomingBookings };
      }),
    );
  }

  // The date live capacity is measured against: a one-off event's own date,
  // or the SOONEST upcoming date matching any of a recurring event's days
  // (today counts if today is one of them, so a same-day capacity badge
  // still reflects today's bookings rather than jumping ahead to next week).
  private nextOccurrenceDate(event: {
    isRecurring: boolean;
    eventDate: Date | null;
    recurringDaysOfWeek: number[];
  }): string | null {
    if (!event.isRecurring) {
      return event.eventDate ? event.eventDate.toISOString() : null;
    }
    if (event.recurringDaysOfWeek.length === 0) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const minDiff = Math.min(...event.recurringDaysOfWeek.map((day) => (day - today.getDay() + 7) % 7));
    const next = new Date(today);
    next.setDate(today.getDate() + minDiff);
    return next.toISOString();
  }

  // Public: what a future customer-facing view would show — active events
  // only, one-off events that haven't already passed, soonest first.
  async publicList(restaurantId: string) {
    const events = await this.prisma.db.restaurantEvent.findMany({
      where: {
        restaurantId,
        isActive: true,
        moderationStatus: { not: 'HIDDEN' },
        OR: [{ isRecurring: true }, { isRecurring: false, eventDate: { gte: new Date() } }],
      },
      select: eventSelect,
    });

    const earliestDay = (e: { recurringDaysOfWeek: number[] }) =>
      e.recurringDaysOfWeek.length ? Math.min(...e.recurringDaysOfWeek) : 0;
    const recurring = events.filter((e) => e.isRecurring).sort((a, b) => earliestDay(a) - earliestDay(b));
    const oneOff = events
      .filter((e) => !e.isRecurring)
      .sort((a, b) => (a.eventDate?.getTime() ?? 0) - (b.eventDate?.getTime() ?? 0));
    return [...oneOff, ...recurring];
  }

  async create(restaurantId: string, dto: CreateEventDto, user: PartnerJwtPayload) {
    const event = await this.prisma.db.restaurantEvent.create({
      data: {
        restaurantId,
        eventTypeId: dto.eventTypeId,
        titleEn: dto.titleEn,
        titleAr: dto.titleAr,
        descriptionEn: dto.descriptionEn,
        descriptionAr: dto.descriptionAr,
        photoUrl: dto.photoUrl,
        price: dto.price,
        capacity: dto.capacity,
        isRecurring: dto.isRecurring,
        eventDate: dto.isRecurring ? null : dto.eventDate ? new Date(dto.eventDate) : null,
        recurringDaysOfWeek: dto.isRecurring ? dto.recurringDaysOfWeek : [],
        recurringTime: dto.isRecurring ? dto.recurringTime : null,
      },
      select: eventSelect,
    });
    await this.activityLog.log({
      restaurantId,
      section: 'chefTable',
      summary: `Created event '${event.titleEn}'`,
      user,
    });
    this.customerNotifications
      .followedRestaurantNews(restaurantId, 'event', event.titleEn, event.titleAr)
      .catch(() => {});
    return event;
  }

  async update(restaurantId: string, id: string, dto: UpdateEventDto, user: PartnerJwtPayload) {
    const before = await this.ensureOwnership(restaurantId, id);
    const switchingOff = dto.isActive === false && before.isActive;
    const priceChanged = dto.price !== undefined && Number(before.price ?? NaN) !== dto.price;
    const scheduleChanged =
      (dto.isRecurring !== undefined && dto.isRecurring !== before.isRecurring) ||
      (dto.eventDate !== undefined && new Date(dto.eventDate).getTime() !== before.eventDate?.getTime()) ||
      (dto.recurringDaysOfWeek !== undefined &&
        [...dto.recurringDaysOfWeek].sort().join() !== [...before.recurringDaysOfWeek].sort().join()) ||
      (dto.recurringTime !== undefined && dto.recurringTime !== before.recurringTime);
    const note = dto.changeNote?.trim() || null;
    const affected =
      switchingOff || priceChanged || scheduleChanged
        ? await this.prisma.db.chefTableBooking.findMany({
            where: { eventId: id, ...this.upcomingActiveWhere() },
            select: { id: true, guestPhoneNormalized: true },
          })
        : [];
    if (affected.length && !note) {
      throw new BadRequestException('Write a note for your booked guests explaining the change');
    }

    const after = await this.prisma.db.restaurantEvent.update({
      where: { id },
      data: {
        eventTypeId: dto.eventTypeId,
        titleEn: dto.titleEn,
        titleAr: dto.titleAr,
        descriptionEn: dto.descriptionEn,
        descriptionAr: dto.descriptionAr,
        photoUrl: dto.photoUrl,
        price: dto.price,
        capacity: dto.capacity,
        isActive: dto.isActive,
        ...(dto.isRecurring !== undefined
          ? {
              isRecurring: dto.isRecurring,
              eventDate: dto.isRecurring ? null : dto.eventDate ? new Date(dto.eventDate) : undefined,
              recurringDaysOfWeek: dto.isRecurring ? dto.recurringDaysOfWeek : [],
              recurringTime: dto.isRecurring ? dto.recurringTime : null,
            }
          : {
              eventDate: dto.eventDate ? new Date(dto.eventDate) : undefined,
              recurringDaysOfWeek: dto.recurringDaysOfWeek,
              recurringTime: dto.recurringTime,
            }),
      },
      select: eventSelect,
    });

    const changes = diffFields(
      {
        titleEn: before.titleEn,
        price: before.price?.toString() ?? null,
        capacity: before.capacity,
        isActive: before.isActive,
      },
      {
        titleEn: after.titleEn,
        price: after.price?.toString() ?? null,
        capacity: after.capacity,
        isActive: after.isActive,
      },
      { titleEn: 'Title', price: 'Price', capacity: 'Capacity', isActive: 'Active' },
    );

    if (affected.length) {
      const ids = affected.map((b) => b.id);
      if (switchingOff) {
        await this.prisma.db.chefTableBooking.updateMany({
          where: { id: { in: ids } },
          data: { status: 'CANCELLED', restaurantNote: note },
        });
      } else {
        // A one-off event that moved: its bookings move with it.
        const moved = !after.isRecurring && after.eventDate && before.eventDate?.getTime() !== after.eventDate.getTime();
        await this.prisma.db.chefTableBooking.updateMany({
          where: { id: { in: ids } },
          data: { restaurantNote: note, ...(moved ? { reservationDate: after.eventDate! } : {}) },
        });
      }
      this.tellBookedGuests(restaurantId, affected, switchingOff ? 'cancelled' : 'changed', after, note!);
    }
    if (changes.length) {
      await this.activityLog.log({
        restaurantId,
        section: 'chefTable',
        summary: `'${after.titleEn}' — ${summarizeChanges(changes)}`,
        changes,
        user,
      });
    }

    return after;
  }

  async remove(restaurantId: string, id: string, user: PartnerJwtPayload, reason?: string) {
    const event = await this.ensureOwnership(restaurantId, id);
    const note = reason?.trim() || null;
    const affected = await this.prisma.db.chefTableBooking.findMany({
      where: { eventId: id, ...this.upcomingActiveWhere() },
      select: { id: true, guestPhoneNormalized: true },
    });
    if (affected.length && !note) {
      throw new BadRequestException('Write a note for your booked guests explaining the cancellation');
    }
    if (affected.length) {
      await this.prisma.db.chefTableBooking.updateMany({
        where: { id: { in: affected.map((b) => b.id) } },
        data: { status: 'CANCELLED', restaurantNote: note },
      });
      this.tellBookedGuests(restaurantId, affected, 'cancelled', event, note!);
    }
    // With any bookings at all, hide it instead of erasing it (the bookings
    // would go with it, and with them the history and no-show records).
    const hasBookings = await this.prisma.db.chefTableBooking.count({ where: { eventId: id } });
    if (hasBookings) {
      await this.prisma.db.restaurantEvent.update({ where: { id }, data: { isActive: false, deletedAt: new Date() } });
    } else {
      await this.prisma.db.restaurantEvent.delete({ where: { id } });
    }
    await this.activityLog.log({
      restaurantId,
      section: 'chefTable',
      summary: `Removed event '${event.titleEn}'`,
      user,
    });
    return { id };
  }

  private async ensureOwnership(restaurantId: string, id: string) {
    const event = await this.prisma.db.restaurantEvent.findUnique({ where: { id } });
    if (!event || event.restaurantId !== restaurantId || event.deletedAt) throw new NotFoundException('Event not found');
    return event;
  }

  // Bookings still ahead (today counts) that the guest is expecting.
  // Recurring bookings are stored at midnight UTC of their day and one-off
  // ones at the event's moment, so "from Baghdad's midnight today" covers both.
  private upcomingActiveWhere() {
    const today = new Date(Date.now() + BAGHDAD_OFFSET_MS).toISOString().slice(0, 10);
    const from = new Date(new Date(`${today}T00:00:00Z`).getTime() - BAGHDAD_OFFSET_MS);
    return { status: { in: ['PENDING' as const, 'CONFIRMED' as const] }, reservationDate: { gte: from } };
  }

  private tellBookedGuests(
    restaurantId: string,
    bookings: { guestPhoneNormalized: string }[],
    kind: 'changed' | 'cancelled',
    event: { titleEn: string; titleAr: string },
    note: string,
  ) {
    this.prisma.db.restaurant
      .findUnique({ where: { id: restaurantId }, select: { nameEn: true, nameAr: true } })
      .then((restaurant) =>
        restaurant
          ? this.customerNotifications.eventChangedForBookings({
              phones: bookings.map((b) => b.guestPhoneNormalized),
              kind,
              eventTitleEn: event.titleEn,
              eventTitleAr: event.titleAr,
              restaurant,
              note,
            })
          : undefined,
      )
      .catch(() => {});
  }

  // ── Reservations ──────────────────────────────────────────────────

  private dayBounds(dateStr: string) {
    const start = new Date(dateStr);
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    return { start, end };
  }

  private async reservedCount(eventId: string, dateStr: string) {
    const { start, end } = this.dayBounds(dateStr);
    const reservations = await this.prisma.db.chefTableBooking.findMany({
      where: {
        eventId,
        status: { in: [...ACTIVE_STATUSES] },
        reservationDate: { gte: start, lt: end },
      },
      select: { partySize: true },
    });
    return reservations.reduce((sum, r) => sum + r.partySize, 0);
  }

  // A publicly bookable event must belong to a live restaurant (APPROVED
  // and published, same gate as the customer app's lists) and must not
  // have been hidden by moderation.
  private async findBookableEvent(restaurantId: string, eventId: string) {
    const event = await this.prisma.db.restaurantEvent.findUnique({
      where: { id: eventId },
      include: { restaurant: { select: { status: true, publishStatus: true, notifyNewBooking: true } } },
    });
    if (
      !event ||
      event.restaurantId !== restaurantId ||
      !event.isActive ||
      event.moderationStatus === 'HIDDEN' ||
      event.restaurant.status !== 'APPROVED' ||
      event.restaurant.publishStatus !== 'APPROVED'
    ) {
      throw new NotFoundException('Event not found');
    }
    return event;
  }

  // A reservationDate is only meaningful if it's an actual occurrence of the
  // event — otherwise a client could pick an arbitrary date to dodge the
  // capacity check on the real one.
  private assertValidOccurrence(
    event: { isRecurring: boolean; eventDate: Date | null; recurringDaysOfWeek: number[] },
    dateStr: string,
  ) {
    const date = new Date(dateStr);
    if (Number.isNaN(date.getTime())) {
      throw new BadRequestException('reservationDate is not a valid date');
    }
    if (event.isRecurring) {
      if (!event.recurringDaysOfWeek.includes(date.getDay())) {
        throw new BadRequestException("reservationDate does not fall on any of this event's recurring days");
      }
    } else {
      const eventDay = event.eventDate ? this.dayBounds(event.eventDate.toISOString()).start.getTime() : null;
      const requestedDay = this.dayBounds(dateStr).start.getTime();
      if (eventDay == null || requestedDay !== eventDay) {
        throw new BadRequestException("reservationDate does not match this event's date");
      }
    }
  }

  async availability(restaurantId: string, eventId: string, dateStr: string) {
    const event = await this.findBookableEvent(restaurantId, eventId);
    this.assertValidOccurrence(event, dateStr);
    if (event.capacity == null) {
      return { capacity: null, reserved: 0, remaining: null };
    }
    const reserved = await this.reservedCount(eventId, dateStr);
    return { capacity: event.capacity, reserved, remaining: Math.max(0, event.capacity - reserved) };
  }

  async createReservation(restaurantId: string, eventId: string, dto: CreateReservationDto) {
    // Idempotency: a resubmission of the same booking attempt (e.g. a
    // customer double-tapping "Book" after the app looked like it hung)
    // reuses the same key, so this hands back the original booking instead
    // of creating - and re-notifying the restaurant about - a duplicate.
    // Checked first, before even looking up the event, since a
    // resubmission needs none of that. idempotencyKey is globally unique
    // (not scoped to restaurant/event), so a genuine resubmission must also
    // match the restaurant and event being booked here - otherwise this is
    // some other booking's key being reused by mistake, not a resubmission,
    // and returning that unrelated booking would be silently wrong.
    const alreadyBooked = await this.prisma.db.chefTableBooking.findUnique({
      where: { idempotencyKey: dto.idempotencyKey },
      select: reservationSelect,
    });
    if (alreadyBooked) {
      if (alreadyBooked.restaurantId === restaurantId && alreadyBooked.eventId === eventId) {
        return alreadyBooked;
      }
      throw new BadRequestException('This idempotency key was already used for a different reservation');
    }

    const event = await this.findBookableEvent(restaurantId, eventId);
    this.assertValidOccurrence(event, dto.reservationDate);
    const noShows = await this.recentNoShows([normalizePhone(dto.guestPhone)]);
    if ((noShows.get(normalizePhone(dto.guestPhone)) ?? 0) >= NO_SHOW_LIMIT) {
      throw new ForbiddenException('Too many no-shows: booking is paused for this number');
    }

    let reservation;
    try {
      reservation = await this.prisma.db.$transaction(
        async (tx) => {
          // One active booking per number, event and day: the customer edits
          // or cancels that one instead of booking again.
          const day = this.dayBounds(dto.reservationDate);
          const mine = await tx.chefTableBooking.findFirst({
            where: {
              eventId,
              guestPhoneNormalized: normalizePhone(dto.guestPhone),
              status: { in: ['PENDING', 'CONFIRMED'] },
              reservationDate: { gte: day.start, lt: day.end },
            },
            select: { id: true },
          });
          if (mine) throw new ConflictException('You already booked this event for that date');

          if (event.capacity != null) {
            const { start, end } = this.dayBounds(dto.reservationDate);
            const existing = await tx.chefTableBooking.findMany({
              where: { eventId, status: { in: [...ACTIVE_STATUSES] }, reservationDate: { gte: start, lt: end } },
              select: { partySize: true },
            });
            const reserved = existing.reduce((sum, r) => sum + r.partySize, 0);
            if (reserved + dto.partySize > event.capacity) {
              throw new BadRequestException('This event is fully booked for that date');
            }
          }

          return tx.chefTableBooking.create({
            data: {
              restaurantId,
              eventId,
              guestName: dto.guestName,
              guestPhone: dto.guestPhone,
              guestPhoneNormalized: normalizePhone(dto.guestPhone),
              partySize: dto.partySize,
              reservationDate: new Date(dto.reservationDate),
              notes: dto.notes,
              idempotencyKey: dto.idempotencyKey,
            },
            select: reservationSelect,
          });
        },
        { isolationLevel: 'Serializable' },
      );
    } catch (err) {
      // Two near-simultaneous requests carrying the *same* key (a real
      // double-tap firing two parallel requests, not a sequential retry)
      // can both pass the check above and race to insert - the unique
      // constraint lets exactly one win, and the loser hands back the
      // winner's row instead of surfacing a raw database error.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        const winner = await this.prisma.db.chefTableBooking.findUnique({
          where: { idempotencyKey: dto.idempotencyKey },
          select: reservationSelect,
        });
        if (winner) return winner;
      }
      throw err;
    }

    if (event.restaurant.notifyNewBooking) {
      this.push
        .sendToRestaurants(
          [restaurantId],
          'New reservation request',
          `${dto.guestName} · ${dto.partySize} guests · ${event.titleEn}`,
          { screen: 'reservations' },
        )
        .catch(() => {});
    }
    return reservation;
  }

  async listReservations(restaurantId: string) {
    const reservations = await this.prisma.db.chefTableBooking.findMany({
      where: { restaurantId },
      select: reservationSelect,
      orderBy: { reservationDate: 'asc' },
    });

    const phones = reservations.map((r) => normalizePhone(r.guestPhone));
    const [tiersByPhone, noShows] = await Promise.all([
      this.loyalty.currentTiersForPhones(phones),
      this.recentNoShows(phones),
    ]);
    return reservations.map((r, i) => ({
      ...r,
      guestTier: tiersByPhone.get(phones[i]) ?? null,
      // How many times this guest didn't come lately, at any restaurant -
      // shown on the request so staff can decide.
      guestNoShows: noShows.get(phones[i]) ?? 0,
    }));
  }

  // NO_SHOW bookings per phone within the window.
  private async recentNoShows(phones: string[]): Promise<Map<string, number>> {
    const unique = [...new Set(phones)];
    if (!unique.length) return new Map();
    const rows = await this.prisma.db.chefTableBooking.groupBy({
      by: ['guestPhoneNormalized'],
      where: {
        guestPhoneNormalized: { in: unique },
        status: 'NO_SHOW',
        reservationDate: { gte: new Date(Date.now() - NO_SHOW_WINDOW_DAYS * DAY_MS) },
      },
      _count: { _all: true },
    });
    return new Map(rows.map((r) => [r.guestPhoneNormalized, r._count._all]));
  }

  async pendingReservationsCount(restaurantId: string) {
    const count = await this.prisma.db.chefTableBooking.count({ where: { restaurantId, status: 'PENDING' } });
    return { count };
  }

  async updateReservationStatus(
    restaurantId: string,
    id: string,
    dto: UpdateReservationStatusDto,
    user: PartnerJwtPayload,
  ) {
    const booking = await this.prisma.db.chefTableBooking.findUnique({
      where: { id },
      include: {
        event: { select: { titleEn: true, titleAr: true } },
        restaurant: { select: { nameEn: true, nameAr: true } },
      },
    });
    if (!booking || booking.restaurantId !== restaurantId) throw new NotFoundException('Reservation not found');
    if (dto.status === 'NO_SHOW' && booking.status !== 'NO_SHOW') {
      // Only a confirmed guest can fail to show, and only once their day
      // has come (Baghdad time) - not ahead of time.
      if (booking.status !== 'CONFIRMED' && booking.status !== 'COMPLETED') {
        throw new BadRequestException('Only a confirmed booking can be marked as a no-show');
      }
      const todayBaghdad = new Date(Date.now() + BAGHDAD_OFFSET_MS).toISOString().slice(0, 10);
      const bookingDay = new Date(booking.reservationDate.getTime() + BAGHDAD_OFFSET_MS).toISOString().slice(0, 10);
      if (bookingDay > todayBaghdad) {
        throw new BadRequestException("A booking can't be marked as a no-show before its day");
      }
    }
    const note = dto.status === 'CANCELLED' ? dto.note?.trim() || null : null;
    const updated = await this.prisma.db.chefTableBooking.update({
      where: { id },
      data: { status: dto.status, ...(note ? { restaurantNote: note } : {}) },
      select: reservationSelect,
    });
    this.loyalty.maybeAutoIssue(booking.guestPhoneNormalized).catch(() => {});
    if (booking.status !== updated.status) {
      await this.activityLog.log({
        restaurantId,
        section: 'reservations',
        summary: `Marked reservation for ${booking.guestName} as ${updated.status}`,
        changes: [{ field: 'Status', from: booking.status, to: updated.status }],
        user,
      });
      // The customer hears that their booking was confirmed or cancelled.
      this.customerNotifications
        .bookingStatusChanged({
          guestPhoneNormalized: booking.guestPhoneNormalized,
          status: updated.status,
          eventTitleEn: booking.event.titleEn,
          eventTitleAr: booking.event.titleAr,
          restaurant: booking.restaurant,
          note,
        })
        .catch(() => {});
    }
    return updated;
  }

  // ── Admin moderation ─────────────────────────────────────────────────

  async adminList(
    status?: ModerationStatusValue,
    pageParam?: number,
    search?: string,
    sort?: 'createdAt' | 'reservationCount',
  ) {
    const s = search?.trim();
    const where: Prisma.RestaurantEventWhereInput = {
      moderationStatus: status,
      OR: s
        ? [
            { titleEn: { contains: s, mode: 'insensitive' } },
            { titleAr: { contains: s, mode: 'insensitive' } },
            { restaurant: { nameEn: { contains: s, mode: 'insensitive' } } },
            { restaurant: { codeNumber: { contains: s, mode: 'insensitive' } } },
          ]
        : undefined,
    };
    const { page, skip, take } = pageOffset(pageParam);
    // Note: this orderBy counts ALL reservations regardless of status —
    // Prisma's relation-count ordering can't apply the same active-statuses
    // filter the _count select below does, so "busiest first" is close to
    // but not exactly "most active reservations first" once paginated.
    const orderBy: Prisma.RestaurantEventOrderByWithRelationInput[] =
      sort === 'reservationCount'
        ? [{ reservations: { _count: 'desc' } }, { createdAt: 'desc' }]
        : [{ createdAt: 'desc' }];

    const [items, total] = await Promise.all([
      this.prisma.db.restaurantEvent.findMany({
        where,
        select: {
          ...eventSelect,
          restaurant: { select: { id: true, nameEn: true, nameAr: true, codeNumber: true } },
          // Only active-statused bookings count as "real" demand — a cancelled
          // request shouldn't inflate what admin sees as a busy event.
          _count: { select: { reservations: { where: { status: { in: [...ACTIVE_STATUSES] } } } } },
        },
        orderBy,
        skip,
        take,
      }),
      this.prisma.db.restaurantEvent.count({ where }),
    ]);
    return { items, total, page, pageSize: take };
  }

  async adminEventReservations(eventId: string) {
    const event = await this.prisma.db.restaurantEvent.findUnique({ where: { id: eventId }, select: { id: true } });
    if (!event) throw new NotFoundException('Event not found');
    return this.prisma.db.chefTableBooking.findMany({
      where: { eventId },
      select: reservationSelect,
      orderBy: { reservationDate: 'asc' },
    });
  }

  async moderate(id: string, dto: ModerateEventDto) {
    const event = await this.prisma.db.restaurantEvent.findUnique({ where: { id }, select: { id: true } });
    if (!event) throw new NotFoundException('Event not found');
    return this.prisma.db.restaurantEvent.update({
      where: { id },
      data: { moderationStatus: dto.status },
      select: eventSelect,
    });
  }
}
