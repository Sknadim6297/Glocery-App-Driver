/**
 * Driver API host configuration.
 * Confirmed live host from ASP.NET Help + sibling customer app.
 * Override with EXPO_PUBLIC_API_BASE_URL when needed (staging, etc.).
 */

const configured = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();

export const DEFAULT_API_BASE_URL = 'https://api.supertrading.online';

export const LIVE_API_BASE_URL = (
  configured && configured.length > 0 ? configured : DEFAULT_API_BASE_URL
).replace(/\/+$/, '');

/** Resolved base URL used by the Driver HTTP client. */
export const API_BASE_URL = LIVE_API_BASE_URL;

/** Default request timeout for Driver API calls. */
export const DRIVER_API_TIMEOUT_MS = 15_000;

/** Confirmed API path prefix from Help inventory. */
export const DRIVER_API_PREFIX = '/api/driver/v1';
