import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '../../generated/prisma/client';
import { pageOffset, PAGE_SIZE, type Paginated } from '../common/pagination';
import { addDays, baghdadClock, weekdayOf } from '../common/baghdadTime';
import { computeDiscountedPrice, isPromotionLiveNow, type PromotionForPricing } from '../promotions/promotion-pricing';
import type { OfferSort } from './dto/discover-lists.dto';
import { containsPattern, foldSearchText, foldSql } from './search-text';

export const DEFAULT_BUDGET_PRICE = 5000;

// Live = approved AND published - the same gate as Explore and the public
// restaurant page.
// Dish search looks at no more than this many matches.
const MAX_DISH_MATCHES = 200;

const LIVE_RESTAURANT = { status: 'APPROVED', publishStatus: 'APPROVED' } satisfies Prisma.RestaurantWhereInput;

// Just enough of a restaurant to label an offer, dish or event card and
// open its page.
const restaurantMiniSelect = {
  id: true,
  nameEn: true,
  nameAr: true,
  logoUrl: true,
  healthyStatus: true,
  district: { select: { id: true, nameEn: true, nameAr: true } },
  galleryPhotos: {
    where: { moderationStatus: { not: 'HIDDEN' }, album: { in: ['FOOD', 'AMBIENCE'] } },
    orderBy: [{ isCover: 'desc' }, { createdAt: 'desc' }],
    take: 1,
    select: { url: true },
  },
} satisfies Prisma.RestaurantSelect;

type RestaurantMiniRow = Prisma.RestaurantGetPayload<{ select: typeof restaurantMiniSelect }>;

export interface RestaurantMini {
  id: string;
  nameEn: string;
  nameAr: string;
  logoUrl: string | null;
  coverPhotoUrl: string | null;
  isHealthy: boolean;
  district: { id: string; nameEn: string; nameAr: string } | null;
}

function toMini({ galleryPhotos, healthyStatus, ...r }: RestaurantMiniRow): RestaurantMini {
  return { ...r, coverPhotoUrl: galleryPhotos[0]?.url ?? null, isHealthy: healthyStatus === 'APPROVED' };
}

interface Point {
  lat: number;
  lng: number;
}

// Straight-line distance in km (haversine) - plenty for sorting nearby offers.
export function distanceKm(a: Point, b: Point): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

interface SortableOffer {
  liveNow: boolean;
  isRecurring: boolean;
  validUntil: Date | null;
  discountType: string;
  discountValue: number;
  distanceKm: number | null;
}

// Running-now offers always come first; the chosen sort orders within.
// Ending soon: dated offers by end date, weekly ones last. Biggest: percent
// offers by size, then fixed-amount ones by amount.
export function offerOrder(sort: OfferSort | undefined, hasLocation: boolean) {
  return (a: SortableOffer, b: SortableOffer): number => {
    const live = Number(b.liveNow) - Number(a.liveNow);
    if (live) return live;
    if (sort === 'ending') {
      const end = (o: SortableOffer) => (o.isRecurring || !o.validUntil ? Infinity : o.validUntil.getTime());
      return end(a) - end(b);
    }
    if (sort === 'biggest') {
      const pct = (o: SortableOffer) => Number(o.discountType === 'PERCENTAGE');
      return pct(b) - pct(a) || b.discountValue - a.discountValue;
    }
    if (sort === 'nearest' && hasLocation) return (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity);
    return 0;
  };
}

const visibleDish = { isActive: true, moderationStatus: { not: 'HIDDEN' } } satisfies Prisma.DishWhereInput;

const pricingSelect = {
  restaurantId: true,
  scope: true,
  discountType: true,
  discountValue: true,
  isRecurring: true,
  validFrom: true,
  validUntil: true,
  recurringDayOfWeek: true,
  startTime: true,
  endTime: true,
  dishes: { select: { dishId: true } },
} satisfies Prisma.PromotionSelect;

function pageOf<T>(all: T[], pageParam?: number): Paginated<T> {
  const { page, skip, take } = pageOffset(pageParam);
  return { items: all.slice(skip, skip + take), total: all.length, page, pageSize: PAGE_SIZE };
}

// The Offers and Events tabs. Separate from DiscoverService (which ranks
// restaurants) because these list offers, dishes and events, each labelled
// with its restaurant.
@Injectable()
export class DiscoverListsService {
  constructor(private readonly prisma: PrismaService) {}

  // Every offer a customer can still use: running now, coming up later
  // this week (recurring days), or a dated one that hasn't ended. The ones
  // running right now come first.
  async offers(
    pageParam: number | undefined,
    now = new Date(),
    opts: { sort?: OfferSort; lat?: number; lng?: number } = {},
  ) {
    const from = opts.lat != null && opts.lng != null ? { lat: opts.lat, lng: opts.lng } : null;
    const rows = await this.prisma.db.promotion.findMany({
      where: {
        isActive: true,
        status: { not: 'REJECTED' },
        restaurant: LIVE_RESTAURANT,
        OR: [{ isRecurring: true }, { isRecurring: false, validUntil: { gte: now } }],
      },
      select: {
        id: true,
        titleEn: true,
        titleAr: true,
        descriptionEn: true,
        descriptionAr: true,
        photoUrl: true,
        discountType: true,
        discountValue: true,
        scope: true,
        isRecurring: true,
        validFrom: true,
        validUntil: true,
        recurringDayOfWeek: true,
        startTime: true,
        endTime: true,
        dishes: {
          where: { dish: visibleDish },
          select: { dish: { select: { id: true, nameEn: true, nameAr: true, price: true, photoUrl: true } } },
        },
        restaurant: { select: { ...restaurantMiniSelect, latitude: true, longitude: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const items = rows
      // A dish-specific offer whose dishes have all been hidden or switched
      // off has nothing left to offer.
      .filter((p) => p.scope === 'WHOLE_MENU' || p.dishes.length > 0)
      .map(({ restaurant: { latitude, longitude, ...restaurant }, dishes, discountValue, ...p }) => ({
        ...p,
        discountValue: Number(discountValue),
        liveNow: isPromotionLiveNow(p, now),
        dishes: dishes.map(({ dish }) => ({ ...dish, price: Number(dish.price) })),
        restaurant: toMini(restaurant),
        distanceKm:
          from && latitude != null && longitude != null
            ? Math.round(distanceKm(from, { lat: Number(latitude), lng: Number(longitude) }) * 10) / 10
            : null,
      }))
      .sort(offerOrder(opts.sort, from != null));

    return pageOf(items, pageParam);
  }

  // "بـ5 آلاف وأقل": dishes listed at or under the price, cheapest first,
  // with today's discount applied when one is running.
  async budgetDishes(
    maxPrice = DEFAULT_BUDGET_PRICE,
    pageParam: number | undefined,
    now = new Date(),
    opts: { minPrice?: number; cuisineId?: string; healthyOnly?: boolean } = {},
  ) {
    const filter: Prisma.DishWhereInput = {
      price: { lte: maxPrice, ...(opts.minPrice != null ? { gte: opts.minPrice } : {}) },
      ...(opts.healthyOnly ? { isHealthy: true } : {}),
      ...(opts.cuisineId ? { restaurant: { ...LIVE_RESTAURANT, foodCategories: { some: { foodCategoryId: opts.cuisineId } } } } : {}),
    };
    return this.dishList(filter, [{ price: 'asc' }, { id: 'asc' }], pageParam, now);
  }

  // Dish search ("كباب"): the dishes themselves, shown above the
  // restaurant results in Explore. Same forgiving matching as restaurant
  // search; popular dishes first, then cheapest.
  async searchDishes(q: string, pageParam: number | undefined, now = new Date()) {
    const folded = foldSearchText(q);
    const { page, take } = pageOffset(pageParam);
    if (!folded) return { items: [], total: 0, page, pageSize: take };
    const pattern = containsPattern(folded);
    const rows = await this.prisma.db.$queryRaw<{ id: string }[]>`
      SELECT d.id FROM dishes d JOIN restaurants r ON r.id = d."restaurantId"
      WHERE d."isActive" AND d."moderationStatus" <> 'HIDDEN'
        AND r.status = 'APPROVED' AND r."publishStatus" = 'APPROVED'
        AND (${foldSql(Prisma.raw('d."nameEn"'))} LIKE ${pattern} OR ${foldSql(Prisma.raw('d."nameAr"'))} LIKE ${pattern})
      LIMIT ${MAX_DISH_MATCHES}
    `;
    if (!rows.length) return { items: [], total: 0, page, pageSize: take };
    return this.dishList(
      { id: { in: rows.map((r) => r.id) } },
      [{ isMostOrdered: 'desc' }, { price: 'asc' }, { id: 'asc' }],
      pageParam,
      now,
    );
  }

  // The Home "healthy dishes" row: dishes restaurants marked healthy,
  // newest first.
  async healthyDishes(pageParam: number | undefined, now = new Date()) {
    return this.dishList({ isHealthy: true }, [{ createdAt: 'desc' }, { id: 'asc' }], pageParam, now);
  }

  // Visible dishes of live restaurants, with today's discount applied when
  // one is running.
  private async dishList(
    filter: Prisma.DishWhereInput,
    orderBy: Prisma.DishOrderByWithRelationInput[],
    pageParam: number | undefined,
    now: Date,
  ) {
    const where = { ...visibleDish, restaurant: LIVE_RESTAURANT, ...filter } satisfies Prisma.DishWhereInput;
    const { page, skip, take } = pageOffset(pageParam);
    const [rows, total] = await Promise.all([
      this.prisma.db.dish.findMany({
        where,
        select: {
          id: true,
          nameEn: true,
          nameAr: true,
          price: true,
          photoUrl: true,
          isHealthy: true,
          isMostOrdered: true,
          menuCategory: { select: { id: true, nameEn: true, nameAr: true } },
          restaurant: { select: restaurantMiniSelect },
        },
        orderBy,
        skip,
        take,
      }),
      this.prisma.db.dish.count({ where }),
    ]);

    const promotions = await this.livePromotions(
      rows.map((d) => d.restaurant.id),
      now,
    );
    const items = rows.map(({ restaurant, price, ...dish }) => {
      const discounted = computeDiscountedPrice(Number(price), promotions.get(restaurant.id) ?? [], dish.id);
      return { ...dish, price: Number(price), discountedPrice: discounted, restaurant: toMini(restaurant) };
    });
    return { items, total, page, pageSize: take };
  }

  // Upcoming events across every live restaurant, each placed on its next
  // date (or on the chosen date). Dates and times are Baghdad's.
  async events(query: { date?: string; eventTypeId?: string; restaurantId?: string; page?: number }, now = new Date()) {
    const today = baghdadClock(now);
    const rows = await this.prisma.db.restaurantEvent.findMany({
      where: {
        isActive: true,
        moderationStatus: { not: 'HIDDEN' },
        eventTypeId: query.eventTypeId,
        restaurantId: query.restaurantId,
        restaurant: LIVE_RESTAURANT,
        // A one-off event stays listed for the whole of its day.
        OR: [{ isRecurring: true }, { isRecurring: false, eventDate: { gte: startOfBaghdadDay(today.date) } }],
      },
      select: {
        id: true,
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
        eventType: { select: { id: true, nameEn: true, nameAr: true, icon: true } },
        restaurant: { select: restaurantMiniSelect },
      },
    });

    const items = rows
      .flatMap(({ restaurant, price, ...e }) => {
        const slot = e.isRecurring
          ? nextRecurringSlot(e.recurringDaysOfWeek, e.recurringTime, today, query.date)
          : oneOffSlot(e.eventDate, query.date);
        if (!slot) return [];
        return [
          {
            ...e,
            price: price != null ? Number(price) : null,
            ...slot,
            restaurant: toMini(restaurant),
          },
        ];
      })
      .sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')));

    return pageOf(items, query.page);
  }

  // Home's cuisine circles, set in the admin portal (Master Data > Food
  // Categories): the ones switched on for Home, in the admin's order. Each
  // shows the admin's photo, else its emoji, else the cover of a live
  // restaurant serving it.
  async cuisines() {
    const categories = await this.prisma.db.foodCategory.findMany({
      where: { isActive: true, showOnHome: true },
      orderBy: { sortOrder: 'asc' },
      select: {
        id: true,
        nameEn: true,
        nameAr: true,
        icon: true,
        photoUrl: true,
        kind: true,
        _count: { select: { restaurants: { where: { restaurant: LIVE_RESTAURANT } } } },
        restaurants: {
          where: {
            restaurant: {
              ...LIVE_RESTAURANT,
              galleryPhotos: { some: { moderationStatus: { not: 'HIDDEN' }, album: { in: ['FOOD', 'AMBIENCE'] } } },
            },
          },
          take: 1,
          select: { restaurant: { select: { galleryPhotos: restaurantMiniSelect.galleryPhotos } } },
        },
      },
    });
    return categories.map(({ _count, restaurants, photoUrl, ...c }) => ({
      ...c,
      restaurantCount: _count.restaurants,
      photoUrl: photoUrl ?? (c.icon ? null : (restaurants[0]?.restaurant.galleryPhotos[0]?.url ?? null)),
    }));
  }

  // Home's chefs row ("شيفات ليكيته"): chef profiles of live restaurants,
  // the ones with a photo first.
  async chefs(limit = 20) {
    const rows = await this.prisma.db.chefProfile.findMany({
      where: { restaurant: LIVE_RESTAURANT },
      orderBy: [{ photoUrl: { sort: 'asc', nulls: 'last' } }, { createdAt: 'desc' }],
      take: limit,
      select: {
        id: true,
        name: true,
        role: true,
        photoUrl: true,
        speciality: true,
        yearsExperience: true,
        restaurant: { select: restaurantMiniSelect },
      },
    });
    return rows.map(({ restaurant, ...c }) => ({ ...c, restaurant: toMini(restaurant) }));
  }

  private async livePromotions(restaurantIds: string[], now: Date): Promise<Map<string, PromotionForPricing[]>> {
    const map = new Map<string, PromotionForPricing[]>();
    if (!restaurantIds.length) return map;
    const promotions = await this.prisma.db.promotion.findMany({
      where: { restaurantId: { in: [...new Set(restaurantIds)] }, isActive: true, status: { not: 'REJECTED' } },
      select: pricingSelect,
    });
    for (const p of promotions) {
      if (!isPromotionLiveNow(p, now)) continue;
      const list = map.get(p.restaurantId) ?? [];
      list.push({ ...p, discountValue: Number(p.discountValue) });
      map.set(p.restaurantId, list);
    }
    return map;
  }
}

// Baghdad midnight of a calendar day, as a real instant (21:00 UTC the day before).
function startOfBaghdadDay(date: string): Date {
  return new Date(`${date}T00:00:00+03:00`);
}

interface Slot {
  date: string; // Baghdad "YYYY-MM-DD"
  time: string | null; // Baghdad "HH:mm"
  // What to send as reservationDate when booking this occurrence - the
  // event's own timestamp for a one-off, the calendar day for a recurring
  // one (that's what EventsService.createReservation checks against).
  bookingDate: string;
}

function oneOffSlot(eventDate: Date | null, wanted?: string): Slot | null {
  if (!eventDate) return null;
  const { date, time } = baghdadClock(eventDate);
  if (wanted && wanted !== date) return null;
  return { date, time, bookingDate: eventDate.toISOString() };
}

// The next day this event happens on, from today - skipping today if its
// start time has already passed. With a chosen date, only that day counts.
function nextRecurringSlot(
  days: number[],
  time: string | null,
  today: { date: string; time: string },
  wanted?: string,
): Slot | null {
  if (!days.length) return null;
  if (wanted) {
    if (wanted < today.date || !days.includes(weekdayOf(wanted))) return null;
    return { date: wanted, time, bookingDate: wanted };
  }
  for (let offset = 0; offset < 8; offset++) {
    const date = addDays(today.date, offset);
    if (!days.includes(weekdayOf(date))) continue;
    if (offset === 0 && time && time < today.time) continue;
    return { date, time, bookingDate: date };
  }
  return null;
}
