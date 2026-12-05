import { UI_PREVIEW_MODE } from '@/constants/preview';

/**
 * Data-source mode for the Driver app.
 *
 * - `demo`: existing local Context/reducers and fixtures (current UI preview).
 * - `api`: live backend only — never fall back to fake business data or fake success.
 *
 * Production/preview APK: set EXPO_PUBLIC_LIVE_DRIVER_API=1 (and auth test if needed).
 * Authorized auth-only testing uses EXPO_PUBLIC_DRIVER_AUTH_TEST=1 separately.
 */
export type DriverDataMode = 'demo' | 'api';

/**
 * Master switch for full live Driver API business calls (orders/finance/etc.).
 * Enabled when EXPO_PUBLIC_LIVE_DRIVER_API=1 (EAS preview/production APK).
 */
export const LIVE_DRIVER_API_ENABLED =
  (process.env.EXPO_PUBLIC_LIVE_DRIVER_API ?? '').trim() === '1';

/**
 * Authorized test configuration for Driver auth endpoints only.
 * Set EXPO_PUBLIC_DRIVER_AUTH_TEST=1 in `.env` for controlled live OTP testing.
 * Does not enable duty/orders/finance live mode.
 */
export const DRIVER_AUTH_TEST_ENABLED =
  (process.env.EXPO_PUBLIC_DRIVER_AUTH_TEST ?? '').trim() === '1';

/**
 * Dev-only: skip registration/approval navigation after real OTP login.
 * Never active in production (`__DEV__` false). Does not fake API Success
 * or rewrite backend ApprovalStatus — local routing / UI duty only.
 */
export const DRIVER_ONBOARDING_BYPASS_REQUESTED =
  (process.env.EXPO_PUBLIC_DRIVER_ONBOARDING_BYPASS ?? '').trim().toLowerCase() === 'true';

export function isDriverOnboardingBypassEnabled(): boolean {
  const isDevRuntime = typeof __DEV__ !== 'undefined' && __DEV__ === true;
  return isDevRuntime && DRIVER_ONBOARDING_BYPASS_REQUESTED;
}

export function getDriverDataMode(): DriverDataMode {
  return LIVE_DRIVER_API_ENABLED ? 'api' : 'demo';
}

export function isDemoDataMode(): boolean {
  return getDriverDataMode() === 'demo';
}

export function isLiveApiDataMode(): boolean {
  return getDriverDataMode() === 'api';
}

/** Preview UI helpers remain available while demo mode is active. */
export function isUiPreviewActive(): boolean {
  return UI_PREVIEW_MODE && isDemoDataMode() && !DRIVER_AUTH_TEST_ENABLED;
}

/**
 * Live auth API calls (send/verify/refresh/logout/me) are allowed when
 * full live mode is on OR authorized auth test config is on.
 */
export function isLiveDriverAuthEnabled(): boolean {
  return LIVE_DRIVER_API_ENABLED || DRIVER_AUTH_TEST_ENABLED;
}

/**
 * Demo OTP / fake login is allowed only when live auth is not enabled.
 */
export function isDemoAuthAllowed(): boolean {
  if (isLiveDriverAuthEnabled()) {
    return false;
  }
  return UI_PREVIEW_MODE === true;
}

/**
 * Invariant for enabling live API / auth test mode.
 */
export function assertAuthModeConfiguration(): void {
  if (LIVE_DRIVER_API_ENABLED && UI_PREVIEW_MODE) {
    throw new Error(
      'Invalid auth configuration: UI_PREVIEW_MODE must be false when LIVE_DRIVER_API_ENABLED is true.',
    );
  }
}

/**
 * Call before issuing a live Driver API request from business code (non-auth domains).
 */
export function assertLiveDriverApiEnabled(operation: string): void {
  if (!LIVE_DRIVER_API_ENABLED) {
    throw new Error(
      `Live Driver API is disabled (${operation}). Enable only after contracts are verified.`,
    );
  }
  assertAuthModeConfiguration();
}

export function assertLiveDriverAuthEnabled(operation: string): void {
  if (!isLiveDriverAuthEnabled()) {
    throw new Error(
      `Live Driver auth is disabled (${operation}). Enable EXPO_PUBLIC_DRIVER_AUTH_TEST=1 for authorized testing.`,
    );
  }
}

/**
 * Guard for live mode: never substitute demo/fixture success paths.
 */
export function assertNoDemoFallbackInLiveMode(operation: string): void {
  if (isLiveApiDataMode() || DRIVER_AUTH_TEST_ENABLED) {
    throw new Error(
      `Demo fallback is forbidden while live Driver auth/API is active (${operation}).`,
    );
  }
}
