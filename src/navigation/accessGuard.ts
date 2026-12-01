import { isDriverOnboardingBypassEnabled } from '@/api/mode';
import type { ApprovalStatus, DutyStatus } from '@/constants/dutyDemo';
import { normalizePathname } from '@/navigation/driverMenu';

/** Routing for approved drivers based on duty status. */
function resolveApprovedDutyRedirect(ctx: {
  dutyStatus: DutyStatus;
  pathname: string;
}): string | null {
  const path = ctx.pathname;
  if (ctx.dutyStatus === 'checked_out') {
    if (isOperationalPath(path)) return '/duty/check-in';
    if (path === '/duty/check-in' || isCheckedOutAllowedPath(path)) return null;
    if (path === '/approval/status') return '/duty/check-in';
    if (path === '/welcome' || path === '/login' || path === '/otp') return '/duty/check-in';
    if (isOnboardingPath(path)) return '/duty/check-in';
    return null;
  }
  if (path === '/duty/check-in') return '/dashboard';
  if (path === '/approval/status') return '/dashboard';
  if (path === '/welcome' || path === '/login' || path === '/otp') return '/dashboard';
  if (isOnboardingPath(path)) return '/dashboard';
  return null;
}

export const OPERATIONAL_PATHS = [
  '/dashboard',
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
  '/delivery/back-to-store',
  '/earnings',
  '/attendance',
  '/payouts',
] as const;

/** Allowed while approved + checked out (no operational dashboard). */
export const CHECKED_OUT_ALLOWED_PATHS = [
  '/duty/check-in',
  '/profile',
  '/vehicle',
  '/documents',
  '/support',
  '/settings',
  '/faq',
  '/orders/history',
  '/partner/referral',
  '/partner/joining-bonus',
  '/partner/asset-wallet',
  '/partner/training',
  '/partner/login-history',
  '/partner/performance',
  '/partner/cod-settlement',
  '/partner/transactions',
  '/partner/invoice',
] as const;

export const ONBOARDING_PATHS = [
  '/basic-details',
  '/address-details',
  '/onboarding/documents',
  '/profile-upload',
] as const;

export const PUBLIC_AUTH_PATHS = [
  '/welcome',
  '/login',
  '/otp',
  ...ONBOARDING_PATHS,
] as const;

export type AccessContext = {
  signedIn: boolean;
  approvalStatus: ApprovalStatus;
  dutyStatus: DutyStatus;
  pathname: string | null | undefined;
  /** Test override; defaults to `isDriverOnboardingBypassEnabled()`. */
  onboardingBypass?: boolean;
};

export function isOperationalPath(pathname: string | null | undefined): boolean {
  const path = normalizePathname(pathname);
  return (OPERATIONAL_PATHS as readonly string[]).includes(path);
}

export function isOnboardingPath(pathname: string | null | undefined): boolean {
  const path = normalizePathname(pathname);
  return (ONBOARDING_PATHS as readonly string[]).includes(path);
}

export function isCheckedOutAllowedPath(pathname: string | null | undefined): boolean {
  const path = normalizePathname(pathname);
  if (path === '/settings' || path.startsWith('/settings/')) return true;
  return (CHECKED_OUT_ALLOWED_PATHS as readonly string[]).includes(path);
}

/**
 * Central navigation gate.
 * Returns a redirect href, or null when the current path is allowed.
 * Avoids loops by never redirecting a path to itself.
 */
export function resolveAccessRedirect(ctx: AccessContext): string | null {
  const path = normalizePathname(ctx.pathname);
  if (!path || path === '/') {
    // index.tsx handles entry; no redirect from gate for root
    return null;
  }

  if (!ctx.signedIn) {
    if (
      isOperationalPath(path) ||
      path === '/duty/check-in' ||
      path === '/approval/status' ||
      isCheckedOutAllowedPath(path)
    ) {
      return '/welcome';
    }
    return null;
  }

  const bypass = ctx.onboardingBypass ?? isDriverOnboardingBypassEnabled();
  if (bypass) {
    return resolveApprovedDutyRedirect({ dutyStatus: ctx.dutyStatus, pathname: path });
  }

  // Authenticated
  if (ctx.approvalStatus === 'unregistered') {
    if (isOnboardingPath(path) || path === '/otp' || path === '/login') return null;
    if (path === '/welcome') return null;
    if (isOperationalPath(path) || path === '/duty/check-in' || path === '/approval/status') {
      return '/basic-details';
    }
    return null;
  }

  if (
    ctx.approvalStatus === 'pending_approval' ||
    ctx.approvalStatus === 'rejected' ||
    ctx.approvalStatus === 'suspended'
  ) {
    if (
      path === '/approval/status' ||
      path === '/support' ||
      path === '/faq' ||
      path === '/settings' ||
      path.startsWith('/settings/')
    ) {
      return null;
    }
    if (path === '/welcome' || path === '/login' || path === '/otp') return '/approval/status';
    if (isOnboardingPath(path)) return '/approval/status';
    if (isOperationalPath(path) || path === '/duty/check-in' || isCheckedOutAllowedPath(path)) {
      return '/approval/status';
    }
    return '/approval/status';
  }

  // approved
  return resolveApprovedDutyRedirect({ dutyStatus: ctx.dutyStatus, pathname: path });
}

/** Entry destination after successful OTP / cold start when signed in. */
export function resolvePostAuthDestination(ctx: {
  approvalStatus: ApprovalStatus;
  dutyStatus: DutyStatus;
  /** When known from verify-otp /me — never invent. */
  registrationComplete?: boolean | null;
  documentsComplete?: boolean | null;
  /** Test override; defaults to `isDriverOnboardingBypassEnabled()`. */
  onboardingBypass?: boolean;
}): string {
  const bypass = ctx.onboardingBypass ?? isDriverOnboardingBypassEnabled();
  if (bypass) {
    return ctx.dutyStatus === 'checked_in' ? '/dashboard' : '/duty/check-in';
  }

  if (
    ctx.approvalStatus === 'pending_approval' ||
    ctx.approvalStatus === 'rejected' ||
    ctx.approvalStatus === 'suspended'
  ) {
    return '/approval/status';
  }

  if (ctx.approvalStatus === 'unregistered') {
    // Resume docs when registration profile exists but documents are incomplete.
    if (ctx.registrationComplete === true && ctx.documentsComplete === false) {
      return '/onboarding/documents';
    }
    return '/basic-details';
  }

  // approved
  if (ctx.dutyStatus === 'checked_in') return '/dashboard';
  return '/duty/check-in';
}
