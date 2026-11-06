/**
 * Local demo data for the Driver Dashboard / New Orders / Active Delivery UI preview.
 * Not connected to live orders, earnings, or GPS.
 */

export type DemoPaymentType = 'COD' | 'Prepaid';

export type DemoOrderStatus = 'Available' | 'Pending';

/** Local preview workflow stages — forward only. */
export type DeliveryStage =
  | 'accepted'
  | 'arrived_pickup'
  | 'picked_up'
  | 'en_route'
  | 'delivered';

export const DELIVERY_STAGES: readonly DeliveryStage[] = [
  'accepted',
  'arrived_pickup',
  'picked_up',
  'en_route',
  'delivered',
] as const;

export const DELIVERY_STAGE_LABELS: Record<DeliveryStage, string> = {
  accepted: 'Accepted',
  arrived_pickup: 'Arrived at Pickup',
  picked_up: 'Picked Up',
  en_route: 'En Route',
  delivered: 'Delivered',
};

export type DemoOrderRequest = {
  id: string;
  /** Pickup store / hub name */
  pickup: string;
  /** Street-level pickup address (demo) */
  pickupAddress: string;
  dropoff: string;
  /** Present only when demo route estimate is provided */
  distance?: string;
  /** Explicitly labeled demo payout — not live earnings */
  payout?: string;
  /**
   * COD collection amount for the customer order total.
   * Never treat driver payout as this value.
   */
  collectAmount?: string;
  eta?: string;
  payment: DemoPaymentType;
  itemCount: number;
  itemsSummary: string;
  status: DemoOrderStatus;
  /** Customer display name when provided by order data — never invent. */
  customerName?: string;
  storePhone?: string;
  /** Customer contact for this order only — never invent or use the driver number. */
  customerPhone?: string;
  /**
   * Absolute epoch ms when this offer expires on the driver radar.
   * Stamped when the order enters the available feed — not inventable client-side on accept.
   */
  offerDeadlineAt?: number;
};

/** Local failed-delivery issue taxonomy (frontend workflow). */
export type DeliveryIssueReason =
  | 'customer_unavailable'
  | 'customer_refused'
  | 'incorrect_address'
  | 'customer_cancellation'
  | 'damaged_items'
  | 'missing_items'
  | 'store_package_issue'
  | 'other';

export type DeliveryIssueStatus =
  | 'reported'
  | 'retry_eligible'
  | 'returning'
  | 'escalated'
  | 'resolved_failed'
  | 'resolved_returned';

export type DeliveryIssueRecord = {
  orderId: string;
  reason: DeliveryIssueReason;
  notes: string;
  reportedAt: number;
  status: DeliveryIssueStatus;
  escalated: boolean;
};

export type ReturnStage =
  | 'return_initiated'
  | 'returning_to_store'
  | 'arrived_at_store'
  | 'handover_pending'
  | 'return_completed';

export type ReturnFlowState = {
  orderId: string;
  stage: ReturnStage;
  reason: DeliveryIssueReason;
  handoverConfirmed: boolean;
};

export type DemoActiveDelivery = {
  id: string;
  stage: DeliveryStage;
  pickup: string;
  pickupAddress: string;
  dropoff: string;
  customerName?: string;
  distance?: string;
  payout?: string;
  collectAmount?: string;
  eta?: string;
  payment: DemoPaymentType;
  itemCount: number;
  itemsSummary: string;
  storePhone?: string;
  customerPhone?: string;
  /** Latest reported delivery issue for this active order (if any). */
  issue?: DeliveryIssueRecord | null;
  /** Active return-to-store workflow — keeps the delivery slot occupied. */
  returnFlow?: ReturnFlowState | null;
  /** Successful dialer opens recorded locally (not call outcome). */
  contactAttempts?: number;
  /** How many times delivery was retried after an eligible issue. */
  retryCount?: number;
  /**
   * Cash was marked collected before a failed/return path.
   * Flags reconciliation — never treated as completed COD settlement.
   */
  codCashRecorded?: boolean;
  codReconciliationNeeded?: boolean;
};

/** Driver-facing workflow steps before completion (excludes delivered). */
export const DRIVER_PROGRESS_STAGES: readonly DeliveryStage[] = [
  'accepted',
  'arrived_pickup',
  'picked_up',
  'en_route',
] as const;

export type DemoHistoryStatus = 'completed' | 'failed' | 'returned' | 'rejected';

export type DemoHistoryEntry = {
  id: string;
  payment: string;
  total: string;
  status: DemoHistoryStatus;
  time: string;
  source: 'seed' | 'session';
  /** Drop-off / destination label when available. */
  destination?: string;
  /** Issue reason label when failed or returned. */
  issueReason?: string;
  /** True when COD cash was recorded but delivery did not complete successfully. */
  codReconciliationNeeded?: boolean;
  /** Earnings credited only for successful completed deliveries. */
  earningsCredited?: boolean;
};

export const DEMO_TODAY_STATS = {
  deliveries: '08',
  earnings: '₹640',
  pending: '02',
} as const;

/** Baseline “Accepted Today” for New Orders overview (demo label). */
export const DEMO_ACCEPTED_TODAY_BASE = 3;

/** Optional seed active trip for tests — not auto-injected into the live UI. */
export const DEMO_SEED_ACTIVE_DELIVERY: DemoActiveDelivery = {
  id: 'ACR148840',
  stage: 'en_route',
  pickup: 'Mayapur Bazaar Hub',
  pickupAddress: 'Main Market Complex, Mayapur',
  dropoff: 'Goshala Road, Mayapur',
  customerName: 'Sourav Mitra',
  distance: '2.8 km',
  payout: '₹95',
  eta: '12 min',
  payment: 'Prepaid',
  itemCount: 5,
  itemsSummary: '5 grocery items',
};

/**
 * Compact dashboard card fields derived from the seed active delivery.
 * Kept for Phase 4 compatibility; live UI reads context instead.
 */
export const DEMO_ACTIVE_DELIVERY = {
  id: DEMO_SEED_ACTIVE_DELIVERY.id,
  statusLabel: 'Picked up · en route',
  progress: 0.75,
  dropoff: DEMO_SEED_ACTIVE_DELIVERY.dropoff,
  eta: DEMO_SEED_ACTIVE_DELIVERY.eta ?? '12 min',
} as const;

/** Seed history rows for Delivery History (UI preview). */
export const DEMO_HISTORY_SEED: DemoHistoryEntry[] = [
  {
    id: 'ACR148856',
    payment: 'Cash on delivery',
    total: '₹320.00',
    status: 'completed',
    time: '2:14 PM',
    source: 'seed',
    destination: 'Goshala Road, Mayapur',
    earningsCredited: true,
  },
  {
    id: 'ACR148851',
    payment: 'Online',
    total: '₹185.00',
    status: 'completed',
    time: '12:40 PM',
    source: 'seed',
    destination: 'Yoga Pith Road',
    earningsCredited: true,
  },
  {
    id: 'ACR148832',
    payment: 'Cash on delivery',
    total: '₹160.00',
    status: 'completed',
    time: '7:22 PM',
    source: 'seed',
    destination: 'Nabadwip Ghat Road',
    earningsCredited: true,
  },
];

export const DEMO_ORDER_REQUESTS: DemoOrderRequest[] = [
  {
    id: 'ACR148901',
    pickup: 'Mayapur Bazaar Hub',
    pickupAddress: 'Main Market Complex, Mayapur',
    dropoff: 'Yoga Pith Road, near Guest House',
    customerName: 'Ananya Das',
    distance: '2.4 km',
    payout: '₹85',
    eta: '18 min',
    payment: 'Prepaid',
    itemCount: 4,
    itemsSummary: '4 grocery items',
    status: 'Available',
  },
  {
    id: 'ACR148902',
    pickup: 'Iskcon Temple Gate',
    pickupAddress: 'Temple Road entrance counter',
    dropoff: 'Bhaktisiddhanta Road',
    customerName: 'Rahul Sen',
    distance: '3.1 km',
    payout: '₹110',
    collectAmount: '₹420',
    eta: '22 min',
    payment: 'COD',
    itemCount: 7,
    itemsSummary: '7 grocery items',
    status: 'Available',
  },
  {
    id: 'ACR148903',
    pickup: 'Mayapur Bazaar Hub',
    pickupAddress: 'Cold storage bay B2',
    dropoff: 'Nabadwip Ghat Road',
    customerName: 'Priya Ghosh',
    distance: '4.0 km',
    payout: '₹130',
    eta: '28 min',
    payment: 'Prepaid',
    itemCount: 2,
    itemsSummary: '2 grocery items',
    status: 'Pending',
  },
];

export function toActiveDeliveryFromRequest(order: DemoOrderRequest): DemoActiveDelivery {
  return {
    id: order.id,
    stage: 'accepted',
    pickup: order.pickup,
    pickupAddress: order.pickupAddress,
    dropoff: order.dropoff,
    customerName: order.customerName,
    distance: order.distance,
    payout: order.payout,
    collectAmount: order.collectAmount,
    eta: order.eta,
    payment: order.payment,
    itemCount: order.itemCount,
    itemsSummary: order.itemsSummary,
    storePhone: order.storePhone,
    customerPhone: order.customerPhone,
  };
}

export function getDeliveryProgress(stage: DeliveryStage): number {
  const index = DRIVER_PROGRESS_STAGES.indexOf(stage as (typeof DRIVER_PROGRESS_STAGES)[number]);
  if (index < 0) {
    return stage === 'delivered' ? 1 : 0;
  }
  return (index + 1) / DRIVER_PROGRESS_STAGES.length;
}

export function getDeliveryStepIndex(stage: DeliveryStage): number {
  const index = DRIVER_PROGRESS_STAGES.indexOf(stage as (typeof DRIVER_PROGRESS_STAGES)[number]);
  if (index < 0) return stage === 'delivered' ? DRIVER_PROGRESS_STAGES.length : 0;
  return index + 1;
}

export function getStageHeadline(stage: DeliveryStage): string {
  switch (stage) {
    case 'accepted':
      return 'Pickup in progress';
    case 'arrived_pickup':
      return 'At the pickup store';
    case 'picked_up':
      return 'Order picked up';
    case 'en_route':
      return 'Out for delivery';
    case 'delivered':
      return 'Delivery complete';
  }
}

export function getStageCtaLabel(stage: DeliveryStage): string | null {
  switch (stage) {
    case 'accepted':
      return "I've Arrived at Store";
    case 'arrived_pickup':
      return 'Confirm Pickup';
    case 'picked_up':
      return 'Start Delivery';
    case 'en_route':
      return 'Complete Delivery';
    case 'delivered':
      return null;
  }
}

/** Digits only — used for length checks and driver/customer equality. */
export function normalizePhoneDigits(value: string | undefined): string {
  if (!value) return '';
  return value.replace(/\D/g, '');
}

/**
 * Normalize a contact for `tel:` URLs.
 * Keeps a leading `+` when present; strips other formatting.
 */
export function normalizeTelTarget(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const hasPlus = trimmed.startsWith('+');
  const digits = normalizePhoneDigits(trimmed);
  if (digits.length < 10) return null;
  return hasPlus ? `+${digits}` : digits;
}

export function buildTelUrl(value: string | undefined): string | null {
  if (!value) return null;
  const target = normalizeTelTarget(value);
  if (!target) return null;
  return `tel:${target}`;
}

export function isValidPhone(value: string | undefined): value is string {
  return normalizePhoneDigits(value).length >= 10;
}

/**
 * Customer dial target for the active order.
 * Rejects missing/invalid numbers and any number matching the signed-in driver.
 */
export function resolveCustomerDialTarget(
  customerPhone: string | undefined,
  driverPhone?: string | null,
): { ok: true; telUrl: string; display: string } | { ok: false; reason: 'missing' | 'driver_number' } {
  if (!isValidPhone(customerPhone)) {
    return { ok: false, reason: 'missing' };
  }
  const customerDigits = normalizePhoneDigits(customerPhone);
  const driverDigits = normalizePhoneDigits(driverPhone ?? undefined);
  if (driverDigits.length >= 10 && customerDigits === driverDigits) {
    return { ok: false, reason: 'driver_number' };
  }
  if (
    driverDigits.length >= 10 &&
    customerDigits.endsWith(driverDigits) &&
    customerDigits.length - driverDigits.length <= 3
  ) {
    return { ok: false, reason: 'driver_number' };
  }
  if (
    driverDigits.length >= 10 &&
    driverDigits.endsWith(customerDigits) &&
    driverDigits.length - customerDigits.length <= 3
  ) {
    return { ok: false, reason: 'driver_number' };
  }

  const telUrl = buildTelUrl(customerPhone);
  if (!telUrl) return { ok: false, reason: 'missing' };
  return { ok: true, telUrl, display: normalizeTelTarget(customerPhone)! };
}

export function resolveStoreDialTarget(
  storePhone: string | undefined,
): { ok: true; telUrl: string } | { ok: false; reason: 'missing' } {
  const telUrl = buildTelUrl(storePhone);
  if (!telUrl) return { ok: false, reason: 'missing' };
  return { ok: true, telUrl };
}
