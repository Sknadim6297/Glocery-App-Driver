import type { DriverEndpointId, DriverHttpMethod } from '@/api/endpoints';

/**
 * Generic Driver HTTP types only.
 * Endpoint-specific request/response interfaces are intentionally omitted
 * until backend contracts are verified.
 */

export type DriverQueryValue = string | number | boolean | null | undefined;

export type DriverQueryParams = Record<string, DriverQueryValue>;

export type NormalizedApiErrorCode =
  | 'network'
  | 'timeout'
  | 'cancelled'
  | 'offline'
  | 'http'
  | 'invalid_url'
  | 'auth_not_configured'
  | 'live_api_disabled'
  | 'parse'
  | 'storage'
  | 'unknown';

export type NormalizedApiError = {
  code: NormalizedApiErrorCode;
  message: string;
  status: number;
  /** Raw body when available — never log secrets from this in production. */
  body?: unknown;
  retryable: boolean;
};

export type DriverHttpResult = {
  ok: boolean;
  status: number;
  body: unknown;
  error?: NormalizedApiError;
  /** True when the caller aborted the request. */
  cancelled?: boolean;
};

export type DriverRequestInit = {
  method: DriverHttpMethod;
  /** Absolute or host-relative path beginning with `/`. */
  path: string;
  query?: DriverQueryParams;
  /**
   * JSON-serializable body, or FormData for confirmed multipart uploads
   * (registration documents / proof) once contracts are verified.
   */
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  timeoutMs?: number;
  /**
   * When true, merge headers from the configured auth header provider.
   * Provider is inactive by default — do not assume Bearer or any scheme.
   */
  authenticated?: boolean;
  /** Optional registry id for logging / observability. */
  endpointId?: DriverEndpointId;
};

/**
 * Safe retry policy for **idempotent reads only**.
 * Mutations must keep `maxAttempts: 1` unless backend idempotency is confirmed.
 */
export type DriverRetryPolicy = {
  maxAttempts: number;
  /** Only retry these normalized error codes. */
  retryOn: NormalizedApiErrorCode[];
  /** Base delay in ms between attempts (linear). */
  delayMs: number;
};
