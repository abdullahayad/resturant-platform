import * as Sentry from '@sentry/react-native';

export const API_BASE_URL = 'https://api.ligeta.app/v1';

const REQUEST_TIMEOUT_MS = 15000;

// A failed request, with the server's own message when it sent one (shown
// to the customer for things like "fully booked").
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

// The signed-in customer's token, set by the auth store - sent with every
// request once present.
let authToken: string | null = null;
export function setAuthToken(token: string | null) {
  authToken = token;
}

async function request<T>(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (authToken) headers.Authorization = `Bearer ${authToken}`;
    const res = await fetch(API_BASE_URL + path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    if (!res.ok) {
      let message = `${method} ${path} failed: ${res.status}`;
      try {
        const data = (await res.json()) as { message?: string | string[] };
        if (data.message) message = Array.isArray(data.message) ? data.message[0] : data.message;
      } catch {
        // Not JSON - keep the generic message.
      }
      // Server-side failures are worth knowing about; 4xx are normal
      // answers (wrong code, fully booked) and stay out of Sentry.
      if (res.status >= 500) Sentry.captureMessage(`API ${res.status} on ${method} ${path.split('?')[0]}`, 'error');
      throw new ApiError(res.status, message);
    }
    const text = await res.text();
    return (text ? JSON.parse(text) : undefined) as T;
  } finally {
    clearTimeout(timer);
  }
}

const get = <T>(path: string) => request<T>('GET', path);

// Admin > App > App updates: the lowest version this app may run.
export interface AppUpdateRule {
  minVersion: string | null;
  mode: 'force' | 'soft';
  androidUrl: string;
  iosUrl: string | null;
}

export type MoodGroup = 'CLASSIC' | 'PEOPLE' | 'PLACE' | 'TIME' | 'FOOD' | 'SEASONAL';

// A "What's the mood today?" tile, managed from the admin portal's
// App > Customer Moods page. Only switched-on, in-season moods come back.
export interface Mood {
  id: string;
  nameEn: string;
  nameAr: string;
  emoji: string;
  photoUrl?: string | null;
  group: MoodGroup;
  foodsEn: string | null;
  foodsAr: string | null;
}

export interface District {
  id: string;
  nameEn: string;
  nameAr: string;
}

export interface Province {
  id: string;
  nameEn: string;
  nameAr: string;
  // Districts directly under the province (provinces without zones).
  districts: District[];
  // Baghdad: districts grouped under Rusafa / Karkh.
  zones: { id: string; nameEn: string; nameAr: string; districts: District[] }[];
}

export type HomeBannerLink = 'NONE' | 'RESTAURANT' | 'MOOD' | 'HEALTHY' | 'OFFERS' | 'EVENTS';

// A Home banner, managed in Admin > App > Home Layout.
export interface HomeBanner {
  id: string;
  titleEn: string;
  titleAr: string;
  subtitleEn: string | null;
  subtitleAr: string | null;
  imageUrl: string | null;
  color: string | null;
  linkType: HomeBannerLink;
  linkValue: string | null;
}

// Home's cuisine row - only cuisines some live restaurant serves.
export interface Cuisine {
  id: string;
  nameEn: string;
  nameAr: string;
  icon: string | null;
  photoUrl: string | null;
  kind?: 'CUISINE' | 'DISH' | 'PLACE';
  restaurantCount: number;
}

export interface Chef {
  id: string;
  name: string;
  role: 'HEAD_CHEF' | 'SOUS_CHEF';
  photoUrl: string | null;
  speciality: string | null;
  yearsExperience: number | null;
  restaurant: RestaurantMini;
}

export interface NamedRef {
  id: string;
  nameEn: string;
  nameAr: string;
}

export interface Named {
  nameEn: string;
  nameAr: string;
}

export type RestaurantClass = 'LUXURY' | 'UPSCALE' | 'MODERATE' | 'BUDGET';

// One Explore/search/Home card - the full page comes from restaurantPage().
// Numbers are already rounded by the server.
export interface RestaurantCard {
  id: string;
  nameEn: string;
  nameAr: string;
  logoUrl: string | null;
  coverPhotoUrl: string | null;
  class: RestaurantClass | null;
  isVerified: boolean;
  // The LiGETA-approved 🌿 Healthy tag.
  isHealthy: boolean;
  isFeatured: boolean;
  latitude: number | null;
  longitude: number | null;
  distanceKm: number | null;
  rating: number | null;
  reviewCount: number;
  priceFrom: number | null;
  hasOffer: boolean;
  isOpenNow: boolean | null;
  province: NamedRef | null;
  district: NamedRef | null;
  chain: NamedRef | null;
  businessTypes: NamedRef[];
  foodCategories: NamedRef[];
}

// The small restaurant label on offer, dish and event cards.
export interface RestaurantMini {
  id: string;
  nameEn: string;
  nameAr: string;
  logoUrl: string | null;
  coverPhotoUrl: string | null;
  isHealthy: boolean;
  district: NamedRef | null;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export type DiscoverSort = 'recommended' | 'rating' | 'nearest' | 'newest';

export interface DiscoverQuery {
  q?: string;
  provinceId?: string;
  districtId?: string;
  moodId?: string;
  businessTypeIds?: string[];
  foodCategoryIds?: string[];
  facilityIds?: string[];
  classes?: RestaurantClass[];
  lat?: number;
  lng?: number;
  radiusKm?: number;
  openNow?: boolean;
  offersOnly?: boolean;
  healthyOnly?: boolean;
  sort?: DiscoverSort;
  page?: number;
}

export interface HoursRow {
  dayOfWeek: number;
  isClosed: boolean;
  openTime: string | null;
  closeTime: string | null;
}

export interface MenuDish {
  id: string;
  nameEn: string;
  nameAr: string;
  price: string;
  discountedPrice: string | null;
  photoUrl: string | null;
  isMostOrdered: boolean;
  isHealthy: boolean;
  menuCategory: (NamedRef & { sortOrder: number }) | null;
}

export interface GalleryPhoto {
  id: string;
  album: 'FOOD' | 'MENU' | 'AMBIENCE' | 'REVIEW';
  url: string;
  caption: string | null;
}

export interface Review {
  id: string;
  reviewerName: string;
  rating: number;
  text: string | null;
  createdAt: string;
  reply: { text: string } | null;
  // A LiGETA customer whose visit this restaurant scanned around then.
  verifiedVisit?: boolean;
  helpfulCount?: number;
  // Set when the author is a public critic - opens their critic page.
  criticId?: string | null;
  photos: { id: string; url: string }[];
}

export interface ChefProfile {
  id: string;
  role: 'HEAD_CHEF' | 'SOUS_CHEF';
  name: string;
  photoUrl: string | null;
  speciality: string | null;
  yearsExperience: number | null;
  signatureDishes: { dish: NamedRef & { photoUrl: string | null } }[];
}

// Everything on a restaurant's own page (the same data as its public web page).
export interface RestaurantPage {
  id: string;
  nameEn: string;
  nameAr: string;
  phone: string;
  logoUrl: string | null;
  latitude: string | null;
  longitude: string | null;
  isVerified: boolean;
  isFeatured: boolean;
  isHealthy: boolean;
  province: Named | null;
  district: Named | null;
  chain: Named | null;
  businessTypes: { businessType: Named }[];
  foodCategories: { foodCategory: Named }[];
  facilities: { facility: Named & { icon: string | null } }[];
  openingHours: HoursRow[];
  dishes: MenuDish[];
  galleryPhotos: GalleryPhoto[];
  chefProfiles: ChefProfile[];
  reviews: Review[];
  overallAverage: number | null;
  totalReviews: number;
}

export interface Offer {
  id: string;
  titleEn: string;
  titleAr: string;
  descriptionEn: string | null;
  descriptionAr: string | null;
  photoUrl: string | null;
  discountType: 'PERCENTAGE' | 'FIXED_AMOUNT';
  discountValue: number;
  scope: 'WHOLE_MENU' | 'SPECIFIC_DISHES';
  isRecurring: boolean;
  validFrom: string | null;
  validUntil: string | null;
  recurringDayOfWeek: number | null;
  startTime: string | null;
  endTime: string | null;
  liveNow: boolean;
  dishes: (NamedRef & { price: number; photoUrl: string | null })[];
  restaurant: RestaurantMini;
  // Only when the request sent the customer's location.
  distanceKm: number | null;
}

export type OfferSort = 'newest' | 'nearest' | 'ending' | 'biggest';

export interface OffersQuery {
  sort?: OfferSort;
  lat?: number;
  lng?: number;
}

export interface BudgetQuery {
  maxPrice?: number;
  minPrice?: number;
  cuisineId?: string;
  healthyOnly?: boolean;
}

export interface BudgetDish {
  id: string;
  nameEn: string;
  nameAr: string;
  price: number;
  discountedPrice: number | null;
  photoUrl: string | null;
  isHealthy: boolean;
  isMostOrdered?: boolean;
  menuCategory: NamedRef | null;
  restaurant: RestaurantMini;
}

// A restaurant's stamp card, and one customer's stamps there.
export interface StampCardOffer {
  visitsRequired: number;
  rewardEn: string;
  rewardAr: string;
}

export interface StampProgress extends StampCardOffer {
  stamps: number;
  ready: boolean;
}

export interface MyStampCard extends StampProgress {
  restaurant: { id: string; nameEn: string; nameAr: string; logoUrl: string | null };
}

// The Ramadan card on Home (admin-controlled).
export type RamadanStatus =
  | { phase: 'off' }
  | ({ phase: 'countdown'; daysUntil: number } & RamadanCommon)
  | ({ phase: 'ramadan'; day: number; totalDays: number } & RamadanCommon);

interface RamadanCommon {
  startDate: string;
  endDate: string;
  iftarEventType: (NamedRef & { icon: string | null }) | null;
  suhoorMood: (NamedRef & { emoji: string }) | null;
}

export interface EventType extends NamedRef {
  icon: string | null;
}

export interface EventItem {
  id: string;
  titleEn: string;
  titleAr: string;
  descriptionEn: string | null;
  descriptionAr: string | null;
  photoUrl: string | null;
  price: number | null;
  capacity: number | null;
  isRecurring: boolean;
  recurringDaysOfWeek: number[];
  date: string; // Baghdad "YYYY-MM-DD"
  time: string | null; // "HH:mm"
  bookingDate: string;
  eventType: EventType;
  restaurant: RestaurantMini;
}

export interface EventsQuery {
  date?: string;
  eventTypeId?: string;
  restaurantId?: string;
  page?: number;
}

export interface ReservationInput {
  idempotencyKey: string;
  guestName: string;
  guestPhone: string;
  partySize: number;
  reservationDate: string;
  notes?: string;
}

// The signed-in customer, as /customers/me returns it.
export interface Customer {
  id: string;
  phone: string;
  name: string | null;
  isPublic: boolean;
  createdAt: string;
  visitCount: number;
  level: number;
  nextLevelAt: number | null;
  isStar: boolean;
  specialtyIds: string[];
  // Findable and followable by other customers right now.
  isCritic: boolean;
  criticMinVisits: number;
  followerCount: number;
  // Their reviews still shown (older servers leave it out).
  reviewCount?: number;
  notifyFollowing: boolean;
  notifyCampaigns: boolean;
}

export type ReportReason = 'FAKE_REVIEW' | 'ABUSIVE' | 'SPAM' | 'UNDISCLOSED_PAID' | 'OTHER';

export interface Critic {
  id: string;
  name: string;
  isStar: boolean;
  level: number;
  visitCount: number;
  reviewCount: number;
  followerCount: number;
  helpfulCount: number;
  memberSince: string;
  specialties: (NamedRef & { icon: string | null })[];
}

export interface CriticProfile extends Critic {
  reviews: {
    id: string;
    rating: number;
    text: string | null;
    createdAt: string;
    restaurant: { id: string; nameEn: string; nameAr: string; logoUrl: string | null };
    photos: { id: string; url: string }[];
    helpfulCount: number;
  }[];
}

export interface ReviewInput {
  rating: number;
  foodRating?: number;
  serviceRating?: number;
  staffRating?: number;
  ambienceRating?: number;
  text?: string;
  // Uploaded first with uploadReviewPhoto (up to 4).
  photoUrls?: string[];
}

export interface MyReview {
  id: string;
  rating: number;
  text: string | null;
  createdAt: string;
  moderationStatus: 'VISIBLE' | 'FLAGGED' | 'HIDDEN';
  reply: { text: string } | null;
  restaurant: { id: string; nameEn: string; nameAr: string; logoUrl: string | null };
}

export type BookingStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED' | 'NO_SHOW';

export interface MyBooking {
  id: string;
  partySize: number;
  // A calendar day (midnight UTC) for recurring events, the event's own
  // time for one-off events.
  reservationDate: string;
  status: BookingStatus;
  notes: string | null;
  // Why the restaurant changed or cancelled the event, when it did.
  restaurantNote?: string | null;
  event: {
    id: string;
    titleEn: string;
    titleAr: string;
    photoUrl: string | null;
    price: number | null;
    isRecurring: boolean;
    recurringTime: string | null;
    eventType: Named & { icon: string | null };
  };
  restaurant: { id: string; nameEn: string; nameAr: string; logoUrl: string | null };
}

export type SupportTopic = 'BOOKING' | 'RESTAURANT_INFO' | 'LOGIN' | 'ACCOUNT' | 'OTHER';
export type SupportStatus = 'OPEN' | 'WAITING' | 'CLOSED';

// A Help conversation with LiGETA.
export interface SupportTicket {
  id: string;
  topic: SupportTopic;
  status: SupportStatus;
  createdAt: string;
  updatedAt: string;
  restaurant: NamedRef | null;
  // fromAdmin null = the customer's own message.
  messages: { id: string; text: string; createdAt: string; fromAdmin: { fullName: string } | null }[];
}

// One message in the notifications inbox (the bell on Home).
export interface InboxNotification {
  id: string;
  titleEn: string;
  titleAr: string;
  bodyEn: string;
  bodyAr: string;
  data: { screen?: string; id?: string } | null;
  readAt: string | null;
  createdAt: string;
}

export interface MyVisit {
  id: string;
  visitDate: string;
  restaurant: { id: string; nameEn: string; nameAr: string; logoUrl: string | null };
}

function toQueryString(query: object): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query) as [string, unknown][]) {
    if (value === undefined || value === null || value === '' || value === false) continue;
    if (Array.isArray(value)) {
      if (value.length) params.set(key, value.join(','));
    } else {
      params.set(key, String(value));
    }
  }
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export const api = {
  moods: () => get<Mood[]>('/moods'),
  appUpdateRule: () => get<AppUpdateRule>('/app-version/customer'),
  restaurants: (query: DiscoverQuery = {}) =>
    get<Paginated<RestaurantCard>>('/discover/restaurants' + toQueryString(query)),
  featured: () => get<RestaurantCard[]>('/discover/featured'),
  // Home's "Surprise me": one random restaurant in the area, or nothing.
  surprise: (query: { provinceId?: string; districtId?: string; lat?: number; lng?: number; exclude?: string[] }) =>
    get<RestaurantCard | undefined>('/discover/surprise' + toQueryString(query)),
  ramadan: () => get<RamadanStatus>('/home/ramadan'),
  stampCard: (restaurantId: string) => get<StampCardOffer | null>(`/stamp-cards/${encodeURIComponent(restaurantId)}`),
  myStampCards: () => get<MyStampCard[]>('/customers/me/stamp-cards'),
  restaurantPage: (id: string) => get<RestaurantPage>(`/restaurants/${encodeURIComponent(id)}/public-page`),
  offers: (page = 1, query: OffersQuery = {}) => get<Paginated<Offer>>('/discover/offers' + toQueryString({ page, ...query })),
  budgetDishes: (page = 1, query: BudgetQuery = {}) =>
    get<Paginated<BudgetDish>>('/discover/budget-dishes' + toQueryString({ page, ...query })),
  // Explore search's dish row: dishes whose name matches the search words.
  searchDishes: (q: string) => get<Paginated<BudgetDish>>('/discover/dishes' + toQueryString({ q })),
  // The Home "healthy dishes" row (same card shape as the 5,000-or-less dishes).
  healthyDishes: (page = 1) => get<Paginated<BudgetDish>>('/discover/healthy-dishes' + toQueryString({ page })),
  events: (query: EventsQuery = {}) => get<Paginated<EventItem>>('/discover/events' + toQueryString(query)),
  eventAvailability: (restaurantId: string, eventId: string, date: string) =>
    get<{ capacity: number | null; reserved: number; remaining: number | null }>(
      `/restaurants/${restaurantId}/events/${eventId}/availability` + toQueryString({ date }),
    ),
  reserve: (restaurantId: string, eventId: string, input: ReservationInput) =>
    request<{ id: string; status: string }>('POST', `/restaurants/${restaurantId}/events/${eventId}/reservations`, input),
  // Account (WhatsApp code login).
  requestCode: (phone: string) =>
    request<{ sent: boolean; resendInSeconds: number }>('POST', '/customer-auth/request-code', { phone }),
  verifyCode: (phone: string, code: string) =>
    request<{ token: string; customer: Customer }>('POST', '/customer-auth/verify', { phone, code }),
  me: () => get<Customer>('/customers/me'),
  updateMe: (data: {
    name?: string;
    isPublic?: boolean;
    specialtyIds?: string[];
    notifyFollowing?: boolean;
    notifyCampaigns?: boolean;
  }) =>
    request<Customer>('PATCH', '/customers/me', data),
  visitCode: () => get<{ code: string; expiresInSeconds: number }>('/customers/me/visit-code'),
  myVisits: (page = 1) => get<Paginated<MyVisit>>('/customers/me/visits' + toQueryString({ page })),
  deleteMe: () => request<{ deleted: boolean }>('DELETE', '/customers/me'),
  followedIds: () => get<string[]>('/customers/me/follows/ids'),
  notifications: (page = 1) => get<Paginated<InboxNotification>>('/customers/me/notifications' + toQueryString({ page })),
  unreadNotifications: () => get<{ count: number }>('/customers/me/notifications/unread-count'),
  markNotificationsRead: () => request<{ count: number }>('POST', '/customers/me/notifications/read'),
  registerPushToken: (token: string, language: 'ar' | 'en') =>
    request<{ registered: boolean }>('POST', '/customers/me/push-token', { token, language }),
  removePushToken: (token: string) => request<{ removed: boolean }>('DELETE', '/customers/me/push-token', { token }),
  // A review photo, uploaded before the review is sent (same public upload
  // the restaurant's review page uses). Multipart, so not through request().
  uploadReviewPhoto: async (restaurantId: string, uri: string): Promise<string> => {
    const body = new FormData();
    body.append('file', { uri, name: 'review.jpg', type: 'image/jpeg' } as unknown as Blob);
    const res = await fetch(`${API_BASE_URL}/restaurants/${encodeURIComponent(restaurantId)}/reviews/photo-upload`, {
      method: 'POST',
      body,
    });
    if (!res.ok) throw new ApiError(res.status, 'Photo upload failed');
    return ((await res.json()) as { url: string }).url;
  },
  // Critics and helpful votes.
  critics: (specialtyId?: string) => get<Critic[]>('/critics' + toQueryString({ specialtyId })),
  critic: (id: string) => get<CriticProfile>(`/critics/${encodeURIComponent(id)}`),
  followedCritics: () => get<string[]>('/customers/me/critics/ids'),
  // Profile's "Critics I follow".
  followedCriticsList: () => get<Critic[]>('/customers/me/critics'),
  followCritic: (id: string) => request<{ following: boolean }>('POST', `/customers/me/critics/${encodeURIComponent(id)}`),
  unfollowCritic: (id: string) =>
    request<{ following: boolean }>('DELETE', `/customers/me/critics/${encodeURIComponent(id)}`),
  helpfulIds: (restaurantId: string) => get<string[]>('/customers/me/helpful' + toQueryString({ restaurantId })),
  toggleHelpful: (reviewId: string) =>
    request<{ helpful: boolean; count: number }>('POST', `/customers/me/reviews/${encodeURIComponent(reviewId)}/helpful`),
  reportReview: (reviewId: string, reason: ReportReason, note?: string) =>
    request<{ id: string }>('POST', `/customers/me/reviews/${encodeURIComponent(reviewId)}/report`, { reason, note }),
  supportTickets: () => get<SupportTicket[]>('/customers/me/support'),
  openSupportTicket: (topic: SupportTopic, text: string) =>
    request<SupportTicket>('POST', '/customers/me/support', { topic, text }),
  replySupportTicket: (id: string, text: string) =>
    request<SupportTicket>('POST', `/customers/me/support/${encodeURIComponent(id)}/messages`, { text }),
  writeReview: (restaurantId: string, input: ReviewInput) =>
    request<{ id: string }>('POST', `/customers/me/reviews/${encodeURIComponent(restaurantId)}`, input),
  myReviews: (page = 1) => get<Paginated<MyReview>>('/customers/me/reviews' + toQueryString({ page })),
  myBookings: (page = 1) => get<Paginated<MyBooking>>('/customers/me/bookings' + toQueryString({ page })),
  updateBooking: (id: string, data: { partySize?: number; notes?: string }) =>
    request<{ id: string; partySize: number; notes: string | null }>('PATCH', `/customers/me/bookings/${encodeURIComponent(id)}`, data),
  cancelBooking: (id: string) =>
    request<{ id: string; status: BookingStatus }>('PATCH', `/customers/me/bookings/${encodeURIComponent(id)}/cancel`),
  followedRestaurants: () =>
    get<{ id: string; nameEn: string; nameAr: string; logoUrl: string | null; district: NamedRef | null }[]>(
      '/customers/me/follows',
    ),
  follow: (restaurantId: string) =>
    request<{ following: boolean }>('POST', `/customers/me/follows/${encodeURIComponent(restaurantId)}`),
  unfollow: (restaurantId: string) =>
    request<{ following: boolean }>('DELETE', `/customers/me/follows/${encodeURIComponent(restaurantId)}`),
  // Filter chips.
  foodCategories: () => get<NamedRef[]>('/master-data/food-categories'),
  eventTypes: () => get<EventType[]>('/master-data/event-types'),
  provinces: () => get<Province[]>('/master-data/provinces'),
  // Home.
  homeBanners: () => get<HomeBanner[]>('/home/banners'),
  cuisines: () => get<Cuisine[]>('/discover/cuisines'),
  chefs: () => get<Chef[]>('/discover/chefs'),
};
