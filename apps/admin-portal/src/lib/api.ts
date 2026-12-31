import { auth, type AdminProfile } from './auth'

// Defaults to the local dev backend; set VITE_API_BASE_URL (e.g. in
// .env.local, gitignored) to point this at a deployed backend instead —
// needed to manage real data from a hosted app instead of this machine's
// own local database.
export const ROOT_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000'
export const API_BASE_URL = ROOT_URL + '/v1'

export interface Paginated<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

export type RestaurantStatus = 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'SUSPENDED'
export type PublishStatus = 'NOT_SUBMITTED' | 'PENDING' | 'APPROVED' | 'REJECTED'

// Admin-assigned price/quality tier - purely a label today, no effect on
// anything a restaurant or customer sees (see RestaurantClass's comment in
// the backend's schema.prisma).
export type RestaurantClass = 'LUXURY' | 'UPSCALE' | 'MODERATE' | 'BUDGET'
export const RESTAURANT_CLASS_LABELS: Record<RestaurantClass, string> = {
  LUXURY: 'Luxury ($$$$)',
  UPSCALE: 'Upscale ($$$)',
  MODERATE: 'Moderate ($$)',
  BUDGET: 'Budget ($)',
}

export interface RestaurantListItem {
  id: string
  codeNumber: string
  nameEn: string
  nameAr: string
  phone: string
  logoUrl: string | null
  status: RestaurantStatus
  statsVisible: boolean
  isVerified: boolean
  ownerEmail: string
  createdAt: string
  reviewedAt: string | null
  rejectionReason: string | null
  publishStatus: PublishStatus
  publishSubmittedAt: string | null
  publishRejectionReason: string | null
  publishReviewedAt: string | null
  province: { id: string; nameEn: string; nameAr: string } | null
  district: { id: string; nameEn: string; nameAr: string } | null
  businessTypes: { businessType: { id: string; nameEn: string; nameAr: string } }[]
  chain: { id: string; nameEn: string; nameAr: string } | null
  class: RestaurantClass | null
}

// A brand with multiple branches - admin-managed only, never self-declared
// by a restaurant owner (see RestaurantChain's comment in schema.prisma).
interface AdminActivityRestaurant {
  id: string
  nameEn: string
  nameAr: string
  codeNumber: string
}

// Matches the partner-app's own ScreenKey values (src/lib/nav.ts) for every
// section a restaurant can actually make changes in.
export type RestaurantActivitySection =
  | 'profile'
  | 'menu'
  | 'gallery'
  | 'promotions'
  | 'advertising'
  | 'chefManagement'
  | 'chefTable'
  | 'reviews'
  | 'reservations'
  | 'announcements'
  | 'settings'

export type AdminActivitySection = RestaurantActivitySection | 'blockedUpload' | 'adminSupportSession'

export const SECTION_LABELS: Record<AdminActivitySection, string> = {
  profile: 'Profile & Info',
  menu: 'Menu Management',
  gallery: 'Photo Gallery',
  promotions: 'Promotions',
  advertising: 'Advertising',
  chefManagement: 'Chef Management',
  chefTable: 'Chef Table & Events',
  reviews: 'Customer Reviews',
  reservations: 'Reservations',
  announcements: 'Inbox',
  settings: 'Settings & Staff',
  blockedUpload: 'Blocked Uploads',
  adminSupportSession: 'Admin Access',
}

export interface ActivityChange {
  field: string
  from: unknown
  to: unknown
}

// One item per restaurant self-service change (any section), plus the two
// admin-side exceptions: a blocked upload (something moderation stopped)
// and an admin "Manage as this restaurant" session - neither is the
// restaurant's own action, so both stay their own item types rather than
// reading as if the restaurant did it.
export type AdminActivityItem =
  | {
      type: 'restaurantActivity'
      id: string
      createdAt: string
      section: RestaurantActivitySection
      summary: string
      changes: ActivityChange[] | null
      restaurant: AdminActivityRestaurant
      actor: { kind: 'owner' | 'staff' | 'admin'; name: string | null }
    }
  // restaurant is null only for the rare case of an admin's own upload
  // getting blocked (see the backend's uploads/moderation.service.ts).
  | { type: 'blockedUpload'; id: string; createdAt: string; originalName: string; restaurant: AdminActivityRestaurant | null }
  // A "Manage as this restaurant" session an admin started.
  | { type: 'adminSupportSession'; id: string; createdAt: string; adminName: string; restaurant: AdminActivityRestaurant }

export interface Chain {
  id: string
  nameEn: string
  nameAr: string
  createdAt: string
  updatedAt: string
  _count: { restaurants: number }
}

export type MoodGroup = 'CLASSIC' | 'PEOPLE' | 'PLACE' | 'TIME' | 'FOOD' | 'SEASONAL'
export type RestaurantClassValue = 'LUXURY' | 'UPSCALE' | 'MODERATE' | 'BUDGET'

// The 🌿 Healthy tag - requested from the partner app, approved here.
export type HealthyStatus = 'NONE' | 'PENDING' | 'APPROVED' | 'REJECTED'

export interface HealthyRestaurant {
  id: string
  codeNumber: string
  nameEn: string
  nameAr: string
  logoUrl: string | null
  healthyStatus: HealthyStatus
  healthyRequestedAt: string | null
  healthyRequestNote: string | null
  healthyRejectionReason: string | null
  healthyReviewedAt: string | null
  district: { nameEn: string; nameAr: string } | null
  dishes: { id: string; nameEn: string; nameAr: string; price: string; photoUrl: string | null }[]
}

// A banner at the top of the customer app's Home - see HomeBanner in the
// backend's schema.prisma.
export type HomeBannerLink = 'NONE' | 'RESTAURANT' | 'MOOD' | 'HEALTHY' | 'OFFERS' | 'EVENTS'

// ── Customers (customer app accounts) ──────────────────────────────────
interface RestaurantRef {
  id: string
  nameEn: string
  nameAr: string
}

export interface CustomerListItem {
  id: string
  phone: string
  name: string | null
  isPublic: boolean
  createdAt: string
  blockedAt: string | null
  blockedReason: string | null
  visitCount: number
  reviewCount: number
  followCount: number
  level: number
}

export interface CustomerStats {
  total: number
  newThisWeek: number
  blocked: number
  visitedThisWeek: number
}

export type CustomerBookingStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED' | 'NO_SHOW'

export interface CustomerDetail {
  id: string
  phone: string
  name: string | null
  isPublic: boolean
  createdAt: string
  blockedAt: string | null
  blockedReason: string | null
  blockedBy: { fullName: string } | null
  level: number
  nextLevelAt: number | null
  visitCount: number
  reviewCount: number
  followCount: number
  supportTicketCount: number
  visits: { id: string; visitDate: string; createdAt: string; restaurant: RestaurantRef }[]
  reviews: {
    id: string
    rating: number
    text: string | null
    createdAt: string
    moderationStatus: ModerationStatus
    restaurant: RestaurantRef
  }[]
  follows: { createdAt: string; restaurant: RestaurantRef }[]
  bookings: {
    id: string
    partySize: number
    reservationDate: string
    status: CustomerBookingStatus
    event: { titleEn: string }
    restaurant: RestaurantRef
  }[]
}

export interface LevelCustomer {
  id: string
  name: string | null
  phone: string
  isPublic: boolean
  createdAt: string
  visitCount: number
  level: number
  nextLevelAt: number | null
}

export interface CustomerLevels {
  distribution: { level: number; fromVisits: number; customers: number }[]
  topCustomers: LevelCustomer[]
  nearNextLevel: LevelCustomer[]
}

export type SupportTopic = 'BOOKING' | 'RESTAURANT_INFO' | 'LOGIN' | 'ACCOUNT' | 'OTHER'
export type SupportStatus = 'OPEN' | 'WAITING' | 'CLOSED'

export interface SupportTicketItem {
  id: string
  topic: SupportTopic
  status: SupportStatus
  createdAt: string
  updatedAt: string
  customer: { id: string; name: string | null; phone: string }
  restaurant: RestaurantRef | null
  lastMessage: string
  lastFromCustomer: boolean
}

export interface SupportTicketDetail {
  id: string
  topic: SupportTopic
  status: SupportStatus
  createdAt: string
  restaurant: RestaurantRef | null
  customer: { id: string; name: string | null; phone: string; createdAt: string; blockedAt: string | null }
  messages: { id: string; text: string; createdAt: string; fromAdmin: { fullName: string } | null }[]
  recentBookings: {
    id: string
    reservationDate: string
    partySize: number
    status: CustomerBookingStatus
    event: { titleEn: string }
    restaurant: RestaurantRef
  }[]
  recentVisits: { id: string; visitDate: string; restaurant: RestaurantRef }[]
}

export type ReportReason = 'FAKE_REVIEW' | 'ABUSIVE' | 'SPAM' | 'UNDISCLOSED_PAID' | 'OTHER'
export type ReportStatus = 'OPEN' | 'DISMISSED' | 'ACTIONED'
export type ReportAction = 'DISMISS' | 'HIDE_REVIEW' | 'BLOCK_CUSTOMER'

export interface ReportItem {
  id: string
  reason: ReportReason
  note: string | null
  status: ReportStatus
  resolution: string | null
  resolvedAt: string | null
  createdAt: string
  resolvedBy: { fullName: string } | null
  reporterCustomer: { id: string; name: string | null; phone: string } | null
  reporterRestaurant: RestaurantRef | null
  reportedCustomer: { id: string; name: string | null; phone: string; blockedAt: string | null } | null
  review: {
    id: string
    reviewerName: string
    rating: number
    text: string | null
    createdAt: string
    moderationStatus: ModerationStatus
    restaurant: RestaurantRef
    _count: { reports: number }
  }
}

export interface CriticAdminItem {
  id: string
  name: string | null
  phone: string
  isPublic: boolean
  isStar: boolean
  criticHidden: boolean
  blockedAt: string | null
  visitCount: number
  reviewCount: number
  followerCount: number
  level: number
  isCritic: boolean
}

export interface CampaignAudience {
  minLevel?: number
  followersOfRestaurantId?: string
}

export interface CampaignPayload extends CampaignAudience {
  titleEn: string
  titleAr: string
  bodyEn: string
  bodyAr: string
  linkType: HomeBannerLink
  linkValue?: string
}

export interface CampaignItem {
  id: string
  titleEn: string
  titleAr: string
  bodyEn: string
  bodyAr: string
  linkType: HomeBannerLink
  minLevel: number | null
  followersOfRestaurantId: string | null
  recipientCount: number
  sentAt: string
  sentBy: { fullName: string } | null
}

export interface HomeBanner {
  id: string
  titleEn: string
  titleAr: string
  subtitleEn: string | null
  subtitleAr: string | null
  imageUrl: string | null
  color: string | null
  linkType: HomeBannerLink
  linkValue: string | null
  startsAt: string | null
  endsAt: string | null
  isActive: boolean
  sortOrder: number
}

export type HomeBannerPayload = Omit<HomeBanner, 'id'>

// A "What's the mood today?" tile on the customer app's Home screen - see
// the Mood model in the backend's schema.prisma for how matching works.
export interface Mood {
  id: string
  nameEn: string
  nameAr: string
  emoji: string
  photoUrl: string | null
  group: MoodGroup
  foodsEn: string | null
  foodsAr: string | null
  matchNotes: string | null
  businessTypeIds: string[]
  foodCategoryIds: string[]
  facilityIds: string[]
  eventTypeIds: string[]
  classes: RestaurantClassValue[]
  healthyOnly: boolean
  openAfterMidnight: boolean
  startsAt: string | null
  endsAt: string | null
  isActive: boolean
  sortOrder: number
}

export type MoodPayload = Omit<Mood, 'id' | 'sortOrder'>

export interface AdminUserItem {
  id: string
  email: string
  fullName: string
  role: 'SUPER_ADMIN' | 'MODERATOR'
  isActive: boolean
  createdAt: string
  twoFactorEnabled: boolean
}

export interface CreateAdminUserPayload {
  email: string
  password: string
  fullName: string
  role: 'SUPER_ADMIN' | 'MODERATOR'
}

export interface PlatformStats {
  totalPartners: number
  activeCount: number
  inactiveCount: number
  pendingApprovals: number
  rejectedCount: number
  totalReviews: number
  flaggedReviews: number
}

export type ModerationStatus = 'VISIBLE' | 'FLAGGED' | 'HIDDEN'

export interface ReviewItem {
  id: string
  reviewerName: string
  rating: number
  text: string | null
  createdAt: string
  moderationStatus: ModerationStatus
  restaurant: { id: string; nameEn: string; nameAr: string; codeNumber: string }
  reply: { id: string; text: string } | null
  photos: { id: string; url: string; moderationStatus: ModerationStatus }[]
}

export interface RestaurantDetail extends RestaurantListItem {
  latitude: number | null
  longitude: number | null
  // The restaurant's active menu average, computed server-side - shown
  // alongside the class picker so it's an informed choice, not a guess.
  averageDishPrice: number | null
  foodCategories: { foodCategory: { id: string; nameEn: string; nameAr: string } }[]
  facilities: { facility: { id: string; nameEn: string; nameAr: string } }[]
  openingHours: {
    dayOfWeek: number
    isClosed: boolean
    openTime: string | null
    closeTime: string | null
  }[]
}

export interface VerificationDocument {
  id: string
  url: string
  createdAt: string
}

export interface PublishReviewDetail extends RestaurantDetail {
  crewCount: number | null
  crewPhotoUrl: string | null
  publishReviewedBy: { fullName: string } | null
  dishes: {
    id: string
    nameEn: string
    nameAr: string
    price: string
    photoUrl: string | null
    isMostOrdered: boolean
    moderationStatus: ModerationStatus
    menuCategory: { id: string; nameEn: string; nameAr: string } | null
  }[]
  galleryPhotos: {
    id: string
    album: 'FOOD' | 'MENU' | 'AMBIENCE'
    url: string
    caption: string | null
    moderationStatus: ModerationStatus
    ambienceSubCategory: 'OUTDOOR' | 'INDOOR' | 'OTHER' | null
    dish: { id: string; nameEn: string } | null
  }[]
  chefProfiles: {
    id: string
    role: 'HEAD_CHEF' | 'SOUS_CHEF'
    name: string
    photoUrl: string | null
    speciality: string | null
    yearsExperience: number | null
    awards: string[]
  }[]
  events: {
    id: string
    titleEn: string
    titleAr: string
    descriptionEn: string | null
    photoUrl: string | null
    price: string | null
    isActive: boolean
    moderationStatus: ModerationStatus
    eventType: { id: string; nameEn: string; nameAr: string; icon: string | null }
  }[]
  staffUsers: {
    id: string
    email: string
    fullName: string
    role: 'MANAGER' | 'MENU_EDITOR'
    isActive: boolean
    createdAt: string
  }[]
}

export interface ModeratableDishItem {
  id: string
  nameEn: string
  nameAr: string
  photoUrl: string | null
  moderationStatus: ModerationStatus
  createdAt: string
  restaurant: { id: string; nameEn: string; nameAr: string; codeNumber: string }
}

export interface ModeratableGalleryPhotoItem {
  id: string
  url: string
  caption: string | null
  album: 'FOOD' | 'MENU' | 'AMBIENCE'
  moderationStatus: ModerationStatus
  createdAt: string
  restaurant: { id: string; nameEn: string; nameAr: string; codeNumber: string }
}

export interface ModeratableEventItem {
  id: string
  titleEn: string
  titleAr: string
  photoUrl: string | null
  moderationStatus: ModerationStatus
  createdAt: string
  restaurant: { id: string; nameEn: string; nameAr: string; codeNumber: string }
}

export type ReservationStatus = 'PENDING' | 'CONFIRMED' | 'CANCELLED' | 'COMPLETED' | 'NO_SHOW'

export interface AdminEventItem {
  id: string
  titleEn: string
  titleAr: string
  photoUrl: string | null
  price: string | null
  capacity: number | null
  isRecurring: boolean
  eventDate: string | null
  recurringDaysOfWeek: number[]
  recurringTime: string | null
  isActive: boolean
  moderationStatus: ModerationStatus
  createdAt: string
  eventType: { id: string; nameEn: string; nameAr: string; icon: string | null }
  restaurant: { id: string; nameEn: string; nameAr: string; codeNumber: string }
  _count: { reservations: number }
}

export interface AdminEventReservationItem {
  id: string
  guestName: string
  guestPhone: string
  partySize: number
  reservationDate: string
  status: ReservationStatus
  notes: string | null
  createdAt: string
}

export interface InfoOverdueItem {
  id: string
  nameEn: string
  nameAr: string
  phone: string
  everConfirmed: boolean
  days: number
}

// Game Questions page: restaurants' own table-game questions to approve.
export type GameQuestionStatus = 'PENDING' | 'APPROVED' | 'REJECTED'

export interface TableGameQuestionItem {
  id: string
  text: string
  choices: string[]
  correctIndex: number
  status: GameQuestionStatus
  rejectionReason: string | null
  createdAt: string
  restaurant: { id: string; nameEn: string; nameAr: string; codeNumber: string }
}

// App Updates page: the lowest app version allowed, per app.
export interface AppUpdateRule {
  minVersion: string | null
  mode: 'force' | 'soft'
  iosUrl: string | null
}
export interface AppVersionSettings {
  customer: AppUpdateRule
  partner: AppUpdateRule
}

export interface RamadanSettings {
  enabled: boolean
  startDate: string
  endDate: string
  iftarEventTypeId: string | null
  suhoorMoodId: string | null
}

export type MasterDataKind = 'business-types' | 'food-categories' | 'menu-categories' | 'facilities' | 'event-types'

export interface MasterDataItemFull {
  id: string
  nameEn: string
  nameAr: string
  sortOrder: number
  isActive: boolean
  icon?: string | null
  // Food categories only: the Home cuisine circle.
  photoUrl?: string | null
  showOnHome?: boolean
  kind?: FoodCategoryKind
}

export type FoodCategoryKind = 'CUISINE' | 'DISH' | 'PLACE'

export interface MasterDataItemPayload {
  nameEn: string
  nameAr: string
  sortOrder?: number
  icon?: string
  isActive?: boolean
  photoUrl?: string | null
  showOnHome?: boolean
  kind?: FoodCategoryKind
}

export type FeaturedStatus = 'PENDING' | 'APPROVED' | 'REJECTED'
export type FeaturedInitiator = 'RESTAURANT' | 'ADMIN'

export interface FeaturedPlacementItem {
  id: string
  restaurantId: string
  initiator: FeaturedInitiator
  reason: string | null
  note: string | null
  startDate: string | null
  endDate: string | null
  status: FeaturedStatus
  rejectionReason: string | null
  isActive: boolean
  isCurrentlyActive: boolean
  createdAt: string
  reviewedBy: { fullName: string } | null
  restaurant: { id: string; nameEn: string; nameAr: string; codeNumber: string }
}

export type PromotionStatus = 'PENDING' | 'APPROVED' | 'REJECTED'
export type PromotionDiscountType = 'PERCENTAGE' | 'FIXED_AMOUNT'
export type PromotionScope = 'WHOLE_MENU' | 'SPECIFIC_DISHES'

export interface PromotionItem {
  id: string
  titleEn: string
  titleAr: string
  descriptionEn: string | null
  descriptionAr: string | null
  photoUrl: string | null
  discountType: PromotionDiscountType
  discountValue: string
  scope: PromotionScope
  isRecurring: boolean
  validFrom: string | null
  validUntil: string | null
  recurringDayOfWeek: number | null
  startTime: string | null
  endTime: string | null
  status: PromotionStatus
  rejectionReason: string | null
  isActive: boolean
  createdAt: string
  dishes: { dish: { id: string; nameEn: string; nameAr: string; price: string } }[]
  reviewedBy: { fullName: string } | null
  restaurant: { id: string; nameEn: string; nameAr: string; codeNumber: string }
}

export interface NotificationItem {
  id: string
  titleEn: string
  titleAr: string
  bodyEn: string
  bodyAr: string
  actionRequired: boolean
  createdAt: string
  createdBy: { fullName: string }
  recipientCount: number
  readCount: number
  acknowledgedCount: number
  unseenReplyCount: number
}

export interface NotificationRecipientDetail {
  id: string
  readAt: string | null
  acknowledgedAt: string | null
  replyText: string | null
  repliedAt: string | null
  restaurant: { id: string; nameEn: string; nameAr: string; codeNumber: string }
}

export interface CreateNotificationPayload {
  titleEn: string
  titleAr: string
  bodyEn: string
  bodyAr: string
  actionRequired?: boolean
  restaurantId?: string
  provinceId?: string
  businessTypeId?: string
}

export interface LoyaltyTierItem {
  id: string
  labelEn: string
  labelAr: string
  thresholdCount: number
  rewardEn: string
  rewardAr: string
  sortOrder: number
  isActive: boolean
  createdAt: string
}

export interface LoyaltyTierPayload {
  labelEn: string
  labelAr: string
  thresholdCount: number
  rewardEn: string
  rewardAr: string
  sortOrder?: number
  isActive?: boolean
}

export interface LoyaltyRewardItem {
  id: string
  guestPhone: string
  tierId: string
  tierLabelEn: string
  tierLabelAr: string
  rewardEn: string
  rewardAr: string
  bookingCountAtIssuance: number
  issuedAt: string
  redeemedAt: string | null
  issuedBy: { fullName: string } | null
}

export interface LoyaltyGuestLookupResult {
  phone: string
  qualifyingBookingCount: number
  restaurantsVisited: { id: string; nameEn: string; nameAr: string; codeNumber: string }[]
  currentTier: { id: string; labelEn: string; labelAr: string } | null
  rewards: LoyaltyRewardItem[]
}

export interface District {
  id: string
  nameEn: string
  nameAr: string
  code: string
  sortOrder: number
  isActive: boolean
  zoneId?: string | null
}

// A grouping layer between Province and District, only present for
// provinces big enough to need it (today: just Baghdad, split into its two
// historic sides of the Tigris). A province with no zones has an empty
// zones array and its districts sit directly under it, same as before this
// existed - see the Zone model's own comment in schema.prisma.
export interface Zone {
  id: string
  nameEn: string
  nameAr: string
  code: string
  sortOrder: number
  isActive: boolean
  districts: District[]
}

export interface Province extends District {
  districts: District[]
  zones: Zone[]
}

export interface FeatureFlagOverrideItem {
  id: string
  enabled: boolean
  restaurant: { id: string; nameEn: string; nameAr: string; codeNumber: string } | null
  district: { id: string; nameEn: string; nameAr: string; province: { nameEn: string; nameAr: string } } | null
  province: { id: string; nameEn: string; nameAr: string } | null
}

export interface FeatureFlagItem {
  id: string
  key: string
  labelEn: string
  defaultEnabled: boolean
  overrides: FeatureFlagOverrideItem[]
}

class UnauthorizedError extends Error {}

// The CSRF token can't live in a cookie the way the auth token does - the
// admin portal and this API are different domains, so a cookie this API
// sets is never visible to this page's own document.cookie no matter how
// its flags are set (that was tried once and silently broke every mutating
// request - see adminAuthCookies.ts on the backend for the full story).
// Instead the backend hands this page the token directly in the JSON body
// of login/me, kept here in memory only (same lifetime as `auth`'s admin
// profile - wiped on refresh, re-fetched via api.me()).
let csrfToken: string | null = null

function csrfHeaders(): HeadersInit {
  return csrfToken ? { 'x-csrf-token': csrfToken } : {}
}

async function handle<T>(res: Response): Promise<T> {
  if (res.status === 401) {
    auth.clear()
    csrfToken = null
    throw new UnauthorizedError('Session expired, please sign in again')
  }
  if (!res.ok) throw new Error(`Request failed: ${res.status}`)
  return res.json()
}

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, { credentials: 'include' })
  return handle<T>(res)
}

async function send<T>(method: 'POST' | 'PATCH' | 'PUT' | 'DELETE', path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    method,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...csrfHeaders() },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  return handle<T>(res)
}

// Builds a "?a=1&b=2" query string from an object, skipping any key whose
// value is undefined, null, or an empty string — used by every paginated
// list call below so each one doesn't have to hand-build its own params.
function qsFrom(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue
    search.set(key, String(value))
  }
  const qs = search.toString()
  return qs ? `?${qs}` : ''
}

export const api = {
  // The token comes back as an httpOnly cookie (see the backend's
  // adminLogin), never in this response body - credentials: 'include' is
  // what makes the browser actually store the Set-Cookie the server sends.
  // A 2FA-enabled admin gets no cookie yet here - just a short-lived
  // pendingToken to hand to completeTwoFactor() alongside their code.
  async login(
    email: string,
    password: string,
  ): Promise<{ admin: AdminProfile } | { twoFactorRequired: true; pendingToken: string }> {
    const res = await fetch(`${API_BASE_URL}/auth/admin/login`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    const data = await res.json()
    if (!res.ok) throw new Error(data.message || 'Invalid email or password')
    if ('csrfToken' in data) csrfToken = data.csrfToken
    return data
  },

  async completeTwoFactor(pendingToken: string, code: string): Promise<{ admin: AdminProfile }> {
    const res = await fetch(`${API_BASE_URL}/auth/admin/login/2fa`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pendingToken, code }),
    })
    const data = await res.json()
    if (!res.ok) throw new Error(data.message || 'Invalid code')
    csrfToken = data.csrfToken
    return data
  },

  setupTwoFactor: () => send<{ secret: string; otpauthUrl: string }>('POST', '/auth/admin/2fa/setup'),
  enableTwoFactor: (code: string) => send<{ success: true }>('POST', '/auth/admin/2fa/enable', { code }),
  disableTwoFactor: (code: string) => send<{ success: true }>('POST', '/auth/admin/2fa/disable', { code }),

  async logout(): Promise<void> {
    await fetch(`${API_BASE_URL}/auth/admin/logout`, { method: 'POST', credentials: 'include' })
    csrfToken = null
  },

  // The only way to know "am I still signed in" on a fresh page load - the
  // auth cookie is httpOnly, so this page's own JS can't just check for it.
  // Also re-fetches the CSRF token, which only ever lived in memory and is
  // gone after any page refresh.
  async me(): Promise<{ admin: AdminProfile }> {
    const data = await get<{ admin: AdminProfile; csrfToken: string }>('/auth/admin/me')
    csrfToken = data.csrfToken
    return { admin: data.admin }
  },

  restaurants: (filters?: {
    status?: RestaurantStatus
    publishStatus?: PublishStatus
    provinceId?: string
    districtId?: string
    businessTypeId?: string
    foodCategoryId?: string
    search?: string
    page?: number
  }) => {
    const params = new URLSearchParams()
    if (filters?.status) params.set('status', filters.status)
    if (filters?.publishStatus) params.set('publishStatus', filters.publishStatus)
    if (filters?.provinceId) params.set('provinceId', filters.provinceId)
    if (filters?.districtId) params.set('districtId', filters.districtId)
    if (filters?.businessTypeId) params.set('businessTypeId', filters.businessTypeId)
    if (filters?.foodCategoryId) params.set('foodCategoryId', filters.foodCategoryId)
    if (filters?.search) params.set('search', filters.search)
    if (filters?.page) params.set('page', String(filters.page))
    const qs = params.toString()
    return get<Paginated<RestaurantListItem>>(`/restaurants${qs ? `?${qs}` : ''}`)
  },
  // Full, unpaginated - for "pick a restaurant" dropdowns (Advertising's
  // grant-placement picker, Feature Flags' and Notifications' targeting
  // pickers), unlike the (now paginated) restaurants() browsing list above.
  restaurantsPicker: (status?: RestaurantStatus) => get<RestaurantListItem[]>(`/restaurants/picker${qsFrom({ status })}`),
  restaurant: (id: string) => get<RestaurantDetail>(`/restaurants/${id}`),
  approve: (id: string) => send<RestaurantListItem>('PATCH', `/restaurants/${id}/approve`),
  reject: (id: string, reason?: string) =>
    send<RestaurantListItem>('PATCH', `/restaurants/${id}/reject`, { reason }),
  suspend: (id: string) => send<RestaurantListItem>('PATCH', `/restaurants/${id}/suspend`),
  setStatsVisibility: (id: string, statsVisible: boolean) =>
    send<RestaurantListItem>('PATCH', `/restaurants/${id}/stats-visibility`, { statsVisible }),
  setVerified: (id: string, isVerified: boolean) =>
    send<RestaurantListItem>('PATCH', `/restaurants/${id}/verify`, { isVerified }),
  verificationDocuments: (id: string) =>
    get<VerificationDocument[]>(`/admin/restaurants/${id}/verification-documents`),
  // A link, not a fetch - the backend signs a fresh URL on each click and
  // redirects, since the list's own signed URLs expire after 10 minutes.
  verificationDocumentViewUrl: (id: string, docId: string) =>
    `${API_BASE_URL}/admin/restaurants/${id}/verification-documents/${docId}/view`,
  setRestaurantChain: (id: string, chainId: string | null) =>
    send<RestaurantListItem>('PATCH', `/restaurants/${id}/chain`, { chainId }),
  setRestaurantClass: (id: string, restaurantClass: RestaurantClass | null) =>
    send<RestaurantListItem>('PATCH', `/restaurants/${id}/class`, { restaurantClass }),
  createAdminSupportSession: (id: string) =>
    send<{ accessToken: string; restaurant: { id: string; nameEn: string; nameAr: string } }>(
      'POST',
      `/restaurants/${id}/admin-support-session`,
    ),

  chains: () => get<Chain[]>('/chains'),
  adminActivity: (page?: number, section?: AdminActivitySection) =>
    get<Paginated<AdminActivityItem>>(`/admin-activity${qsFrom({ page, section })}`),
  recentBlockedCount: () => get<{ count: number }>('/admin-activity/recent-blocked-count'),
  createChain: (payload: { nameEn: string; nameAr: string }) => send<Chain>('POST', '/chains', payload),
  updateChain: (id: string, payload: { nameEn: string; nameAr: string }) =>
    send<Chain>('PATCH', `/chains/${id}`, payload),
  deleteChain: (id: string) => send<{ id: string }>('DELETE', `/chains/${id}`),

  healthy: (status?: Exclude<HealthyStatus, 'NONE'>) => get<HealthyRestaurant[]>(`/admin/healthy${qsFrom({ status })}`),
  setHealthy: (restaurantId: string, isHealthy: boolean, reason?: string) =>
    send<unknown>('PATCH', `/admin/healthy/${restaurantId}`, { isHealthy, reason }),

  customers: (q?: string, blocked?: boolean, page?: number) =>
    get<Paginated<CustomerListItem>>(`/admin/customers${qsFrom({ q, blocked: blocked ? 'true' : undefined, page })}`),
  customerStats: () => get<CustomerStats>('/admin/customers/stats'),
  customerAlerts: () => get<{ support: number; reports: number; healthy: number }>('/admin/customers/alerts'),
  customerLevels: () => get<CustomerLevels>('/admin/customers/levels'),
  customer: (id: string) => get<CustomerDetail>(`/admin/customers/${id}`),
  blockCustomer: (id: string, reason: string) => send<CustomerDetail>('PATCH', `/admin/customers/${id}/block`, { reason }),
  unblockCustomer: (id: string) => send<CustomerDetail>('PATCH', `/admin/customers/${id}/unblock`),
  signOutCustomer: (id: string) => send<{ signedOut: boolean }>('POST', `/admin/customers/${id}/sign-out`),
  deleteCustomer: (id: string) => send<{ deleted: boolean }>('DELETE', `/admin/customers/${id}`),
  removeCustomerVisit: (visitId: string) => send<{ id: string }>('DELETE', `/admin/customers/visits/${visitId}`),
  reports: (status?: ReportStatus, page?: number) =>
    get<Paginated<ReportItem> & { statusCounts: Record<ReportStatus, number> }>(`/admin/reports${qsFrom({ status, page })}`),
  resolveReport: (id: string, action: ReportAction, note?: string) =>
    send<{ id: string; status: ReportStatus }>('PATCH', `/admin/reports/${id}`, { action, note }),
  critics: () => get<CriticAdminItem[]>('/admin/customers/critics'),
  setCustomerStar: (id: string, isStar: boolean) => send<unknown>('PATCH', `/admin/customers/${id}/star`, { isStar }),
  setCriticHidden: (id: string, hidden: boolean) =>
    send<unknown>('PATCH', `/admin/customers/${id}/critic-hidden`, { hidden }),
  supportTickets: (status?: SupportStatus, page?: number) =>
    get<Paginated<SupportTicketItem> & { statusCounts: Record<SupportStatus, number> }>(
      `/admin/customer-support${qsFrom({ status, page })}`,
    ),
  supportTicket: (id: string) => get<SupportTicketDetail>(`/admin/customer-support/${id}`),
  replySupportTicket: (id: string, text: string) =>
    send<SupportTicketDetail>('POST', `/admin/customer-support/${id}/reply`, { text }),
  setSupportTicketStatus: (id: string, status: SupportStatus) =>
    send<SupportTicketDetail>('PATCH', `/admin/customer-support/${id}/status`, { status }),

  campaigns: (page?: number) => get<Paginated<CampaignItem>>(`/admin/campaigns${qsFrom({ page })}`),
  previewCampaign: (audience: CampaignAudience) =>
    send<{ customers: number; weeklyLimit: number }>('POST', '/admin/campaigns/preview', audience),
  sendCampaign: (payload: CampaignPayload) =>
    send<{ id: string; recipientCount: number }>('POST', '/admin/campaigns', payload),

  homeBanners: () => get<HomeBanner[]>('/home/banners/admin'),
  ramadanSettings: () => get<RamadanSettings>('/home/ramadan/admin'),
  infoOverdue: () => get<InfoOverdueItem[]>('/info-check/admin'),
  tableGameQuestions: (status: GameQuestionStatus) => get<TableGameQuestionItem[]>(`/table-game/admin/questions?status=${status}`),
  reviewTableGameQuestion: (id: string, approve: boolean, reason?: string) =>
    send<unknown>('POST', `/table-game/admin/questions/${id}/review`, { approve, reason }),
  appVersionSettings: () => get<AppVersionSettings>('/app-version/admin'),
  updateAppVersionSettings: (payload: AppVersionSettings) => send<AppVersionSettings>('PUT', '/app-version/admin', payload),
  updateRamadanSettings: (payload: RamadanSettings) => send<RamadanSettings>('PUT', '/home/ramadan/admin', payload),
  createHomeBanner: (payload: HomeBannerPayload) => send<HomeBanner>('POST', '/home/banners/admin', payload),
  updateHomeBanner: (id: string, payload: HomeBannerPayload) =>
    send<HomeBanner>('PATCH', `/home/banners/admin/${id}`, payload),
  deleteHomeBanner: (id: string) => send<{ id: string }>('DELETE', `/home/banners/admin/${id}`),
  // An image for the admin's own content (banners), stored with every
  // other upload. Multipart, so it skips send()'s JSON body.
  uploadImage: async (file: File): Promise<{ url: string }> => {
    const body = new FormData()
    body.append('file', file)
    const res = await fetch(`${API_BASE_URL}/uploads`, {
      method: 'POST',
      credentials: 'include',
      headers: csrfHeaders(),
      body,
    })
    return handle<{ url: string }>(res)
  },

  moods: () => get<Mood[]>('/moods/admin'),
  createMood: (payload: MoodPayload) => send<Mood>('POST', '/moods/admin', payload),
  updateMood: (id: string, payload: MoodPayload) => send<Mood>('PATCH', `/moods/admin/${id}`, payload),
  setMoodActive: (id: string, isActive: boolean) => send<Mood>('PATCH', `/moods/admin/${id}/active`, { isActive }),
  reorderMoods: (ids: string[]) => send<Mood[]>('PATCH', '/moods/admin/reorder', { ids }),
  deleteMood: (id: string) => send<{ id: string }>('DELETE', `/moods/admin/${id}`),

  publishReview: (id: string) => get<PublishReviewDetail>(`/restaurants/${id}/publish-review`),
  moderatePublish: (id: string, status: 'APPROVED' | 'REJECTED', rejectionReason?: string) =>
    send<RestaurantListItem>('PATCH', `/restaurants/${id}/publish-moderate`, { status, rejectionReason }),

  moderatableDishes: (status?: ModerationStatus, page?: number) =>
    get<Paginated<ModeratableDishItem>>(`/admin/dishes${qsFrom({ status, page })}`),
  moderateDish: (id: string, status: ModerationStatus) =>
    send<ModeratableDishItem>('PATCH', `/admin/dishes/${id}/moderate`, { status }),

  moderatableGalleryPhotos: (status?: ModerationStatus, page?: number) =>
    get<Paginated<ModeratableGalleryPhotoItem>>(`/admin/gallery-photos${qsFrom({ status, page })}`),
  moderateGalleryPhoto: (id: string, status: ModerationStatus) =>
    send<ModeratableGalleryPhotoItem>('PATCH', `/admin/gallery-photos/${id}/moderate`, { status }),

  moderatableEvents: (status?: ModerationStatus, page?: number) =>
    get<Paginated<ModeratableEventItem>>(`/admin/events${qsFrom({ status, page })}`),
  moderateEvent: (id: string, status: ModerationStatus) =>
    send<ModeratableEventItem>('PATCH', `/admin/events/${id}/moderate`, { status }),

  // Busiest-first, with optional search across title/restaurant - a
  // different view onto the same /admin/events endpoint moderatableEvents
  // above uses (see events.service.ts's adminList for why one endpoint
  // supports both).
  adminEvents: (search?: string, page?: number) =>
    get<Paginated<AdminEventItem>>(`/admin/events${qsFrom({ search, page, sort: 'reservationCount' })}`),
  adminEventReservations: (id: string) => get<AdminEventReservationItem[]>(`/admin/events/${id}/reservations`),

  masterData: (kind: MasterDataKind) => get<MasterDataItemFull[]>(`/master-data/admin/${kind}`),
  createMasterDataItem: (kind: MasterDataKind, payload: MasterDataItemPayload) =>
    send<MasterDataItemFull>('POST', `/master-data/admin/${kind}`, payload),
  updateMasterDataItem: (kind: MasterDataKind, id: string, payload: Partial<MasterDataItemPayload>) =>
    send<MasterDataItemFull>('PATCH', `/master-data/admin/${kind}/${id}`, payload),
  deleteMasterDataItem: (kind: MasterDataKind, id: string) =>
    send<{ id: string }>('DELETE', `/master-data/admin/${kind}/${id}`),

  provinces: () => get<Province[]>('/master-data/admin/provinces'),
  createProvince: (payload: { nameEn: string; nameAr: string; code: string; sortOrder?: number }) =>
    send<District>('POST', '/master-data/admin/provinces', payload),
  updateProvince: (id: string, payload: Partial<MasterDataItemPayload & { code: string }>) =>
    send<District>('PATCH', `/master-data/admin/provinces/${id}`, payload),
  deleteProvince: (id: string) => send<{ id: string }>('DELETE', `/master-data/admin/provinces/${id}`),

  createDistrict: (provinceId: string, payload: { nameEn: string; nameAr: string; code: string; sortOrder?: number }) =>
    send<District>('POST', `/master-data/admin/provinces/${provinceId}/districts`, payload),
  updateDistrict: (id: string, payload: Partial<MasterDataItemPayload & { code: string; zoneId: string | null }>) =>
    send<District>('PATCH', `/master-data/admin/districts/${id}`, payload),
  deleteDistrict: (id: string) => send<{ id: string }>('DELETE', `/master-data/admin/districts/${id}`),

  createZone: (provinceId: string, payload: { nameEn: string; nameAr: string; code: string; sortOrder?: number }) =>
    send<Zone>('POST', `/master-data/admin/provinces/${provinceId}/zones`, payload),
  updateZone: (id: string, payload: Partial<MasterDataItemPayload & { code: string }>) =>
    send<Zone>('PATCH', `/master-data/admin/zones/${id}`, payload),
  deleteZone: (id: string) => send<{ id: string }>('DELETE', `/master-data/admin/zones/${id}`),
  createDistrictForZone: (zoneId: string, payload: { nameEn: string; nameAr: string; code: string; sortOrder?: number }) =>
    send<District>('POST', `/master-data/admin/zones/${zoneId}/districts`, payload),

  reviews: (status?: ModerationStatus, page?: number) => get<Paginated<ReviewItem>>(`/reviews${qsFrom({ status, page })}`),
  moderateReview: (id: string, status: ModerationStatus) =>
    send<ReviewItem>('PATCH', `/reviews/${id}/moderate`, { status }),

  platformStats: () => get<PlatformStats>('/admin/stats'),

  adminUsers: () => get<AdminUserItem[]>('/admin-users'),
  createAdminUser: (payload: CreateAdminUserPayload) => send<AdminUserItem>('POST', '/admin-users', payload),
  updateAdminUser: (id: string, payload: Partial<Pick<AdminUserItem, 'fullName' | 'role' | 'isActive'>>) =>
    send<AdminUserItem>('PATCH', `/admin-users/${id}`, payload),

  promotions: (status?: PromotionStatus, page?: number) =>
    get<Paginated<PromotionItem>>(`/admin/promotions${qsFrom({ status, page })}`),
  moderatePromotion: (id: string, status: 'APPROVED' | 'REJECTED', rejectionReason?: string) =>
    send<PromotionItem>('PATCH', `/admin/promotions/${id}/moderate`, { status, rejectionReason }),

  featured: (status?: FeaturedStatus) =>
    get<FeaturedPlacementItem[]>(`/admin/featured${status ? `?status=${status}` : ''}`),
  grantFeatured: (payload: { restaurantId: string; note?: string; startDate?: string; endDate?: string }) =>
    send<FeaturedPlacementItem>('POST', '/admin/featured/grant', payload),
  moderateFeatured: (
    id: string,
    payload: { status: 'APPROVED' | 'REJECTED'; rejectionReason?: string; startDate?: string; endDate?: string },
  ) => send<FeaturedPlacementItem>('PATCH', `/admin/featured/${id}/moderate`, payload),
  revokeFeatured: (id: string) => send<FeaturedPlacementItem>('PATCH', `/admin/featured/${id}/revoke`),

  loyaltyTiers: () => get<LoyaltyTierItem[]>('/admin/loyalty/tiers'),
  createLoyaltyTier: (payload: LoyaltyTierPayload) => send<LoyaltyTierItem>('POST', '/admin/loyalty/tiers', payload),
  updateLoyaltyTier: (id: string, payload: Partial<LoyaltyTierPayload>) =>
    send<LoyaltyTierItem>('PATCH', `/admin/loyalty/tiers/${id}`, payload),
  loyaltyGuestLookup: (phone: string) =>
    get<LoyaltyGuestLookupResult>(`/admin/loyalty/guests/${encodeURIComponent(phone)}`),
  grantLoyaltyReward: (payload: { guestPhone: string; tierId: string }) =>
    send<LoyaltyRewardItem>('POST', '/admin/loyalty/rewards/grant', payload),
  redeemLoyaltyReward: (id: string) => send<LoyaltyRewardItem>('PATCH', `/admin/loyalty/rewards/${id}/redeem`),

  featureFlags: () => get<FeatureFlagItem[]>('/admin/feature-flags'),
  updateFeatureFlagDefault: (id: string, defaultEnabled: boolean) =>
    send<FeatureFlagItem>('PATCH', `/admin/feature-flags/${id}`, { defaultEnabled }),
  setFeatureFlagOverride: (
    id: string,
    payload: { restaurantId?: string; districtId?: string; provinceId?: string; enabled: boolean },
  ) => send<FeatureFlagOverrideItem>('POST', `/admin/feature-flags/${id}/overrides`, payload),
  removeFeatureFlagOverride: (overrideId: string) =>
    send<{ id: string }>('DELETE', `/admin/feature-flags/overrides/${overrideId}`),

  notifications: () => get<NotificationItem[]>('/admin/notifications'),
  createNotification: (payload: CreateNotificationPayload) =>
    send<NotificationItem>('POST', '/admin/notifications', payload),
  notificationRecipients: (id: string) =>
    get<NotificationRecipientDetail[]>(`/admin/notifications/${id}/recipients`),
  deleteNotification: (id: string) => send<{ id: string }>('DELETE', `/admin/notifications/${id}`),
}

export { UnauthorizedError }
