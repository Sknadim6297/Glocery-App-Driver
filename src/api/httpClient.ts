import { API_BASE_URL, DRIVER_API_TIMEOUT_MS, LIVE_API_BASE_URL } from '@/constants/api';
import { readDriverErrorCode } from '@/api/driverEnvelope';
import { createNormalizedApiError, normalizeHttpStatusError } from '@/api/errors';
import { logDriverApiCall } from '@/api/logging';
import { resolveAuthHeaders, isAuthHeaderProviderConfigured } from '@/api/session/authHeaderProvider';
import type { DriverHttpResult, DriverQueryParams, DriverRequestInit } from '@/api/types';

/** Lazy import avoids httpClient ↔ sessionBootstrap ↔ driverAuthClient cycles. */
async function sessionLifecycle() {
  return import('@/api/auth/sessionBootstrap');
}

type FetchLike = typeof fetch;

let fetchImpl: FetchLike = globalThis.fetch.bind(globalThis);

/** Override fetch for unit tests. */
export function setDriverHttpFetch(next: FetchLike | null): void {
  fetchImpl = next ?? globalThis.fetch.bind(globalThis);
}

export function buildDriverApiUrl(path: string, query?: DriverQueryParams): string {
  if (!LIVE_API_BASE_URL.startsWith('https://') && !LIVE_API_BASE_URL.startsWith('http://localhost')) {
    throw createNormalizedApiError('invalid_url', {
      message: 'The API address must use HTTPS.',
    });
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${API_BASE_URL}${normalizedPath}`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === '') {
        continue;
      }
      url.searchParams.set(key, String(value));
    }
  }
  return url.toString();
}

function isAbortError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const name = (error as { name?: string }).name;
  const message = String((error as { message?: string }).message ?? '');
  return name === 'AbortError' || /aborted|abort/i.test(message);
}

async function parseResponseBody(response: Response): Promise<unknown> {
  const contentType = response.headers.get('content-type') ?? '';
  const raw = await response.text();
  if (!raw) {
    return null;
  }
  if (contentType.includes('application/json') || raw.trim().startsWith('{') || raw.trim().startsWith('[')) {
    try {
      return JSON.parse(raw) as unknown;
    } catch {
      return raw;
    }
  }
  return raw;
}

function isUnauthorizedBody(status: number, body: unknown): boolean {
  return status === 401 && readDriverErrorCode(body) === 'TOKEN_INVALID';
}

/**
 * Centralized Driver HTTP client.
 * Authenticated 401 → coalesced refresh; safe single retry for GET only.
 * Mutations are never blindly retried after refresh.
 */
export async function driverHttpRequest(init: DriverRequestInit): Promise<DriverHttpResult> {
  if (init.signal?.aborted) {
    const error = createNormalizedApiError('cancelled', { retryable: false });
    logDriverApiCall({
      method: init.method,
      path: init.path,
      status: 0,
      category: 'cancelled',
      endpointId: init.endpointId,
      message: error.message,
    });
    return { ok: false, status: 0, body: null, error, cancelled: true };
  }

  let url: string;
  try {
    url = buildDriverApiUrl(init.path, init.query);
  } catch (error) {
    const normalized =
      error && typeof error === 'object' && 'code' in error
        ? (error as ReturnType<typeof createNormalizedApiError>)
        : createNormalizedApiError('invalid_url');
    return { ok: false, status: 0, body: null, error: normalized };
  }

  const executeOnce = async (): Promise<DriverHttpResult> => {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...(init.headers ?? {}),
    };

    if (init.authenticated) {
      if (!isAuthHeaderProviderConfigured()) {
        const error = createNormalizedApiError('auth_not_configured');
        logDriverApiCall({
          method: init.method,
          path: init.path,
          status: 0,
          category: 'auth_not_configured',
          endpointId: init.endpointId,
          message: error.message,
        });
        return { ok: false, status: 0, body: null, error };
      }
      const authHeaders = await resolveAuthHeaders();
      if (!authHeaders || !authHeaders.Authorization) {
        const error = createNormalizedApiError('auth_not_configured');
        return { ok: false, status: 0, body: null, error };
      }
      Object.assign(headers, authHeaders);
    }

    // RN / polyfill realms can break `instanceof FormData` — never JSON.stringify multipart.
    const isFormData =
      typeof FormData !== 'undefined' &&
      !!init.body &&
      (init.body instanceof FormData ||
        Object.prototype.toString.call(init.body) === '[object FormData]');
    let requestBody: string | FormData | undefined;
    if (init.body !== undefined) {
      if (isFormData) {
        delete headers['Content-Type'];
        delete headers['content-type'];
        // Let fetch set multipart boundary; keep Authorization only.
        requestBody = init.body as FormData;
      } else {
        if (!headers['Content-Type'] && !headers['content-type']) {
          headers['Content-Type'] = 'application/json';
        }
        requestBody = typeof init.body === 'string' ? init.body : JSON.stringify(init.body);
      }
    }

    const timeoutMs = init.timeoutMs ?? DRIVER_API_TIMEOUT_MS;
    const controller = new AbortController();
    const onAbort = () => controller.abort();
    init.signal?.addEventListener('abort', onAbort);
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetchImpl(url, {
        method: init.method,
        headers,
        body: requestBody,
        signal: controller.signal,
      });
      const body = await parseResponseBody(response);
      const ok = response.status >= 200 && response.status < 300;
      const requestBodyForLog = isFormData
        ? '[multipart]'
        : init.body !== undefined && typeof init.body !== 'string'
          ? init.body
          : init.body;

      if (!ok) {
        const error = normalizeHttpStatusError(response.status, body);
        logDriverApiCall({
          method: init.method,
          path: init.path,
          status: response.status,
          category: 'http',
          endpointId: init.endpointId,
          message: error.message,
          requestBody: requestBodyForLog,
          body,
        });
        return { ok: false, status: response.status, body, error };
      }

      logDriverApiCall({
        method: init.method,
        path: init.path,
        status: response.status,
        category: 'http',
        endpointId: init.endpointId,
        requestBody: requestBodyForLog,
        body,
      });
      return { ok: true, status: response.status, body };
    } catch (error) {
      if (init.signal?.aborted || isAbortError(error)) {
        const cancelledByCaller = !!init.signal?.aborted;
        const normalized = createNormalizedApiError(cancelledByCaller ? 'cancelled' : 'timeout', {
          retryable: !cancelledByCaller,
          message: cancelledByCaller ? 'Request cancelled.' : undefined,
        });
        logDriverApiCall({
          method: init.method,
          path: init.path,
          status: 0,
          category: normalized.code,
          endpointId: init.endpointId,
          message: normalized.message,
        });
        return {
          ok: false,
          status: 0,
          body: null,
          error: normalized,
          cancelled: cancelledByCaller,
        };
      }

      const underlying =
        error instanceof Error
          ? error.message.slice(0, 180)
          : typeof error === 'string'
            ? error.slice(0, 180)
            : 'unknown';
      const normalized = createNormalizedApiError('network', {
        message: `Unable to connect. Please check your network and try again. (${underlying})`,
        body: { underlying },
      });
      logDriverApiCall({
        method: init.method,
        path: init.path,
        status: 0,
        category: 'network',
        endpointId: init.endpointId,
        message: normalized.message,
        body: { underlying },
      });
      return { ok: false, status: 0, body: null, error: normalized };
    } finally {
      clearTimeout(timeoutId);
      init.signal?.removeEventListener('abort', onAbort);
    }
  };

  if (init.authenticated) {
    const {
      ensureFreshAccessToken,
      invalidateDriverSession,
    } = await sessionLifecycle();
    const fresh = await ensureFreshAccessToken();
    if (!fresh) {
      // ensureFreshAccessToken already attempted the refresh. Do not issue it twice.
      await invalidateDriverSession();
      const error = createNormalizedApiError('http', {
        status: 401,
        message: 'Session expired. Please sign in again.',
        retryable: false,
      });
      return { ok: false, status: 401, body: null, error };
    }
  }

  const first = await executeOnce();
  if (
    !init.authenticated ||
    first.ok ||
    first.cancelled ||
    !isUnauthorizedBody(first.status, first.body)
  ) {
    return first;
  }

  const { recoverFromUnauthorized } = await sessionLifecycle();
  const recovery = await recoverFromUnauthorized();
  if (recovery !== 'refreshed') {
    return first;
  }

  // Safe retry for idempotent GET only — never auto-retry mutations (e.g. registration).
  if (init.method === 'GET') {
    return executeOnce();
  }

  const error = createNormalizedApiError('http', {
    status: 401,
    message: 'Session renewed. Please try again.',
    retryable: false,
    body: first.body,
  });
  logDriverApiCall({
    method: init.method,
    path: init.path,
    status: 401,
    category: 'http',
    endpointId: init.endpointId,
    message: error.message,
    body: first.body,
  });
  return { ok: false, status: 401, body: first.body, error };
}
