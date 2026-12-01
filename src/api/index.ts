/**
 * Driver API foundation (limited Phase 2).
 * Endpoint-specific contracts and screen wiring are intentionally not exported as ready.
 */

export {
  API_BASE_URL,
  DEFAULT_API_BASE_URL,
  DRIVER_API_PREFIX,
  DRIVER_API_TIMEOUT_MS,
  LIVE_API_BASE_URL,
} from '@/constants/api';

export {
  DRIVER_ENDPOINTS,
  DRIVER_ENDPOINT_IDS,
  countDriverEndpoints,
  getDriverEndpoint,
  listDriverEndpoints,
  resolveDriverEndpointPath,
  type DriverEndpointDefinition,
  type DriverEndpointId,
  type DriverHttpMethod,
} from '@/api/endpoints';

export {
  DRIVER_AUTH_TEST_ENABLED,
  DRIVER_ONBOARDING_BYPASS_REQUESTED,
  LIVE_DRIVER_API_ENABLED,
  assertAuthModeConfiguration,
  assertLiveDriverApiEnabled,
  assertLiveDriverAuthEnabled,
  assertNoDemoFallbackInLiveMode,
  getDriverDataMode,
  isDemoAuthAllowed,
  isDemoDataMode,
  isDriverOnboardingBypassEnabled,
  isLiveApiDataMode,
  isLiveDriverAuthEnabled,
  isUiPreviewActive,
  type DriverDataMode,
} from '@/api/mode';

export {
  extractSessionTokens,
  fetchDriverMe,
  logoutDriverSession,
  refreshDriverSession,
  sendDriverOtp,
  verifyDriverOtp,
} from '@/api/auth/driverAuthClient';

export {
  armDriverTokenRefreshGate,
  buildBearerAuthorizationHeader,
  clearDriverAuthSession,
  configureDriverAuthHeaderProvider,
  persistDriverSessionFromVerifyBody,
} from '@/api/auth/sessionBootstrap';

export {
  asDriverEnvelope,
  isDriverSuccessStatus,
  readDriverErrorCode,
  readDriverMessage,
  readDriverStatus,
} from '@/api/driverEnvelope';

export {
  createNormalizedApiError,
  extractMessageFromUnknownBody,
  normalizeHttpStatusError,
} from '@/api/errors';

export { sanitizeForDriverApiLog, logDriverApiCall } from '@/api/logging';

export { buildDriverApiUrl, driverHttpRequest, setDriverHttpFetch } from '@/api/httpClient';

export { requestDriverEndpoint, type DriverEndpointRequestOptions } from '@/api/request';

export {
  clearSecureSessionTokens,
  clearSecureSessionTokensSafe,
  createMemorySecureKvAdapter,
  hasSecureAccessToken,
  readSecureSessionTokens,
  readSecureSessionTokensSafe,
  setSecureSessionStoreAdapter,
  writeSecureSessionTokens,
  writeSecureSessionTokensSafe,
  type SecureSessionResult,
  type SecureSessionTokens,
} from '@/api/session/secureSessionStore';

export {
  clearAuthHeaderProvider,
  getAuthHeaderProvider,
  isAuthHeaderProviderConfigured,
  setAuthHeaderProvider,
} from '@/api/session/authHeaderProvider';

export {
  TokenRefreshGate,
  driverTokenRefreshGate,
} from '@/api/session/tokenRefreshGate';

export {
  clearRequestError,
  createIdleRequestState,
  toEmptyState,
  toErrorState,
  toLoadingState,
  toSubmittingState,
  toSuccessState,
  type DriverRequestState,
  type DriverRequestStatus,
} from '@/api/ui/requestState';

export {
  enrichErrorWithConnectivity,
  isBrowserOffline,
  offlineErrorIfDisconnected,
} from '@/api/ui/connectivity';

export { canRetryNormalizedError, shouldDisableSubmit } from '@/api/ui/retry';

export type {
  DriverHttpResult,
  DriverQueryParams,
  DriverRequestInit,
  DriverRetryPolicy,
  NormalizedApiError,
  NormalizedApiErrorCode,
} from '@/api/types';
