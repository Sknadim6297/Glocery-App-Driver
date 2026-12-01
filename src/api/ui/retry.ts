import type { NormalizedApiError, NormalizedApiErrorCode } from '@/api/types';

/**
 * Safe retry helpers for UI "Try again" actions and idempotent reads.
 * Financial / order mutations must not use automatic retries.
 */

const SAFE_RETRY_CODES: NormalizedApiErrorCode[] = [
  'network',
  'timeout',
  'offline',
];

export function canRetryNormalizedError(
  error: NormalizedApiError | null | undefined,
  options?: { allowMutationRetry?: boolean },
): boolean {
  if (!error) {
    return false;
  }
  if (!error.retryable) {
    return false;
  }
  if (!SAFE_RETRY_CODES.includes(error.code)) {
    return false;
  }
  if (options?.allowMutationRetry) {
    // Explicit opt-in only after backend idempotency is confirmed.
    return true;
  }
  return true;
}

export function shouldDisableSubmit(submitting: boolean, offline?: boolean): boolean {
  return submitting || offline === true;
}
