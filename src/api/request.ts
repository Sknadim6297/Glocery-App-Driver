import {
  getDriverEndpoint,
  resolveDriverEndpointPath,
  type DriverEndpointId,
} from '@/api/endpoints';
import { driverHttpRequest } from '@/api/httpClient';
import { assertLiveDriverApiEnabled } from '@/api/mode';
import { createNormalizedApiError } from '@/api/errors';
import type {
  DriverHttpResult,
  DriverQueryParams,
  DriverRetryPolicy,
} from '@/api/types';

export type DriverEndpointRequestOptions = {
  pathParams?: Record<string, string>;
  query?: DriverQueryParams;
  /** JSON body only — multipart deferred until contracts are confirmed. */
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  timeoutMs?: number;
  /**
   * Force authenticated header merge. Defaults to endpoint.requiresAuthLikely.
   * Still fails closed when no auth provider is configured.
   */
  authenticated?: boolean;
  /**
   * When true, skips the LIVE_DRIVER_API_ENABLED business gate.
   * Reserved for infrastructure tests / diagnostics — not for screens.
   */
  bypassLiveApiGate?: boolean;
  /**
   * Retry policy. Mutations default to no retry.
   * Never enable retries for financial/order mutations without idempotency.
   */
  retry?: DriverRetryPolicy;
};

const READ_RETRY_DEFAULT: DriverRetryPolicy = {
  maxAttempts: 2,
  retryOn: ['network', 'timeout', 'offline'],
  delayMs: 400,
};

const NO_RETRY: DriverRetryPolicy = {
  maxAttempts: 1,
  retryOn: [],
  delayMs: 0,
};

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Generic registry-based request helper.
 * Does not define endpoint-specific request/response TypeScript interfaces.
 */
export async function requestDriverEndpoint(
  id: DriverEndpointId,
  options: DriverEndpointRequestOptions = {},
): Promise<DriverHttpResult> {
  if (!options.bypassLiveApiGate) {
    try {
      assertLiveDriverApiEnabled(`requestDriverEndpoint:${id}`);
    } catch (error) {
      return {
        ok: false,
        status: 0,
        body: null,
        error: createNormalizedApiError('live_api_disabled', {
          message: error instanceof Error ? error.message : undefined,
          retryable: false,
        }),
      };
    }
  }

  const endpoint = getDriverEndpoint(id);
  const path = resolveDriverEndpointPath(id, options.pathParams);
  const retry =
    options.retry ?? (endpoint.isMutation ? NO_RETRY : READ_RETRY_DEFAULT);

  let attempt = 0;
  let last: DriverHttpResult | null = null;

  while (attempt < retry.maxAttempts) {
    attempt += 1;
    last = await driverHttpRequest({
      method: endpoint.method,
      path,
      query: options.query,
      body: options.body,
      headers: options.headers,
      signal: options.signal,
      timeoutMs: options.timeoutMs,
      authenticated: options.authenticated ?? endpoint.requiresAuthLikely,
      endpointId: id,
    });

    if (last.ok || last.cancelled) {
      return last;
    }

    const code = last.error?.code;
    const canRetry =
      attempt < retry.maxAttempts &&
      !!code &&
      retry.retryOn.includes(code) &&
      last.error?.retryable === true;

    if (!canRetry) {
      return last;
    }
    if (retry.delayMs > 0) {
      await delay(retry.delayMs * attempt);
    }
  }

  return (
    last ?? {
      ok: false,
      status: 0,
      body: null,
      error: createNormalizedApiError('unknown'),
    }
  );
}
