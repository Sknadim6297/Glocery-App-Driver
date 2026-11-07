import type { Href } from 'expo-router';

export type DriverMenuIcon =
  | 'home'
  | 'orders'
  | 'delivery'
  | 'shifts'
  | 'history'
  | 'referral'
  | 'bonus'
  | 'wallet'
  | 'profile'
  | 'loginHistory'
  | 'finance'
  | 'performance'
  | 'cod'
  | 'transactions'
  | 'invoice'
  | 'refresh'
  | 'sync'
  | 'support'
  | 'settings'
  | 'duty'
  | 'logout';

export type DriverMenuSectionId = 'menu' | 'action';

export type DriverMenuItem = {
  id: string;
  label: string;
  href: Href | null;
  icon: DriverMenuIcon;
  section: DriverMenuSectionId;
  /** Marks logout — no route navigation. */
  isLogout?: boolean;
  /** Store duty check-in / check-out action. */
  isDutyAction?: boolean;
  /** Local force-refresh action (no navigation). */
  isRefreshAction?: boolean;
  /** Paths that should also highlight this item. */
  matchPaths?: string[];
};

export type DriverMenuSection = {
  id: DriverMenuSectionId;
  title: string | null;
  items: DriverMenuItem[];
};

/**
 * Flipkart-style flat partner menu.
 * Essential MayapurBazaar destinations preserved; no duplicate routes.
 */
export const DRIVER_MENU_ITEMS: readonly DriverMenuItem[] = [
  {
    id: 'home',
    label: 'Home',
    href: '/dashboard',
    icon: 'home',
    section: 'menu',
    matchPaths: ['/dashboard'],
  },
  {
    id: 'new-orders',
    label: 'New Orders',
    href: '/orders/new',
    icon: 'orders',
    section: 'menu',
    matchPaths: ['/orders/new', '/orders/request'],
  },
  {
    id: 'running-orders',
    label: 'Running Orders',
    href: '/orders/running',
    icon: 'delivery',
    section: 'menu',
    matchPaths: ['/orders/running'],
  },
  {
    id: 'active-delivery',
    label: 'Active Delivery',
    href: '/delivery/active',
    icon: 'delivery',
    section: 'menu',
    matchPaths: [
      '/delivery/active',
      '/delivery/pickup-scan',
      '/delivery/piece-review',
      '/delivery/payment',
      '/delivery/scan-pay',
      '/delivery/payment-receipt',
      '/delivery/proof-of-delivery',
      '/delivery/final-review',
    ],
  },
  {
    id: 'shifts',
    label: 'Shifts',
    href: '/attendance',
    icon: 'shifts',
    section: 'menu',
    matchPaths: ['/attendance'],
  },
  {
    id: 'order-history',
    label: 'Order History',
    href: '/orders/history',
    icon: 'history',
    section: 'menu',
    matchPaths: ['/orders/history'],
  },
  {
    id: 'referral',
    label: 'Referral',
    href: '/partner/referral',
    icon: 'referral',
    section: 'menu',
    matchPaths: ['/partner/referral'],
  },
  {
    id: 'joining-bonus',
    label: 'Joining Bonus',
    href: '/partner/joining-bonus',
    icon: 'bonus',
    section: 'menu',
    matchPaths: ['/partner/joining-bonus'],
  },
  {
    id: 'asset-wallet',
    label: 'Asset Wallet',
    href: '/partner/asset-wallet',
    icon: 'wallet',
    section: 'menu',
    matchPaths: ['/partner/asset-wallet'],
  },
  {
    id: 'profile',
    label: 'Profile',
    href: '/profile',
    icon: 'profile',
    section: 'menu',
    matchPaths: ['/profile'],
  },
  {
    id: 'login-history',
    label: 'Login History',
    href: '/partner/login-history',
    icon: 'loginHistory',
    section: 'menu',
    matchPaths: ['/partner/login-history'],
  },
  {
    id: 'finance',
    label: 'Finance',
    href: '/earnings',
    icon: 'finance',
    section: 'menu',
    matchPaths: ['/earnings'],
  },
  {
    id: 'performance',
    label: 'Performance',
    href: '/partner/performance',
    icon: 'performance',
    section: 'menu',
    matchPaths: ['/partner/performance'],
  },
  {
    id: 'cod-settlement',
    label: 'COD Settlement',
    href: '/partner/cod-settlement',
    icon: 'cod',
    section: 'menu',
    matchPaths: ['/partner/cod-settlement'],
  },
  {
    id: 'transactions',
    label: 'Transaction History',
    href: '/partner/transactions',
    icon: 'transactions',
    section: 'menu',
    matchPaths: ['/partner/transactions'],
  },
  {
    id: 'invoice',
    label: 'Invoice',
    href: '/partner/invoice',
    icon: 'invoice',
    section: 'menu',
    matchPaths: ['/partner/invoice'],
  },
  {
    id: 'force-refresh',
    label: 'Force Refresh',
    href: '/partner/force-refresh',
    icon: 'refresh',
    section: 'menu',
    isRefreshAction: true,
    matchPaths: ['/partner/force-refresh'],
  },
  {
    id: 'sync-status',
    label: 'Sync Status',
    href: '/partner/sync-status',
    icon: 'sync',
    section: 'menu',
    matchPaths: ['/partner/sync-status'],
  },
  {
    id: 'support',
    label: 'Help & Support',
    href: '/support',
    icon: 'support',
    section: 'menu',
    matchPaths: ['/support'],
  },
  {
    id: 'settings',
    label: 'Settings',
    href: '/settings',
    icon: 'settings',
    section: 'menu',
    matchPaths: ['/settings'],
  },
  {
    id: 'duty-action',
    label: 'Check Out',
    href: '/duty/check-in',
    icon: 'duty',
    section: 'action',
    isDutyAction: true,
    matchPaths: ['/duty/check-in'],
  },
  {
    id: 'logout',
    label: 'Logout',
    href: null,
    icon: 'logout',
    section: 'action',
    isLogout: true,
  },
] as const;

export const DRIVER_MENU_SECTIONS: readonly DriverMenuSection[] = [
  {
    id: 'menu',
    title: 'Menu',
    items: DRIVER_MENU_ITEMS.filter((item) => item.section === 'menu'),
  },
  {
    id: 'action',
    title: 'Account',
    items: DRIVER_MENU_ITEMS.filter((item) => item.section === 'action'),
  },
] as const;

/** Authenticated driver routes that require a demo session. */
export const PROTECTED_DRIVER_PATHS = [
  '/dashboard',
  '/duty/check-in',
  '/approval/status',
  '/orders/new',
  '/orders/request',
  '/orders/running',
  '/delivery/active',
  '/delivery/pickup-scan',
  '/delivery/piece-review',
  '/delivery/payment',
  '/delivery/scan-pay',
  '/delivery/payment-receipt',
  '/delivery/proof-of-delivery',
  '/delivery/final-review',
  '/orders/history',
  '/earnings',
  '/profile',
  '/vehicle',
  '/documents',
  '/attendance',
  '/payouts',
  '/support',
  '/settings',
  '/faq',
  '/partner/referral',
  '/partner/joining-bonus',
  '/partner/asset-wallet',
  '/partner/training',
  '/partner/login-history',
  '/partner/performance',
  '/partner/cod-settlement',
  '/partner/transactions',
  '/partner/invoice',
  '/partner/force-refresh',
  '/partner/sync-status',
] as const;

export const PUBLIC_AUTH_PATHS = [
  '/welcome',
  '/login',
  '/otp',
  '/basic-details',
  '/address-details',
  '/onboarding/documents',
  '/profile-upload',
] as const;

export const DRIVER_MENU_COUNT = DRIVER_MENU_ITEMS.length;

export const APP_VERSION_LABEL = 'v1.0.0';

export function normalizePathname(pathname: string | null | undefined): string {
  if (!pathname) return '';
  const trimmed = pathname.split('?')[0]?.replace(/\/+$/, '') || '';
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

export function isProtectedDriverPath(pathname: string | null | undefined): boolean {
  const path = normalizePathname(pathname);
  return (PROTECTED_DRIVER_PATHS as readonly string[]).includes(path);
}

export function getActiveMenuItemId(pathname: string | null | undefined): string | null {
  const path = normalizePathname(pathname);
  const match = DRIVER_MENU_ITEMS.find(
    (item) => !item.isLogout && item.matchPaths?.some((candidate) => candidate === path),
  );
  return match?.id ?? null;
}

/** ~75–82% of screen width, capped at 320px. */
export function getDrawerWidth(screenWidth: number): number {
  return Math.min(320, Math.round(screenWidth * 0.78));
}

export function getNavigableMenuItems(): DriverMenuItem[] {
  return DRIVER_MENU_ITEMS.filter((item) => item.href != null && !item.isLogout);
}

export function getMenuItemById(id: string): DriverMenuItem | undefined {
  return DRIVER_MENU_ITEMS.find((item) => item.id === id);
}
