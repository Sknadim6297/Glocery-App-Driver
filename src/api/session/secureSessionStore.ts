/**
 * Secure session token storage shell using Expo SecureStore.
 *
 * Stores opaque token strings only. Does not interpret auth response shapes.
 * Auth flows must not write tokens until verify-otp / refresh contracts are confirmed.
 */

import { createNormalizedApiError } from '@/api/errors';
import type { NormalizedApiError } from '@/api/types';

export type SecureSessionTokens = {
  accessToken: string | null;
  refreshToken: string | null;
  /** Epoch ms when access token should be treated as expired; null if unknown. */
  accessExpiresAtMs: number | null;
};

export type SecureKvAdapter = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  deleteItem(key: string): Promise<void>;
};

export type SecureSessionResult<T> = {
  ok: boolean;
  value: T | null;
  error?: NormalizedApiError;
};

const ACCESS_TOKEN_KEY = 'mayapur.driver.session.accessToken';
const REFRESH_TOKEN_KEY = 'mayapur.driver.session.refreshToken';
const ACCESS_EXPIRES_AT_KEY = 'mayapur.driver.session.accessExpiresAtMs';
const LEGACY_BROWSER_SESSION_KEYS = [
  ACCESS_TOKEN_KEY,
  REFRESH_TOKEN_KEY,
  ACCESS_EXPIRES_AT_KEY,
] as const;

let adapterOverride: SecureKvAdapter | null = null;
let platformOverrideForTests: 'web' | 'native' | null = null;
const webMemoryAdapter = createMemorySecureKvAdapter();

function isWebRuntime(): boolean {
  return (platformOverrideForTests ?? (typeof document !== 'undefined' ? 'web' : 'native')) === 'web';
}

/** Remove only keys written by the old browser token adapter. */
function removeLegacyBrowserSession(): void {
  try {
    if (typeof localStorage === 'undefined') return;
    for (const key of LEGACY_BROWSER_SESSION_KEYS) {
      localStorage.removeItem(key);
    }
  } catch {
    // Browser storage may be disabled; legacy values are never read by the new adapter.
  }
}

async function getDefaultAdapter(): Promise<SecureKvAdapter> {
  if (isWebRuntime()) {
    removeLegacyBrowserSession();
    return webMemoryAdapter;
  }

  try {
    const SecureStore = await import('expo-secure-store');
    if (typeof SecureStore.getItemAsync !== 'function') {
      throw new Error('Expo SecureStore is unavailable on this platform.');
    }
    return {
      getItem: (key) => SecureStore.getItemAsync(key),
      setItem: (key, value) => SecureStore.setItemAsync(key, value),
      deleteItem: (key) => SecureStore.deleteItemAsync(key),
    };
  } catch {
    // Never downgrade native authentication credentials to browser-like storage.
    throw new Error('SecureStore is unavailable on this platform.');
  }
}

async function getAdapter(): Promise<SecureKvAdapter> {
  if (adapterOverride) {
    return adapterOverride;
  }
  return getDefaultAdapter();
}

function toStorageError(error: unknown): NormalizedApiError {
  return createNormalizedApiError('storage', {
    retryable: false,
    message:
      error instanceof Error && error.message
        ? 'Unable to access secure storage on this device.'
        : undefined,
  });
}

/** Inject an in-memory adapter for unit tests. */
export function setSecureSessionStoreAdapter(adapter: SecureKvAdapter | null): void {
  adapterOverride = adapter;
}

/** Test-only platform override for exercising browser storage behavior in Node. */
export function setSecureSessionPlatformForTests(platform: 'web' | 'native' | null): void {
  platformOverrideForTests = platform;
}

export function createMemorySecureKvAdapter(
  seed: Record<string, string> = {},
): SecureKvAdapter {
  const map = new Map<string, string>(Object.entries(seed));
  return {
    async getItem(key) {
      return map.has(key) ? map.get(key)! : null;
    },
    async setItem(key, value) {
      map.set(key, value);
    },
    async deleteItem(key) {
      map.delete(key);
    },
  };
}

export async function readSecureSessionTokens(): Promise<SecureSessionTokens> {
  const result = await readSecureSessionTokensSafe();
  return (
    result.value ?? {
      accessToken: null,
      refreshToken: null,
      accessExpiresAtMs: null,
    }
  );
}

export async function readSecureSessionTokensSafe(): Promise<
  SecureSessionResult<SecureSessionTokens>
> {
  try {
    const store = await getAdapter();
    const [accessToken, refreshToken, expiresRaw] = await Promise.all([
      store.getItem(ACCESS_TOKEN_KEY),
      store.getItem(REFRESH_TOKEN_KEY),
      store.getItem(ACCESS_EXPIRES_AT_KEY),
    ]);
    const parsed = expiresRaw ? Number(expiresRaw) : NaN;
    return {
      ok: true,
      value: {
        accessToken,
        refreshToken,
        accessExpiresAtMs: Number.isFinite(parsed) ? parsed : null,
      },
    };
  } catch (error) {
    return { ok: false, value: null, error: toStorageError(error) };
  }
}

export async function writeSecureSessionTokens(tokens: {
  accessToken?: string | null;
  refreshToken?: string | null;
  accessExpiresAtMs?: number | null;
}): Promise<void> {
  const result = await writeSecureSessionTokensSafe(tokens);
  if (!result.ok && result.error) {
    throw new Error(result.error.message);
  }
}

export async function writeSecureSessionTokensSafe(tokens: {
  accessToken?: string | null;
  refreshToken?: string | null;
  accessExpiresAtMs?: number | null;
}): Promise<SecureSessionResult<true>> {
  try {
    const store = await getAdapter();
    const ops: Promise<void>[] = [];
    if (tokens.accessToken !== undefined) {
      ops.push(
        tokens.accessToken
          ? store.setItem(ACCESS_TOKEN_KEY, tokens.accessToken)
          : store.deleteItem(ACCESS_TOKEN_KEY),
      );
    }
    if (tokens.refreshToken !== undefined) {
      ops.push(
        tokens.refreshToken
          ? store.setItem(REFRESH_TOKEN_KEY, tokens.refreshToken)
          : store.deleteItem(REFRESH_TOKEN_KEY),
      );
    }
    if (tokens.accessExpiresAtMs !== undefined) {
      ops.push(
        tokens.accessExpiresAtMs != null
          ? store.setItem(ACCESS_EXPIRES_AT_KEY, String(tokens.accessExpiresAtMs))
          : store.deleteItem(ACCESS_EXPIRES_AT_KEY),
      );
    }
    await Promise.all(ops);
    return { ok: true, value: true };
  } catch (error) {
    return { ok: false, value: null, error: toStorageError(error) };
  }
}

export async function clearSecureSessionTokens(): Promise<void> {
  const result = await clearSecureSessionTokensSafe();
  if (!result.ok && result.error) {
    throw new Error(result.error.message);
  }
}

export async function clearSecureSessionTokensSafe(): Promise<SecureSessionResult<true>> {
  try {
    const store = await getAdapter();
    await Promise.all([
      store.deleteItem(ACCESS_TOKEN_KEY),
      store.deleteItem(REFRESH_TOKEN_KEY),
      store.deleteItem(ACCESS_EXPIRES_AT_KEY),
    ]);
    return { ok: true, value: true };
  } catch (error) {
    return { ok: false, value: null, error: toStorageError(error) };
  }
}

export async function hasSecureAccessToken(): Promise<boolean> {
  const { accessToken } = await readSecureSessionTokens();
  return typeof accessToken === 'string' && accessToken.length > 0;
}
