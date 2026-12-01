/**
 * Builds a sanitized structural inventory of API JSON for contract discovery.
 * Secret-looking values are never retained — only key names and value kinds.
 */

const SECRET_KEY = /otp|token|password|authorization|secret|cookie|session|jwt|bearer|refresh|access|credential/i;
const PHONE_KEY = /mobile|phone|msisdn/i;

export type ShapeNode =
  | { kind: 'null' }
  | { kind: 'string'; redacted?: boolean }
  | { kind: 'number' }
  | { kind: 'boolean' }
  | { kind: 'array'; length: number; item?: ShapeNode }
  | { kind: 'object'; keys: Record<string, ShapeNode> }
  | { kind: 'unknown' };

export function inventoryResponseShape(value: unknown, depth = 0): ShapeNode {
  if (depth > 6) return { kind: 'unknown' };
  if (value === null) return { kind: 'null' };
  if (typeof value === 'string') return { kind: 'string' };
  if (typeof value === 'number') return { kind: 'number' };
  if (typeof value === 'boolean') return { kind: 'boolean' };
  if (Array.isArray(value)) {
    return {
      kind: 'array',
      length: value.length,
      item: value.length > 0 ? inventoryResponseShape(value[0], depth + 1) : undefined,
    };
  }
  if (typeof value === 'object') {
    const keys: Record<string, ShapeNode> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      if (SECRET_KEY.test(key)) {
        keys[key] = { kind: 'string', redacted: true };
      } else if (PHONE_KEY.test(key) && typeof item === 'string') {
        keys[key] = { kind: 'string', redacted: true };
      } else {
        keys[key] = inventoryResponseShape(item, depth + 1);
      }
    }
    return { kind: 'object', keys };
  }
  return { kind: 'unknown' };
}

/** Prefer known token fields; also accept first string field matching /access.*token/i etc. */
export function discoverSessionTokens(body: unknown): {
  accessToken: string | null;
  refreshToken: string | null;
  expiresInSeconds: number | null;
  accessTokenField: string | null;
  refreshTokenField: string | null;
} {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return {
      accessToken: null,
      refreshToken: null,
      expiresInSeconds: null,
      accessTokenField: null,
      refreshTokenField: null,
    };
  }
  const record = body as Record<string, unknown>;

  const pickString = (names: string[]): { value: string | null; field: string | null } => {
    for (const name of names) {
      const value = record[name];
      if (typeof value === 'string' && value.trim().length > 0) {
        return { value, field: name };
      }
    }
    return { value: null, field: null };
  };

  const access = pickString(['accessToken', 'AccessToken', 'access_token', 'token']);
  const refresh = pickString(['refreshToken', 'RefreshToken', 'refresh_token']);

  let expiresInSeconds: number | null = null;
  for (const name of ['expiresInSeconds', 'ExpiresInSeconds', 'expires_in', 'expiresIn']) {
    const value = record[name];
    if (typeof value === 'number' && Number.isFinite(value)) {
      expiresInSeconds = value;
      break;
    }
  }

  return {
    accessToken: access.value,
    refreshToken: refresh.value,
    expiresInSeconds,
    accessTokenField: access.field,
    refreshTokenField: refresh.field,
  };
}
