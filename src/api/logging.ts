/**
 * Development-only sanitized API logging.
 * Never logs access tokens, refresh tokens, OTPs, or raw credentials.
 */

const SECRET_KEY =
  /otp|token|password|authorization|secret|cookie|session|jwt|bearer|refresh|access|credential/i;
const PHONE_KEY = /mobile|phone|msisdn/i;
const IMAGE_KEY = /^image\d*$|imageurl|photo|thumbnail|avatar|file|document/i;

function maskDigits(value: string): string {
  return value.replace(/\d{6,}/g, (digits) => `${'*'.repeat(Math.max(digits.length - 2, 4))}${digits.slice(-2)}`);
}

export function sanitizeForDriverApiLog(value: unknown, depth = 0): unknown {
  if (depth > 4) {
    return '[truncated]';
  }
  if (typeof value === 'string') {
    return maskDigits(value).slice(0, 180);
  }
  if (Array.isArray(value)) {
    return value.slice(0, 3).map((item) => sanitizeForDriverApiLog(item, depth + 1));
  }
  if (!value || typeof value !== 'object') {
    return value ?? null;
  }

  const sanitized: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value).slice(0, 12)) {
    if (SECRET_KEY.test(key)) {
      sanitized[key] = '[redacted]';
    } else if (IMAGE_KEY.test(key)) {
      sanitized[key] =
        typeof item === 'string' && item.trim().length > 0
          ? `[binary/text ${item.trim().length} chars]`
          : item == null
            ? null
            : '[binary]';
    } else if (PHONE_KEY.test(key) && typeof item === 'string') {
      sanitized[key] = maskDigits(item);
    } else {
      sanitized[key] = sanitizeForDriverApiLog(item, depth + 1);
    }
  }
  return sanitized;
}

export type DriverApiLogRecord = {
  method: string;
  path: string;
  status: number;
  category: string;
  endpointId?: string;
  message?: string | null;
  requestBody?: unknown;
  body?: unknown;
};

export function logDriverApiCall(record: DriverApiLogRecord): void {
  if (typeof __DEV__ === 'undefined' || !__DEV__) {
    return;
  }
  console.info('[driver-api]', {
    method: record.method,
    path: record.path,
    status: record.status,
    category: record.category,
    endpointId: record.endpointId ?? null,
    message: record.message ? maskDigits(record.message).slice(0, 180) : null,
    requestBody:
      record.requestBody === undefined
        ? undefined
        : sanitizeForDriverApiLog(record.requestBody),
    body: sanitizeForDriverApiLog(record.body),
  });
}
