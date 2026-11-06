/**
 * Local session helpers for the Driver app until live APIs are connected.
 * Session state lives in memory only.
 */

export const UI_PREVIEW_MODE = true;

/**
 * When true (default in preview), registration vehicle/document screens
 * do not block Continue/Save or show field validation errors.
 */
export const SKIP_REGISTRATION_VALIDATION = UI_PREVIEW_MODE;

/** OTP accepted by the local session helper until SMS verification is wired. */
export const DEMO_OTP_CODE = '12345';
