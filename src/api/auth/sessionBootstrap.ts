import {
  extractSessionTokens,
  refreshDriverSession,
} from '@/api/auth/driverAuthClient';
import { setAuthHeaderProvider, clearAuthHeaderProvider } from '@/api/session/authHeaderProvider';
import { notifySessionInvalid } from '@/api/session/sessionInvalidation';
import {
  clearSecureSessionTokensSafe,
  readSecureSessionTokensSafe,
  writeSecureSessionTokensSafe,
} from '@/api/session/secureSessionStore';
import { driverTokenRefreshGate } from '@/api/session/tokenRefreshGate';

/** Refresh a bit before absolute expiry to avoid edge 401s. */
const EXPIRY_SKEW_MS = 60_000;

/**
 * Confirmed auth header scheme from live 401 responses when Bearer is present:
 * Authorization: Bearer <accessToken>
 */
export function buildBearerAuthorizationHeader(accessToken: string): Record<string, string> {
  return { Authorization: `Bearer ${accessToken}` };
}

function expiresAtFromSeconds(expiresInSeconds: number | null | undefined): number | null {
  if (expiresInSeconds == null || !Number.isFinite(expiresInSeconds) || expiresInSeconds <= 0) {
    return null;
  }
  return Date.now() + expiresInSeconds * 1000;
}

/** Always resolve the latest access token from SecureStore (no stale closures). */
export async function configureDriverAuthHeaderProvider(): Promise<boolean> {
  const stored = await readSecureSessionTokensSafe();
  if (!stored.ok || !stored.value?.accessToken) {
    clearAuthHeaderProvider();
    return false;
  }
  setAuthHeaderProvider(async () => {
    const latest = await readSecureSessionTokensSafe();
    const token = latest.value?.accessToken;
    if (!token) return {};
    return buildBearerAuthorizationHeader(token);
  });
  return true;
}

export async function persistDriverSessionFromVerifyBody(
  body: unknown,
): Promise<
  | {
      ok: true;
      accessTokenField: string;
      refreshTokenField: string | null;
      expiresInSeconds: number | null;
    }
  | { ok: false; message: string }
> {
  const tokens = extractSessionTokens(body);
  if (!tokens.accessToken || !tokens.accessTokenField) {
    return {
      ok: false,
      message: 'Login succeeded but no access token was returned by the server.',
    };
  }
  if (tokens.accessToken.length < 16) {
    return { ok: false, message: 'Server returned an invalid access token.' };
  }
  const write = await writeSecureSessionTokensSafe({
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    accessExpiresAtMs: expiresAtFromSeconds(tokens.expiresInSeconds),
  });
  if (!write.ok) {
    return { ok: false, message: write.error?.message ?? 'Unable to store session securely.' };
  }
  await configureDriverAuthHeaderProvider();
  return {
    ok: true,
    accessTokenField: tokens.accessTokenField,
    refreshTokenField: tokens.refreshTokenField,
    expiresInSeconds: tokens.expiresInSeconds,
  };
}

export async function clearDriverAuthSession(): Promise<void> {
  driverTokenRefreshGate.setEnabled(false);
  driverTokenRefreshGate.setRefreshFn(null);
  clearAuthHeaderProvider();
  await clearSecureSessionTokensSafe();
}

/** Clear local credentials and notify the app after refresh can no longer recover the session. */
export async function invalidateDriverSession(): Promise<void> {
  await clearDriverAuthSession();
  await notifySessionInvalid();
}

/**
 * Prepare refresh gate using confirmed { refreshToken } contract.
 * Coalesces concurrent callers via TokenRefreshGate.runExclusive.
 */
export async function armDriverTokenRefreshGate(enabled: boolean): Promise<void> {
  driverTokenRefreshGate.setRefreshFn(async () => {
    const stored = await readSecureSessionTokensSafe();
    const refreshToken = stored.value?.refreshToken;
    if (!refreshToken) {
      return false;
    }
    const result = await refreshDriverSession(refreshToken);
    if (!result.ok) {
      return false;
    }
    const tokens = extractSessionTokens(result.body);
    if (!tokens.accessToken) {
      return false;
    }
    const write = await writeSecureSessionTokensSafe({
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken ?? refreshToken,
      accessExpiresAtMs: expiresAtFromSeconds(tokens.expiresInSeconds),
    });
    if (!write.ok) {
      return false;
    }
    await configureDriverAuthHeaderProvider();
    return true;
  });
  driverTokenRefreshGate.setEnabled(enabled);
}

export function accessTokenNeedsRefresh(accessExpiresAtMs: number | null | undefined): boolean {
  if (accessExpiresAtMs == null) return false;
  return Date.now() >= accessExpiresAtMs - EXPIRY_SKEW_MS;
}

/**
 * Proactively refresh when near expiry. Returns false if refresh was required and failed.
 */
export async function ensureFreshAccessToken(): Promise<boolean> {
  if (!driverTokenRefreshGate.isEnabled()) {
    return true;
  }
  const stored = await readSecureSessionTokensSafe();
  if (!stored.value?.refreshToken) {
    return Boolean(stored.value?.accessToken);
  }
  if (!stored.value.accessToken || accessTokenNeedsRefresh(stored.value.accessExpiresAtMs)) {
    return driverTokenRefreshGate.runExclusive();
  }
  return true;
}

/**
 * Handle authenticated 401/TOKEN_INVALID: single coalesced refresh.
 * Clears session + notifies UI when refresh fails.
 */
export async function recoverFromUnauthorized(): Promise<'refreshed' | 'failed'> {
  const ok = await driverTokenRefreshGate.runExclusive();
  if (ok) {
    return 'refreshed';
  }
  await invalidateDriverSession();
  return 'failed';
}
