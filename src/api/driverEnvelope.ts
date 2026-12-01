/**
 * Driver API response envelope — confirmed via live validation responses (2026-12-01).
 * Shape: { Status: "Success" | "Failed", Message: string, ErrorCode?: string, ... }
 */

export type DriverApiStatus = 'Success' | 'Failed' | string;

export type DriverEnvelope = {
  Status?: DriverApiStatus;
  status?: DriverApiStatus;
  Message?: string;
  message?: string;
  ErrorCode?: string;
  errorCode?: string;
  [key: string]: unknown;
};

export function asDriverEnvelope(body: unknown): DriverEnvelope | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return null;
  }
  return body as DriverEnvelope;
}

export function readDriverStatus(body: unknown): string | null {
  const env = asDriverEnvelope(body);
  if (!env) return null;
  const value = env.Status ?? env.status;
  return typeof value === 'string' ? value : null;
}

export function readDriverMessage(body: unknown): string | null {
  const env = asDriverEnvelope(body);
  if (!env) return null;
  const value = env.Message ?? env.message;
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

export function readDriverErrorCode(body: unknown): string | null {
  const env = asDriverEnvelope(body);
  if (!env) return null;
  const value = env.ErrorCode ?? env.errorCode;
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

export function isDriverSuccessStatus(body: unknown): boolean {
  return readDriverStatus(body) === 'Success';
}

/**
 * Live verify-otp Success (2026-12-01) returns tokens without `Status: "Success"`:
 * `{ Message: "Verified", accessToken, refreshToken, expiresInSeconds, driver }`.
 * Treat HTTP success + usable accessToken as verified; reject explicit Failed status.
 */
export function isDriverVerifyOtpSuccess(body: unknown, httpOk: boolean): boolean {
  if (!httpOk) return false;
  const status = readDriverStatus(body);
  if (status != null && status !== 'Success') {
    return false;
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return false;
  }
  const record = body as Record<string, unknown>;
  const access =
    (typeof record.accessToken === 'string' && record.accessToken) ||
    (typeof record.AccessToken === 'string' && record.AccessToken) ||
    (typeof record.access_token === 'string' && record.access_token) ||
    null;
  return typeof access === 'string' && access.trim().length >= 16;
}
