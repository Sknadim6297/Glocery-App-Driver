import { DRIVER_API_PREFIX } from '@/constants/api';

/**
 * Confirmed Driver API routes from ASP.NET Help (2026-12-01).
 * Paths only — no invented request/response schemas.
 *
 * Status for every route: CONTRACT MISSING until live samples are verified.
 */

export type DriverHttpMethod = 'GET' | 'POST';

export type DriverEndpointId =
  | 'auth.sendOtp'
  | 'auth.verifyOtp'
  | 'auth.refresh'
  | 'auth.logout'
  | 'me'
  | 'registration.submit'
  | 'registration.documents'
  | 'registration.profilePicture'
  | 'duty.checkIn'
  | 'duty.checkOut'
  | 'duty.attendance'
  | 'orders.assignments'
  | 'orders.detail'
  | 'orders.accept'
  | 'orders.reject'
  | 'orders.stage'
  | 'orders.pickupVerify'
  | 'orders.pieceReview'
  | 'orders.paymentConfirm'
  | 'orders.proof'
  | 'orders.complete'
  | 'orders.issues'
  | 'orders.return'
  | 'orders.returnComplete'
  | 'orders.deliveryVerifyOtp'
  | 'orders.history'
  | 'earnings.summary'
  | 'cod.settlementsCreate'
  | 'cod.ledger'
  | 'finance.transactions'
  | 'location.heartbeat'
  | 'devices.pushToken';

export type DriverEndpointDefinition = {
  id: DriverEndpointId;
  method: DriverHttpMethod;
  /** Path relative to API host, starting with /api/driver/v1 */
  pathTemplate: string;
  /** True when Help lists the route as authenticated GETs returning 401 without credentials. */
  requiresAuthLikely: boolean;
  /** Mutations that must never auto-retry without confirmed idempotency. */
  isMutation: boolean;
  integrationStatus: 'CONTRACT_MISSING';
};

function path(suffix: string): string {
  return `${DRIVER_API_PREFIX}${suffix}`;
}

export const DRIVER_ENDPOINTS: Record<DriverEndpointId, DriverEndpointDefinition> = {
  'auth.sendOtp': {
    id: 'auth.sendOtp',
    method: 'POST',
    pathTemplate: path('/auth/send-otp'),
    requiresAuthLikely: false,
    isMutation: true,
    integrationStatus: 'CONTRACT_MISSING',
  },
  'auth.verifyOtp': {
    id: 'auth.verifyOtp',
    method: 'POST',
    pathTemplate: path('/auth/verify-otp'),
    requiresAuthLikely: false,
    isMutation: true,
    integrationStatus: 'CONTRACT_MISSING',
  },
  'auth.refresh': {
    id: 'auth.refresh',
    method: 'POST',
    pathTemplate: path('/auth/refresh'),
    requiresAuthLikely: false,
    isMutation: true,
    integrationStatus: 'CONTRACT_MISSING',
  },
  'auth.logout': {
    id: 'auth.logout',
    method: 'POST',
    pathTemplate: path('/auth/logout'),
    requiresAuthLikely: true,
    isMutation: true,
    integrationStatus: 'CONTRACT_MISSING',
  },
  me: {
    id: 'me',
    method: 'GET',
    pathTemplate: path('/me'),
    requiresAuthLikely: true,
    isMutation: false,
    integrationStatus: 'CONTRACT_MISSING',
  },
  'registration.submit': {
    id: 'registration.submit',
    method: 'POST',
    pathTemplate: path('/registration'),
    requiresAuthLikely: true,
    isMutation: true,
    integrationStatus: 'CONTRACT_MISSING',
  },
  'registration.documents': {
    id: 'registration.documents',
    method: 'POST',
    pathTemplate: path('/registration/documents'),
    requiresAuthLikely: true,
    isMutation: true,
    integrationStatus: 'CONTRACT_MISSING',
  },
  'registration.profilePicture': {
    id: 'registration.profilePicture',
    method: 'POST',
    pathTemplate: path('/registration/profile-picture'),
    requiresAuthLikely: true,
    isMutation: true,
    integrationStatus: 'CONTRACT_MISSING',
  },
  'duty.checkIn': {
    id: 'duty.checkIn',
    method: 'POST',
    pathTemplate: path('/duty/check-in'),
    requiresAuthLikely: true,
    isMutation: true,
    integrationStatus: 'CONTRACT_MISSING',
  },
  'duty.checkOut': {
    id: 'duty.checkOut',
    method: 'POST',
    pathTemplate: path('/duty/check-out'),
    requiresAuthLikely: true,
    isMutation: true,
    integrationStatus: 'CONTRACT_MISSING',
  },
  'duty.attendance': {
    id: 'duty.attendance',
    method: 'GET',
    pathTemplate: path('/duty/attendance'),
    requiresAuthLikely: true,
    isMutation: false,
    integrationStatus: 'CONTRACT_MISSING',
  },
  'orders.assignments': {
    id: 'orders.assignments',
    method: 'GET',
    pathTemplate: path('/orders/assignments'),
    requiresAuthLikely: true,
    isMutation: false,
    integrationStatus: 'CONTRACT_MISSING',
  },
  'orders.detail': {
    id: 'orders.detail',
    method: 'GET',
    pathTemplate: path('/orders/{orderId}'),
    requiresAuthLikely: true,
    isMutation: false,
    integrationStatus: 'CONTRACT_MISSING',
  },
  'orders.accept': {
    id: 'orders.accept',
    method: 'POST',
    pathTemplate: path('/orders/{orderId}/accept'),
    requiresAuthLikely: true,
    isMutation: true,
    integrationStatus: 'CONTRACT_MISSING',
  },
  'orders.reject': {
    id: 'orders.reject',
    method: 'POST',
    pathTemplate: path('/orders/{orderId}/reject'),
    requiresAuthLikely: true,
    isMutation: true,
    integrationStatus: 'CONTRACT_MISSING',
  },
  'orders.stage': {
    id: 'orders.stage',
    method: 'POST',
    pathTemplate: path('/orders/{orderId}/stage'),
    requiresAuthLikely: true,
    isMutation: true,
    integrationStatus: 'CONTRACT_MISSING',
  },
  'orders.pickupVerify': {
    id: 'orders.pickupVerify',
    method: 'POST',
    pathTemplate: path('/orders/{orderId}/pickup/verify'),
    requiresAuthLikely: true,
    isMutation: true,
    integrationStatus: 'CONTRACT_MISSING',
  },
  'orders.pieceReview': {
    id: 'orders.pieceReview',
    method: 'POST',
    pathTemplate: path('/orders/{orderId}/piece-review'),
    requiresAuthLikely: true,
    isMutation: true,
    integrationStatus: 'CONTRACT_MISSING',
  },
  'orders.paymentConfirm': {
    id: 'orders.paymentConfirm',
    method: 'POST',
    pathTemplate: path('/orders/{orderId}/payment/confirm'),
    requiresAuthLikely: true,
    isMutation: true,
    integrationStatus: 'CONTRACT_MISSING',
  },
  'orders.proof': {
    id: 'orders.proof',
    method: 'POST',
    pathTemplate: path('/orders/{orderId}/proof'),
    requiresAuthLikely: true,
    isMutation: true,
    integrationStatus: 'CONTRACT_MISSING',
  },
  'orders.complete': {
    id: 'orders.complete',
    method: 'POST',
    pathTemplate: path('/orders/{orderId}/complete'),
    requiresAuthLikely: true,
    isMutation: true,
    integrationStatus: 'CONTRACT_MISSING',
  },
  'orders.issues': {
    id: 'orders.issues',
    method: 'POST',
    pathTemplate: path('/orders/{orderId}/issues'),
    requiresAuthLikely: true,
    isMutation: true,
    integrationStatus: 'CONTRACT_MISSING',
  },
  'orders.return': {
    id: 'orders.return',
    method: 'POST',
    pathTemplate: path('/orders/{orderId}/return'),
    requiresAuthLikely: true,
    isMutation: true,
    integrationStatus: 'CONTRACT_MISSING',
  },
  'orders.returnComplete': {
    id: 'orders.returnComplete',
    method: 'POST',
    pathTemplate: path('/orders/{orderId}/return/complete'),
    requiresAuthLikely: true,
    isMutation: true,
    integrationStatus: 'CONTRACT_MISSING',
  },
  'orders.deliveryVerifyOtp': {
    id: 'orders.deliveryVerifyOtp',
    method: 'POST',
    pathTemplate: path('/orders/{orderId}/delivery/verify-otp'),
    requiresAuthLikely: true,
    isMutation: true,
    integrationStatus: 'CONTRACT_MISSING',
  },
  'orders.history': {
    id: 'orders.history',
    method: 'GET',
    pathTemplate: path('/orders/history'),
    requiresAuthLikely: true,
    isMutation: false,
    integrationStatus: 'CONTRACT_MISSING',
  },
  'earnings.summary': {
    id: 'earnings.summary',
    method: 'GET',
    pathTemplate: path('/earnings/summary'),
    requiresAuthLikely: true,
    isMutation: false,
    integrationStatus: 'CONTRACT_MISSING',
  },
  'cod.settlementsCreate': {
    id: 'cod.settlementsCreate',
    method: 'POST',
    pathTemplate: path('/cod/settlements'),
    requiresAuthLikely: true,
    isMutation: true,
    integrationStatus: 'CONTRACT_MISSING',
  },
  'cod.ledger': {
    id: 'cod.ledger',
    method: 'GET',
    pathTemplate: path('/cod/ledger'),
    requiresAuthLikely: true,
    isMutation: false,
    integrationStatus: 'CONTRACT_MISSING',
  },
  'finance.transactions': {
    id: 'finance.transactions',
    method: 'GET',
    pathTemplate: path('/finance/transactions'),
    requiresAuthLikely: true,
    isMutation: false,
    integrationStatus: 'CONTRACT_MISSING',
  },
  'location.heartbeat': {
    id: 'location.heartbeat',
    method: 'POST',
    pathTemplate: path('/location/heartbeat'),
    requiresAuthLikely: true,
    isMutation: true,
    integrationStatus: 'CONTRACT_MISSING',
  },
  'devices.pushToken': {
    id: 'devices.pushToken',
    method: 'POST',
    pathTemplate: path('/devices/push-token'),
    requiresAuthLikely: true,
    isMutation: true,
    integrationStatus: 'CONTRACT_MISSING',
  },
};

export const DRIVER_ENDPOINT_IDS = Object.keys(DRIVER_ENDPOINTS) as DriverEndpointId[];

export function getDriverEndpoint(id: DriverEndpointId): DriverEndpointDefinition {
  return DRIVER_ENDPOINTS[id];
}

/**
 * Resolve a path template with required path params.
 * Does not invent query/body contracts.
 */
export function resolveDriverEndpointPath(
  id: DriverEndpointId,
  pathParams?: Record<string, string>,
): string {
  const template = DRIVER_ENDPOINTS[id].pathTemplate;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_match, key: string) => {
    const value = pathParams?.[key];
    if (value == null || value === '') {
      throw new Error(`Missing path parameter "${key}" for endpoint ${id}`);
    }
    return encodeURIComponent(value);
  });
}

export function listDriverEndpoints(): DriverEndpointDefinition[] {
  return DRIVER_ENDPOINT_IDS.map((id) => DRIVER_ENDPOINTS[id]);
}

export function countDriverEndpoints(): number {
  return DRIVER_ENDPOINT_IDS.length;
}
