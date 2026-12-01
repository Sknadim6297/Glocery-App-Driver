import { createNormalizedApiError } from '@/api/errors';
import type { NormalizedApiError } from '@/api/types';

/**
 * Lightweight connectivity helpers.
 * Avoids adding NetInfo dependency in Phase 2 — uses optional navigator.onLine when present.
 */

export function isBrowserOffline(): boolean {
  if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') {
    return navigator.onLine === false;
  }
  return false;
}

export function offlineErrorIfDisconnected(): NormalizedApiError | null {
  if (!isBrowserOffline()) {
    return null;
  }
  return createNormalizedApiError('offline');
}

/**
 * Maps transport failures to offline when the runtime reports disconnection.
 */
export function enrichErrorWithConnectivity(error: NormalizedApiError): NormalizedApiError {
  if ((error.code === 'network' || error.code === 'timeout') && isBrowserOffline()) {
    return createNormalizedApiError('offline', {
      status: error.status,
      body: error.body,
    });
  }
  return error;
}
