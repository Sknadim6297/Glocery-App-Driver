import type { NormalizedApiError, NormalizedApiErrorCode } from '@/api/types';

const DEFAULT_MESSAGES: Record<NormalizedApiErrorCode, string> = {
  network: 'Unable to connect. Please check your network and try again.',
  timeout: 'The request timed out. Please try again.',
  cancelled: 'Request cancelled.',
  offline: 'You appear to be offline. Reconnect and try again.',
  http: 'Something went wrong. Please try again.',
  invalid_url: 'The API address is invalid.',
  auth_not_configured:
    'Authentication is not configured yet. Live authenticated calls are unavailable.',
  live_api_disabled: 'Live Driver API calls are disabled until contracts are verified.',
  parse: 'Unable to read the server response.',
  unknown: 'Something went wrong. Please try again.',
  storage: 'Unable to access secure storage on this device.',
};

export function createNormalizedApiError(
  code: NormalizedApiErrorCode,
  overrides?: Partial<Omit<NormalizedApiError, 'code'>>,
): NormalizedApiError {
  const retryable =
    overrides?.retryable ?? (code === 'network' || code === 'timeout' || code === 'offline');
  return {
    code,
    message: overrides?.message ?? DEFAULT_MESSAGES[code],
    status: overrides?.status ?? 0,
    body: overrides?.body,
    retryable,
  };
}

/**
 * Extract a human-readable message from an unknown response body without
 * inventing envelope field contracts. Checks common keys if present.
 */
export function extractMessageFromUnknownBody(body: unknown): string | null {
  if (typeof body === 'string' && body.trim()) {
    return body.trim().slice(0, 240);
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return null;
  }
  const record = body as Record<string, unknown>;
  for (const key of ['Message', 'message', 'error', 'Error', 'title', 'Title']) {
    const value = record[key];
    if (typeof value === 'string' && value.trim()) {
      return value.trim().slice(0, 240);
    }
  }
  return null;
}

export function normalizeHttpStatusError(status: number, body: unknown): NormalizedApiError {
  const extracted = extractMessageFromUnknownBody(body);

  if (status === 401 || status === 403) {
    return createNormalizedApiError('http', {
      status,
      body,
      message: extracted ?? 'You need to sign in again.',
      retryable: false,
    });
  }
  if (status === 404) {
    return createNormalizedApiError('http', {
      status,
      body,
      message: extracted ?? 'The requested resource was not found.',
      retryable: false,
    });
  }
  if (status === 409) {
    return createNormalizedApiError('http', {
      status,
      body,
      message: extracted ?? 'This action conflicts with the current state.',
      retryable: false,
    });
  }
  if (status === 422) {
    return createNormalizedApiError('http', {
      status,
      body,
      message: extracted ?? 'Unable to process this request.',
      retryable: false,
    });
  }
  if (status === 429) {
    return createNormalizedApiError('http', {
      status,
      body,
      message: extracted ?? 'Too many requests. Please wait and try again.',
      retryable: true,
    });
  }
  if (status === 408 || status >= 500) {
    return createNormalizedApiError('http', {
      status,
      body,
      message: extracted ?? DEFAULT_MESSAGES.http,
      retryable: true,
    });
  }
  return createNormalizedApiError('http', {
    status,
    body,
    message: extracted ?? DEFAULT_MESSAGES.http,
    retryable: false,
  });
}

export function isNormalizedApiError(value: unknown): value is NormalizedApiError {
  return (
    !!value &&
    typeof value === 'object' &&
    typeof (value as NormalizedApiError).code === 'string' &&
    typeof (value as NormalizedApiError).message === 'string' &&
    typeof (value as NormalizedApiError).status === 'number'
  );
}
