import { resolveDriverEndpointPath } from '@/api/endpoints';
import { driverHttpRequest } from '@/api/httpClient';
import {
  isDriverSuccessStatus,
  isDriverVerifyOtpSuccess,
  readDriverErrorCode,
  readDriverMessage,
} from '@/api/driverEnvelope';
import { discoverSessionTokens } from '@/api/auth/responseShape';
import type {
  DriverRefreshRequest,
  DriverSendOtpRequest,
  DriverSendOtpSuccess,
  DriverVerifyOtpRequest,
} from '@/api/auth/contracts';
import type { DriverHttpResult } from '@/api/types';

export type DriverAuthCallResult<T = unknown> = {
  ok: boolean;
  status: number;
  body: unknown;
  data: T | null;
  message: string | null;
  errorCode: string | null;
  cancelled?: boolean;
};

function mapResult<T>(
  result: DriverHttpResult,
  options?: { success?: (body: unknown, httpOk: boolean) => boolean },
): DriverAuthCallResult<T> {
  const message = readDriverMessage(result.body);
  const errorCode = readDriverErrorCode(result.body);
  const envelopeOk = options?.success
    ? options.success(result.body, result.ok)
    : isDriverSuccessStatus(result.body);
  const ok = result.ok && envelopeOk;
  return {
    ok,
    status: result.status,
    body: result.body,
    data: ok ? ((result.body as T) ?? null) : null,
    message,
    errorCode,
    cancelled: result.cancelled,
  };
}

/**
 * POST /api/driver/v1/auth/send-otp
 * Confirmed: JSON { mobile: "10 digits" }
 */
export async function sendDriverOtp(
  mobile: string,
  options?: { signal?: AbortSignal },
): Promise<DriverAuthCallResult<DriverSendOtpSuccess>> {
  const digits = mobile.replace(/\D/g, '');
  const body: DriverSendOtpRequest = { mobile: digits };
  const result = await driverHttpRequest({
    method: 'POST',
    path: resolveDriverEndpointPath('auth.sendOtp'),
    body,
    authenticated: false,
    endpointId: 'auth.sendOtp',
    signal: options?.signal,
  });
  return mapResult<DriverSendOtpSuccess>(result);
}

/**
 * POST /api/driver/v1/auth/verify-otp
 * Confirmed request: { mobile, otp } (lowercase).
 * Success token field names validated at runtime before SecureStore write.
 */
export async function verifyDriverOtp(
  mobile: string,
  otp: string,
  options?: { signal?: AbortSignal },
): Promise<DriverAuthCallResult<Record<string, unknown>>> {
  const body: DriverVerifyOtpRequest = {
    mobile: mobile.replace(/\D/g, ''),
    otp: otp.replace(/\D/g, ''),
  };
  const result = await driverHttpRequest({
    method: 'POST',
    path: resolveDriverEndpointPath('auth.verifyOtp'),
    body,
    authenticated: false,
    endpointId: 'auth.verifyOtp',
    signal: options?.signal,
  });
  return mapResult<Record<string, unknown>>(result, {
    success: isDriverVerifyOtpSuccess,
  });
}

/**
 * POST /api/driver/v1/auth/refresh
 * Confirmed request: { refreshToken }
 */
export async function refreshDriverSession(
  refreshToken: string,
  options?: { signal?: AbortSignal },
): Promise<DriverAuthCallResult<Record<string, unknown>>> {
  const body: DriverRefreshRequest = { refreshToken };
  const result = await driverHttpRequest({
    method: 'POST',
    path: resolveDriverEndpointPath('auth.refresh'),
    body,
    authenticated: false,
    endpointId: 'auth.refresh',
    signal: options?.signal,
  });
  // Refresh Success may also omit Status and return tokens only.
  return mapResult<Record<string, unknown>>(result, {
    success: isDriverVerifyOtpSuccess,
  });
}

/**
 * POST /api/driver/v1/auth/logout
 * Confirmed: Authorization Bearer required for authenticated logout.
 */
export async function logoutDriverSession(options?: {
  refreshToken?: string;
  signal?: AbortSignal;
}): Promise<DriverAuthCallResult<unknown>> {
  const result = await driverHttpRequest({
    method: 'POST',
    path: resolveDriverEndpointPath('auth.logout'),
    body: options?.refreshToken ? { refreshToken: options.refreshToken } : {},
    authenticated: true,
    endpointId: 'auth.logout',
    signal: options?.signal,
  });
  return mapResult(result);
}

/**
 * GET /api/driver/v1/me
 * Confirmed: Authorization Bearer required.
 * Accept Status Success, or a body that includes a driver object / driverId
 * (same practical shape family as verify-otp).
 */
function isDriverMeSuccess(body: unknown, httpOk: boolean): boolean {
  if (!httpOk) return false;
  if (isDriverSuccessStatus(body)) return true;
  if (!body || typeof body !== 'object' || Array.isArray(body)) return false;
  const record = body as Record<string, unknown>;
  const status =
    typeof record.Status === 'string'
      ? record.Status
      : typeof record.status === 'string'
        ? record.status
        : null;
  if (status != null && status !== 'Success') return false;
  if (record.driver && typeof record.driver === 'object') return true;
  if (record.Driver && typeof record.Driver === 'object') return true;
  return typeof record.driverId === 'string' && record.driverId.length > 0;
}

export async function fetchDriverMe(options?: {
  signal?: AbortSignal;
}): Promise<DriverAuthCallResult<Record<string, unknown>>> {
  const result = await driverHttpRequest({
    method: 'GET',
    path: resolveDriverEndpointPath('me'),
    authenticated: true,
    endpointId: 'me',
    signal: options?.signal,
  });
  return mapResult<Record<string, unknown>>(result, { success: isDriverMeSuccess });
}

/** Extract opaque token strings from verified success bodies using discovered field names. */
export function extractSessionTokens(body: unknown): {
  accessToken: string | null;
  refreshToken: string | null;
  expiresInSeconds: number | null;
  accessTokenField: string | null;
  refreshTokenField: string | null;
} {
  return discoverSessionTokens(body);
}
