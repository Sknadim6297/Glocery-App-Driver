/**
 * Local session helpers for the Driver app until live APIs are connected.
 * Session state lives in memory only.
 *
 * Demo / live isolation:
 * - `UI_PREVIEW_MODE` controls local demo UX helpers.
 * - Live business API calls are gated separately by `LIVE_DRIVER_API_ENABLED`
 *   in `src/api/mode.ts` (false until Phase 3 contracts are verified).
 * - When live API mode is enabled, screens must never fall back to demo
 *   fixtures or fake success responses (`assertNoDemoFallbackInLiveMode`).
 */

/**
 * Local demo UX helpers. Forced off when live Driver API is enabled for APK builds.
 */
export const UI_PREVIEW_MODE =
  (process.env.EXPO_PUBLIC_LIVE_DRIVER_API ?? '').trim() !== '1' &&
  (process.env.EXPO_PUBLIC_UI_PREVIEW ?? '1').trim() !== '0';

/**
 * When true, registration vehicle/document screens do not block Continue/Save.
 * Disabled while authorized live auth testing is on so live payloads stay complete.
 */
export const SKIP_REGISTRATION_VALIDATION =
  UI_PREVIEW_MODE && (process.env.EXPO_PUBLIC_DRIVER_AUTH_TEST ?? '').trim() !== '1';

/** OTP accepted by the local session helper until SMS verification is wired. */
export const DEMO_OTP_CODE = '12345';
