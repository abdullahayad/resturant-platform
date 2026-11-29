import type { LucideIcon } from 'lucide-react-native';
import type { StaffRole } from './api';
import {
  LayoutDashboard,
  Store,
  BookOpen,
  Percent,
  Sparkles,
  Images,
  ChefHat,
  CalendarClock,
  Star,
  CalendarCheck,
  BarChart3,
  Inbox,
  Settings,
  Dices,
} from 'lucide-react-native';

export type ScreenKey =
  | 'dashboard'
  | 'profile'
  | 'menu'
  | 'gallery'
  | 'chefManagement'
  | 'chefTable'
  | 'reviews'
  | 'tableGame'
  | 'reservations'
  | 'analytics'
  | 'promotions'
  | 'advertising'
  | 'announcements'
  | 'settings';

export interface NavItem {
  key: ScreenKey;
  labelEn: string;
  icon: LucideIcon;
  // Each section's own icon colour in the menus (the icon sits on a soft
  // tile of the same colour).
  color: string;
  comingSoon?: boolean;
  // Hidden from MENU_EDITOR staff logins — the restaurant owner and
  // MANAGER staff always see every item.
  managerOrOwnerOnly?: boolean;
}

export const navItems: NavItem[] = [
  { key: 'dashboard', color: '#3B82F6', labelEn: 'Overview Dashboard', icon: LayoutDashboard },
  { key: 'profile', color: '#8B5CF6', labelEn: 'Profile & Info', icon: Store, managerOrOwnerOnly: true },
  { key: 'menu', color: '#F59E0B', labelEn: 'Menu Management', icon: BookOpen },
  { key: 'promotions', color: '#EF4444', labelEn: 'Promotions', icon: Percent },
  { key: 'advertising', color: '#EC4899', labelEn: 'Advertising', icon: Sparkles, managerOrOwnerOnly: true },
  { key: 'gallery', color: '#06B6D4', labelEn: 'Photo Gallery', icon: Images },
  { key: 'chefManagement', color: '#F97316', labelEn: 'Chef Management', icon: ChefHat },
  { key: 'chefTable', color: '#A855F7', labelEn: 'Chef Table & Events', icon: CalendarClock, managerOrOwnerOnly: true },
  { key: 'reviews', color: '#EAB308', labelEn: 'Customer Reviews', icon: Star },
  { key: 'tableGame', color: '#22C55E', labelEn: 'Table Game', icon: Dices },
  { key: 'reservations', color: '#14B8A6', labelEn: 'Reservations', icon: CalendarCheck, managerOrOwnerOnly: true },
  { key: 'analytics', color: '#6366F1', labelEn: 'Deep Analytics', icon: BarChart3, managerOrOwnerOnly: true },
  { key: 'announcements', color: '#0EA5E9', labelEn: 'Inbox', icon: Inbox },
  { key: 'settings', color: '#94A3B8', labelEn: 'Settings & Staff', icon: Settings },
];

// Sections a restaurant's visibility can be staged-rolled-out for (matches
// the backend's seeded FeatureFlag.key rows exactly). dashboard/profile/settings
// are deliberately excluded — always visible, so admin can never accidentally
// lock a restaurant out of managing their own account.
export const FLAGGABLE_KEYS: ScreenKey[] = [
  'menu',
  'promotions',
  'advertising',
  'gallery',
  'chefManagement',
  'chefTable',
  'reviews',
  'tableGame',
  'reservations',
  'analytics',
  'announcements',
];
const flaggableKeySet = new Set<ScreenKey>(FLAGGABLE_KEYS);

/** Shared across Sidebar/NavRail/BottomTabBar so the role + rollout filters live in one place. */
export function getVisibleNavItems(role?: StaffRole, enabledKeys?: string[]): NavItem[] {
  return navItems.filter((item) => {
    if (item.managerOrOwnerOnly && role === 'MENU_EDITOR') return false;
    if (enabledKeys && flaggableKeySet.has(item.key) && !enabledKeys.includes(item.key)) return false;
    return true;
  });
}
