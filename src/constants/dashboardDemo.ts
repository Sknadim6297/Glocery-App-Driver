/**
 * Local demo data for the Driver Dashboard / New Orders / Active Delivery UI preview.
 * Not connected to live orders, earnings, or GPS.
 *
 * F0: store-assignment mock foundation. Stages stay a single forward machine;
 * `accepted` means “assigned and opened by driver” (legacy label kept for UI).
 */

import type { DemoOrderLineItem } from '@/constants/assignedOrderDemo';
import { getAssignedOrderDetails } from '@/constants/assignedOrderDemo';

/** Local camera proof photo — temporary URI, never uploaded in frontend preview. */
export type DemoProofPhoto = {
  id: string;
  uri: string;
  capturedAt: number;
};

export type DemoPaymentType = 'COD' | 'Prepaid';

/** Max proof photos a driver may attach for one delivery (Flipkart-style). */
export const MAX_PROOF_PHOTOS = 3;
/** At least one proof photo required before confirming Proof of Delivery. */
export const MIN_PROOF_PHOTOS = 1;

export type DemoOrderStatus = 'Available' | 'Pending' | 'Assigned' | 'Offered';

/** Local preview workflow stages — forward only. */
export type DeliveryStage =
  | 'accepted'
  | 'arrived_pickup'
  | 'picked_up'
  | 'en_route'
  | 'arrived_customer'
  | 'delivered';

export const DELIVERY_STAGES: readonly DeliveryStage[] = [
  'accepted',
  'arrived_pickup',
  'picked_up',
  'en_route',
  'arrived_customer',
  'delivered',
] as const;

export const DELIVERY_STAGE_LABELS: Record<DeliveryStage, string> = {
  /** Driver opened a store-assigned order (legacy stage id kept). */
  accepted: 'Assigned',
  arrived_pickup: 'Arrived at Pickup',
  picked_up: 'Picked Up',
  en_route: 'En Route',
  arrived_customer: 'Reached Customer',
  delivered: 'Delivered',
};

export type DemoOrderRequest = {
  /** OrderId used by order detail and mutation routes. */
  id: string;
  /** Backend assignment identity, when supplied. Never derived from OrderId. */
  assignmentId?: string;
  /** Backend assignment revision, when supplied. Never locally generated. */
  assignmentVersion?: string;
  /** Raw status reported for the assignment, when supplied. */
  assignmentStatus?: string;
  /** Pickup store / hub name */
  pickup?: string;
  /** Street-level pickup address (demo) */
  pickupAddress?: string;
  dropoff?: string;
  /** Present only when demo route estimate is provided */
  distance?: string;
  /** Explicitly labeled demo payout — not live earnings */
  payout?: string;
  /**
   * COD collection amount for the customer order total.
   * Never treat driver payout as this value.
   */
  collectAmount?: string;
  orderTotal?: string;
  eta?: string;
  payment?: DemoPaymentType;
  itemCount?: number;
  itemsSummary?: string;
  status: DemoOrderStatus;
  /** Customer display name when provided by order data — never invent. */
  customerName?: string;
  storePhone?: string;
  /** Customer contact for this order only — never invent or use the driver number. */
  customerPhone?: string;
  /** Landmark / gate note when provided by live order detail. */
  landmark?: string;
  /** Delivery instructions when provided by live order detail. */
  deliveryInstructions?: string;
  /** Payment status string from live order detail (e.g. Paid / COD pending). */
  paymentStatus?: string;
  /** Delivery pin when backend returns coordinates — never invent. */
  dropoffLatitude?: number;
  dropoffLongitude?: number;
  /**
   * Absolute epoch ms when this offer expires on the driver radar.
   * Store-assigned orders omit this — they do not auto-expire.
   */
  offerDeadlineAt?: number;
  /**
   * When true, order was assigned by store/admin in the mock foundation.
   * Driver cannot decline or let it radar-expire.
   */
  storeAssigned?: boolean;
  /** Epoch ms when the store assignment was created (mock). */
  assignedAt?: number;
};

/** Local customer-call reason taxonomy (dialer intent — not call outcome). */
export type CustomerCallReason =
  | 'unable_to_find_location'
  | 'customer_not_responding'
  | 'security_not_allowing_entry'
  | 'delivery_confirmation'
  | 'other';

export type CustomerCallAttempt = {
  orderId: string;
  reason: CustomerCallReason;
  notes: string;
  /** Epoch ms when the dialer successfully opened (not call answered). */
  attemptedAt: number;
};

/** Piece-review item rejection reasons (customer refused part/all of a line). */
export type ItemRejectionReason =
  | 'customer_refused'
  | 'damaged_item'
  | 'wrong_item'
  | 'missing_item'
  | 'quality_issue'
  | 'other';

export type ItemRejectionDraft = {
  reason: ItemRejectionReason;
  notes: string;
};

/**
 * Explicit fee/tax/discount components in paise.
 * Absence of this object means rules are unknown — never invent zeros.
 */
export type OrderPricingExtras = {
  deliveryFeePaise: number;
  packagingFeePaise: number;
  taxPaise: number;
  discountPaise: number;
};

export type OrderBillPricingStatus =
  | 'no_adjustment'
  | 'resolved'
  | 'unresolved'
  | 'all_rejected';

/**
 * Per-order bill snapshot after piece review.
 * finalPayablePaise is set only when pricing is fully resolved — never estimated.
 */
export type OrderBillSnapshot = {
  status: OrderBillPricingStatus;
  /** Preserved original COD collect label — never overwritten by adjustments. */
  originalCollectAmount?: string;
  originalSubtotalPaise?: number;
  acceptedSubtotalPaise?: number;
  adjustmentPaise?: number;
  finalPayablePaise?: number;
  unresolvedReasons: string[];
  hasRejections: boolean;
  prepaidReconciliationNeeded: boolean;
};

/**
 * How the customer payable was settled at handoff.
 * `demo_scan_pay` is LOCAL DEMO ONLY — never real UPI/bank settlement.
 */
export type CustomerPaymentMode = 'cash' | 'demo_scan_pay' | 'prepaid';

export type DemoScanPayStatus =
  | 'qr_shown'
  | 'simulated_success'
  | 'simulated_failed';

/** Per-order customer payment record written at Confirm Payment (local demo). */
export type CustomerPaymentRecord = {
  orderId: string;
  mode: CustomerPaymentMode;
  amountLabel: string;
  /** Verified payable in paise when pricing was resolved / audited. */
  amountPaise?: number;
  /** True only for cash that should enter the COD cash ledger. */
  writesCodLedger: boolean;
  /** Present only for demo Scan & Pay. */
  demoScanPayStatus?: DemoScanPayStatus;
  recordedAt: number;
};

/** Local failed-delivery / undelivered issue taxonomy (frontend workflow). */
export type DeliveryIssueReason =
  | 'customer_unavailable'
  | 'customer_refused'
  | 'incorrect_address'
  | 'unable_to_contact'
  | 'security_access'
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
  pickup?: string;
  pickupAddress?: string;
  dropoff?: string;
  customerName?: string;
  distance?: string;
  payout?: string;
  collectAmount?: string;
  orderTotal?: string;
  eta?: string;
  payment?: DemoPaymentType;
  itemCount?: number;
  itemsSummary?: string;
  storePhone?: string;
  customerPhone?: string;
  /** Optional live-order details supplied by the backend. */
  paymentStatus?: string;
  landmark?: string;
  deliveryInstructions?: string;
  dropoffLatitude?: number;
  dropoffLongitude?: number;
  /** Line items for piece review (F10) — from assigned fixtures. */
  items?: DemoOrderLineItem[];
  /** 4-digit store pickup box number (location aid only — never verifies pickup). */
  pickupBoxNumber?: string;
  /** Store pickup table / zone label. */
  pickupTableLabel?: string;
  /** Order-specific pickup QR payload for local preview match. */
  pickupQrPayload?: string;
  /**
   * DEVELOPMENT-ONLY — pickup verified via order QR scan only.
   * Required before Confirm Pickup. Local match is not production-secure.
   */
  previewPickupVerified?: boolean;
  /**
   * In-progress piece review quantities keyed by line-item id.
   * Bound to this active order only — cleared when Active Delivery ends.
   */
  pieceReviewDraft?: Record<string, number>;
  /**
   * Rejection reasons keyed by line-item id when accepted qty < ordered qty.
   * Bound to this active order only.
   */
  pieceRejectionDraft?: Record<string, ItemRejectionDraft>;
  /**
   * Explicit fee/tax/discount paise when ops / demo fixtures provide a complete set.
   * Missing extras keep adjusted payables unresolved — never invent zeros.
   */
  pricingExtras?: OrderPricingExtras;
  /** Auditable original bill from demo fixtures (integer paise). */
  originalBillPaise?: number;
  /** Bill snapshot computed at piece-review confirm (integer paise only). */
  billSnapshot?: OrderBillSnapshot;
  /** True after driver confirms piece review for this active order. */
  pieceReviewConfirmed?: boolean;
  /**
   * True after customer payment is confirmed (COD cash / demo scan / prepaid ack).
   * Required before product photo proof. Does not complete delivery or credit earnings.
   */
  customerPaymentConfirmed?: boolean;
  /** Persisted payment choice for this running order — written at Confirm Payment. */
  customerPaymentRecord?: CustomerPaymentRecord;
  /**
   * Local proof-of-delivery photo refs for this active order only.
   * Temporary camera URIs — not uploaded / not gallery-saved.
   */
  proofPhotoDraft?: DemoProofPhoto[];
  /** True after driver confirms at least one proof photo for this order. */
  proofPhotoConfirmed?: boolean;
  /** DEVELOPMENT-ONLY — proof photo recorded for completion gate (local preview). */
  previewProofUploaded?: boolean;
  /**
   * True after customer delivery OTP verified (live API or local bypass/demo).
   * Required before Slide to Delivered.
   */
  deliveryOtpVerified?: boolean;
  /** Latest reported delivery issue for this active order (if any). */
  issue?: DeliveryIssueRecord | null;
  /** Active return-to-store workflow — keeps the delivery slot occupied. */
  returnFlow?: ReturnFlowState | null;
  /** Successful dialer opens recorded locally (not call outcome). */
  contactAttempts?: number;
  /** Per-order call reasons recorded after dialer opens (not call outcome). */
  contactHistory?: CustomerCallAttempt[];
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
  'arrived_customer',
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
  /**
   * Prepaid order had item rejections — refund/adjustment pending ops.
   * Never claims a refund was processed.
   */
  prepaidReconciliationNeeded?: boolean;
  /** Original COD collect label preserved when an adjusted payable was used. */
  originalCollectAmount?: string;
  /** Customer payment mode at completion. */
  paymentMode?: CustomerPaymentMode;
  /**
   * Demo Scan & Pay was simulated locally — not bank settlement.
   * Never written for cash or prepaid.
   */
  demoPaymentSimulated?: boolean;
  /** Earnings credited only for successful completed deliveries. */
  earningsCredited?: boolean;
  /** Driver delivery payout label when known — never the customer COD amount. */
  payout?: string;
  /** Epoch ms when the session history row was written (for period filters). */
  completedAt?: number;
};

export const DEMO_TODAY_STATS = {
  deliveries: '08',
  earnings: '₹640',
  pending: '02',
} as const;

/** Baseline “Accepted Today” for New Orders overview (demo label). */
export const DEMO_ACCEPTED_TODAY_BASE = 3;

/** Optional seed active trip for tests — not auto-injected into the live UI. */
export const DEMO_SEED_ACTIVE_DELIVERY: DemoActiveDelivery = (() => {
  const details = getAssignedOrderDetails('ACR148840');
  return {
    id: 'ACR148840',
    stage: 'en_route' as const,
    pickup: 'Mayapur Bazaar Hub',
    pickupAddress: 'Main Market Complex, Mayapur',
    dropoff: 'Goshala Road, Mayapur',
    customerName: details?.customerName ?? 'Sourav Mitra',
    customerPhone: details?.customerPhone,
    storePhone: details?.storePhone,
    distance: '2.8 km',
    payout: '₹95',
    eta: '12 min',
    payment: 'Prepaid' as const,
    itemCount: details?.items.length ?? 5,
    itemsSummary: '5 grocery items',
    items: details?.items,
    pickupBoxNumber: details?.pickupBoxNumber,
    pickupTableLabel: details?.pickupTableLabel,
    pickupQrPayload: details?.pickupQrPayload,
    /** Seed is already past pickup — treated as verified in this fixture. */
    previewPickupVerified: true,
    pieceReviewConfirmed: false,
    proofPhotoDraft: undefined,
    proofPhotoConfirmed: false,
    previewProofUploaded: false,
  };
})();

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
    customerPhone: '+919830112201',
    storePhone: '+913473245100',
    distance: '2.4 km',
    payout: '₹85',
    eta: '18 min',
    payment: 'Prepaid',
    itemCount: 3,
    itemsSummary: '3 grocery items',
    status: 'Assigned',
    storeAssigned: true,
  },
  {
    id: 'ACR148902',
    pickup: 'Iskcon Temple Gate',
    pickupAddress: 'Temple Road entrance counter',
    dropoff: 'Bhaktisiddhanta Road',
    customerName: 'Rahul Sen',
    customerPhone: '+919748223310',
    storePhone: '+913473245100',
    distance: '3.1 km',
    payout: '₹110',
    collectAmount: '₹420',
    eta: '22 min',
    payment: 'COD',
    itemCount: 5,
    itemsSummary: '5 grocery items',
    status: 'Assigned',
    storeAssigned: true,
  },
  {
    id: 'ACR148903',
    pickup: 'Mayapur Bazaar Hub',
    pickupAddress: 'Cold storage bay B2',
    dropoff: 'Nabadwip Ghat Road',
    customerName: 'Priya Ghosh',
    customerPhone: '+919433667788',
    storePhone: '+913473245100',
    distance: '4.0 km',
    payout: '₹130',
    eta: '28 min',
    payment: 'Prepaid',
    itemCount: 2,
    itemsSummary: '2 grocery items',
    status: 'Assigned',
    storeAssigned: true,
  },
];

/** Attach assigned fixture details when opening an active delivery. */
export function toActiveDeliveryFromRequest(
  order: DemoOrderRequest,
  includeDemoDetails = true,
): DemoActiveDelivery {
  const details = includeDemoDetails ? getAssignedOrderDetails(order.id) : null;
  return {
    id: order.id,
    /**
     * Driver is already at the store after duty check-in — skip redundant
     * "I've Arrived at Store" and start at pickup verification.
     */
    stage: 'arrived_pickup',
    pickup: order.pickup,
    pickupAddress: order.pickupAddress,
    dropoff: order.dropoff,
    customerName: order.customerName ?? details?.customerName,
    distance: order.distance,
    payout: order.payout,
    collectAmount: order.collectAmount,
    eta: order.eta,
    payment: order.payment,
    itemCount: details?.items.length ?? order.itemCount,
    itemsSummary: order.itemsSummary,
    storePhone: order.storePhone ?? details?.storePhone,
    customerPhone: order.customerPhone ?? details?.customerPhone,
    items: details?.items.map((item) => ({ ...item })),
    pickupBoxNumber: details?.pickupBoxNumber,
    pickupTableLabel: details?.pickupTableLabel,
    pickupQrPayload: details?.pickupQrPayload,
    pricingExtras: details?.pricingExtras
      ? { ...details.pricingExtras }
      : undefined,
    originalBillPaise: details?.originalBillPaise,
    previewPickupVerified: false,
    pieceReviewDraft: undefined,
    pieceReviewConfirmed: false,
    proofPhotoDraft: undefined,
    proofPhotoConfirmed: false,
    previewProofUploaded: false,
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
    case 'arrived_customer':
      return 'Reached the customer';
    case 'delivered':
      return 'Delivery complete';
  }
}

export function getStageCtaLabel(stage: DeliveryStage): string | null {
  switch (stage) {
    case 'accepted':
      // Legacy stage — treat as pickup-ready (store arrival removed).
      return 'Scan Pickup QR';
    case 'arrived_pickup':
      return 'Confirm Pickup';
    case 'picked_up':
      return 'Start Delivery';
    case 'en_route':
      return 'Reached Customer';
    case 'arrived_customer':
      return 'Review items';
    case 'delivered':
      return null;
  }
}

/** Sticky CTA at customer after Reached Customer / payment / proof. */
export function getArrivedCustomerCtaLabel(
  delivery: Pick<
    DemoActiveDelivery,
    | 'pieceReviewConfirmed'
    | 'customerPaymentConfirmed'
    | 'proofPhotoConfirmed'
    | 'previewProofUploaded'
  >,
):
  | 'Review items'
  | 'Confirm Payment'
  | 'Take Product Photos'
  | 'Final Delivery Review' {
  if (!delivery.pieceReviewConfirmed) return 'Review items';
  if (!delivery.customerPaymentConfirmed) return 'Confirm Payment';
  if (!delivery.proofPhotoConfirmed && !delivery.previewProofUploaded) {
    return 'Take Product Photos';
  }
  return 'Final Delivery Review';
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
