import { getAssignedOrderDetails } from '@/constants/assignedOrderDemo';
import {
  DEMO_ACCEPTED_TODAY_BASE,
  DEMO_HISTORY_SEED,
  DEMO_ORDER_REQUESTS,
  DEMO_SEED_ACTIVE_DELIVERY,
  DEMO_TODAY_STATS,
  DELIVERY_STAGES,
  MAX_PROOF_PHOTOS,
  MIN_PROOF_PHOTOS,
  toActiveDeliveryFromRequest,
  type CustomerCallReason,
  type CustomerPaymentMode,
  type CustomerPaymentRecord,
  type DemoActiveDelivery,
  type DemoHistoryEntry,
  type DemoOrderRequest,
  type DeliveryIssueReason,
  type DeliveryStage,
  type ItemRejectionReason,
} from '@/constants/dashboardDemo';
import { LIVE_DRIVER_API_ENABLED } from '@/api/mode';
import { INCOMING_ORDER_ALERT_MS } from '@/constants/incomingOrderAlert';
import { formatPaise } from '@/finance/money';
import { calculateOrderBill, resolveCollectDisplayLabel } from '@/orders/billPricing';
import {
  isCustomerCallReason,
  validateCustomerCallNotes,
} from '@/orders/customerCall';
import {
  isItemRejectionReason,
  rejectedQuantity,
  validateItemRejectionNotes,
} from '@/orders/itemRejection';
import {
  canStartReturn,
  createIssueRecord,
  createReturnFlow,
  getIssuePolicy,
  getNextReturnStage,
  isRetryEligible,
  isReturnRequired,
  issueReasonLabel,
  MAX_CONTACT_ATTEMPTS,
  validateIssueNotes,
} from '@/orders/failedDelivery';
import { evaluateDeliveryCompletionReadiness } from '@/orders/deliveryCompletion';
import {
  canOpenCompleteDelivery,
  canRevealCustomerDeliveryDetails,
  isPickupVerifiedPreview,
  simulateProofPhotoCapture,
  simulatePickupVerify,
} from '@/orders/mockDeliveryServices';

/** Stagger between consecutive radar offers so they come and go, not all at once. */
export const OFFER_RADAR_STAGGER_MS = 4_000;

/**
 * LOCAL DEMO ONLY — delay before introducing the next store-assigned demo offer
 * into the shared available feed (New Order Request screen reuses that feed).
 */
export const DEMO_ASSIGNMENT_DELAY_MS = OFFER_RADAR_STAGGER_MS;

export type DemoOrdersSnapshot = {
  available: DemoOrderRequest[];
  /** Orders accepted in this preview session — never also listed as available */
  acceptedIds: string[];
  declinedIds: string[];
  /** Offers that timed out in the incoming popup — never resurrected by refresh */
  expiredIds: string[];
  /** Blocks duplicate Accept / Decline taps while an action settles */
  busyOrderId: string | null;
  /**
   * Authoritative in-progress deliveries keyed by order id.
   * Unlimited running orders — no fixed maximum.
   */
  runningById: Record<string, DemoActiveDelivery>;
  /** Stable running-order id list (acceptance order). */
  runningOrderIds: string[];
  /**
   * UI selection only — must be null or a key present in runningById.
   * Never a second independent active-order store.
   */
  selectedOrderId: string | null;
  /**
   * Compatibility view of the selected running order for existing single-order UI.
   * Always derived from selectedOrderId + runningById — never mutated independently.
   */
  activeDelivery: DemoActiveDelivery | null;
  /** Local completed/rejected history (seed + session) */
  history: DemoHistoryEntry[];
  /** Blocks duplicate stage advancement taps */
  transitionLock: boolean;
};

export type AssignmentReference = {
  assignmentId?: string;
  assignmentVersion?: string;
};

function matchesAssignmentReference(
  offer: DemoOrderRequest,
  reference?: AssignmentReference,
): boolean {
  if (reference?.assignmentId) return offer.assignmentId === reference.assignmentId;
  if (reference?.assignmentVersion) {
    return offer.assignmentVersion === reference.assignmentVersion;
  }
  return true;
}

/** Derive compatibility activeDelivery from the authoritative running collection. */
export function deriveActiveDelivery(
  runningById: Record<string, DemoActiveDelivery>,
  selectedOrderId: string | null,
): DemoActiveDelivery | null {
  if (!selectedOrderId) return null;
  return runningById[selectedOrderId] ?? null;
}

/**
 * Recompute derived fields. Does not silently pick another order when
 * selectedOrderId is missing or invalid (Step 2A rule 15).
 */
export function syncSnapshotDerivedFields(state: DemoOrdersSnapshot): DemoOrdersSnapshot {
  const selectedOrderId =
    state.selectedOrderId && state.runningById[state.selectedOrderId]
      ? state.selectedOrderId
      : null;
  return {
    ...state,
    selectedOrderId,
    activeDelivery: deriveActiveDelivery(state.runningById, selectedOrderId),
  };
}

export function getRunningDelivery(
  state: DemoOrdersSnapshot,
  orderId: string,
): DemoActiveDelivery | null {
  return state.runningById[orderId] ?? null;
}

export function countRunningOrders(state: DemoOrdersSnapshot): number {
  return state.runningOrderIds.length;
}

export function listRunningDeliveries(state: DemoOrdersSnapshot): DemoActiveDelivery[] {
  return state.runningOrderIds
    .map((id) => state.runningById[id])
    .filter((delivery): delivery is DemoActiveDelivery => delivery != null);
}

/** Resolve an explicit orderId, or fall back to current selection for UI/test compat. */
function resolveMutationOrderId(
  state: DemoOrdersSnapshot,
  orderId?: string | null,
): string | null {
  if (orderId != null && orderId !== '') return orderId;
  return state.selectedOrderId;
}

function upsertRunningDelivery(
  state: DemoOrdersSnapshot,
  delivery: DemoActiveDelivery,
  extras: Partial<DemoOrdersSnapshot> = {},
): DemoOrdersSnapshot {
  return syncSnapshotDerivedFields({
    ...state,
    ...extras,
    runningById: {
      ...state.runningById,
      [delivery.id]: delivery,
    },
  });
}

export type DemoOrdersOverview = {
  available: number;
  acceptedToday: number;
  pending: number;
  pendingLabel: string;
};

export type AcceptResult =
  | { ok: true; next: DemoOrdersSnapshot; navigateToActive: true }
  | {
      ok: false;
      reason:
        | 'not_checked_in'
        | 'busy'
        | 'missing'
        | 'already_accepted'
        | 'active_exists'
        | 'expired'
        | 'api_failed';
      next: DemoOrdersSnapshot;
      /** Live API failure message when reason is api_failed — never invent Success. */
      message?: string;
    };

export type ExpireResult =
  | { ok: true; next: DemoOrdersSnapshot }
  | { ok: false; reason: 'missing' | 'already_accepted' | 'busy'; next: DemoOrdersSnapshot };

export type DeclineResult =
  | { ok: true; next: DemoOrdersSnapshot }
  | {
      ok: false;
      reason: 'busy' | 'missing' | 'already_accepted' | 'api_failed';
      next: DemoOrdersSnapshot;
      /** Live API failure message when reason is api_failed — never invent Success. */
      message?: string;
    };

export type AdvanceResult =
  | { ok: true; next: DemoOrdersSnapshot; stage: DeliveryStage }
  | {
      ok: false;
      reason:
        | 'empty'
        | 'busy'
        | 'terminal'
        | 'invalid'
        | 'pickup_unverified'
        | 'wrong_order'
        | 'api_failed';
      next: DemoOrdersSnapshot;
    };

/** Emitted on successful COD delivery for the finance ledger (never mixes with payout). */
export type CodCollectionEvent = {
  orderId: string;
  collectAmount: string;
  driverPayout?: string;
  storeName: string;
  storeAddress: string;
};

/** Emitted when cash was held but delivery failed/returned — reconciliation only. */
export type CodDiscrepancyEvent = {
  orderId: string;
  amount: string;
  storeName: string;
  note: string;
};

export type CompleteResult =
  | {
      ok: true;
      next: DemoOrdersSnapshot;
      historyEntry: DemoHistoryEntry;
      /** Cash COD only — never emitted for demo Scan & Pay or prepaid. */
      codCollectionEvent?: CodCollectionEvent;
    }
  | {
      ok: false;
      reason:
        | 'empty'
        | 'busy'
        | 'not_en_route'
        | 'cod_missing'
        | 'cod_not_confirmed'
        | 'proof_required'
        | 'piece_review_required'
        | 'pickup_unverified'
        | 'already_completed'
        | 'return_in_progress'
        | 'return_required'
        | 'all_items_rejected'
        | 'pricing_unresolved'
        | 'payment_mode_required'
        | 'demo_payment_not_confirmed'
        | 'payment_required'
        | 'wrong_order'
        | 'no_accepted_items'
        | 'delivery_otp_required'
        | 'api_failed';
      next: DemoOrdersSnapshot;
      message?: string;
    };

export type PaymentConfirmResult =
  | { ok: true; next: DemoOrdersSnapshot; record: CustomerPaymentRecord }
  | {
      ok: false;
      reason:
        | 'busy'
        | 'missing_delivery'
        | 'wrong_order'
        | 'not_at_customer'
        | 'piece_review_required'
        | 'already_confirmed'
        | 'all_items_rejected'
        | 'pricing_unresolved'
        | 'cod_missing'
        | 'cod_not_confirmed'
        | 'demo_payment_not_confirmed'
        | 'payment_mode_required'
        | 'no_accepted_items'
        | 'api_failed';
      next: DemoOrdersSnapshot;
      message?: string;
    };

export type DeliveryOtpResult =
  | { ok: true; next: DemoOrdersSnapshot }
  | {
      ok: false;
      reason:
        | 'busy'
        | 'missing_delivery'
        | 'wrong_order'
        | 'not_at_customer'
        | 'already_verified'
        | 'invalid_otp'
        | 'api_failed';
      next: DemoOrdersSnapshot;
      message?: string;
    };

export type VerifyBagResult =
  | {
      ok: true;
      next: DemoOrdersSnapshot;
      method: import('@/orders/mockDeliveryServices').PickupVerifyMethod;
      simulation: 'qr_preview' | 'live_api';
    }
  | {
      ok: false;
      reason:
        | 'busy'
        | 'missing_delivery'
        | 'wrong_order'
        | 'unknown_payload'
        | 'incomplete_code'
        | 'already_verified'
        | 'not_at_pickup'
        | 'api_failed';
      next: DemoOrdersSnapshot;
      simulation: 'qr_preview' | 'live_api';
      message?: string;
    };

export type PieceReviewResult =
  | { ok: true; next: DemoOrdersSnapshot }
  | {
      ok: false;
      reason:
        | 'busy'
        | 'missing_delivery'
        | 'wrong_order'
        | 'not_at_customer'
        | 'unknown_item'
        | 'invalid_qty'
        | 'incomplete_draft'
        | 'rejection_reason_required'
        | 'rejection_notes_required'
        | 'missing_items'
        | 'api_failed';
      next: DemoOrdersSnapshot;
      message?: string;
    };

export type ProofPhotoResult =
  | { ok: true; next: DemoOrdersSnapshot }
  | {
      ok: false;
      reason:
        | 'busy'
        | 'missing_delivery'
        | 'wrong_order'
        | 'not_at_customer'
        | 'piece_review_required'
        | 'payment_required'
        | 'max_photos'
        | 'min_photos'
        | 'unknown_photo'
        | 'invalid_uri'
        | 'already_confirmed'
        | 'api_failed';
      next: DemoOrdersSnapshot;
      message?: string;
    };

export type RecordProofResult =
  | { ok: true; next: DemoOrdersSnapshot; simulation: 'proof_preview' }
  | {
      ok: false;
      reason: 'busy' | 'missing_delivery' | 'wrong_order' | 'already_uploaded' | 'not_en_route';
      next: DemoOrdersSnapshot;
      simulation: 'proof_preview';
    };

export type ReportIssueResult =
  | { ok: true; next: DemoOrdersSnapshot }
  | {
      ok: false;
      reason:
        | 'empty'
        | 'busy'
        | 'wrong_order'
        | 'not_eligible_stage'
        | 'invalid_reason'
        | 'notes_required'
        | 'duplicate'
        | 'return_in_progress'
        | 'api_failed';
      next: DemoOrdersSnapshot;
      message?: string;
    };

export type RetryDeliveryResult =
  | { ok: true; next: DemoOrdersSnapshot }
  | {
      ok: false;
      reason: 'empty' | 'busy' | 'wrong_order' | 'not_eligible' | 'return_in_progress' | 'max_retries';
      next: DemoOrdersSnapshot;
    };

export type StartReturnResult =
  | { ok: true; next: DemoOrdersSnapshot }
  | {
      ok: false;
      reason:
        | 'empty'
        | 'busy'
        | 'wrong_order'
        | 'no_issue'
        | 'not_allowed'
        | 'already_returning'
        | 'api_failed';
      next: DemoOrdersSnapshot;
      message?: string;
    };

export type AdvanceReturnResult =
  | { ok: true; next: DemoOrdersSnapshot; stage: ReturnStageLike }
  | {
      ok: false;
      reason:
        | 'empty'
        | 'busy'
        | 'wrong_order'
        | 'no_return'
        | 'invalid'
        | 'handover_required'
        | 'api_failed';
      next: DemoOrdersSnapshot;
      message?: string;
    };

export type CompleteReturnResult =
  | {
      ok: true;
      next: DemoOrdersSnapshot;
      historyEntry: DemoHistoryEntry;
      codDiscrepancyEvent?: CodDiscrepancyEvent;
    }
  | {
      ok: false;
      reason:
        | 'empty'
        | 'busy'
        | 'wrong_order'
        | 'no_return'
        | 'handover_required'
        | 'not_ready'
        | 'api_failed';
      next: DemoOrdersSnapshot;
      message?: string;
    };

export type EscalateIssueResult =
  | { ok: true; next: DemoOrdersSnapshot }
  | { ok: false; reason: 'empty' | 'busy' | 'wrong_order' | 'no_issue'; next: DemoOrdersSnapshot };

export type RecordContactResult =
  | { ok: true; next: DemoOrdersSnapshot; attempts: number }
  | {
      ok: false;
      reason:
        | 'empty'
        | 'wrong_order'
        | 'max_attempts'
        | 'not_eligible_stage'
        | 'invalid_reason'
        | 'notes_required'
        | 'duplicate';
      next: DemoOrdersSnapshot;
      message?: string;
    };

type ReturnStageLike = NonNullable<DemoActiveDelivery['returnFlow']>['stage'];

/**
 * Cold-start orders: no visible offers until store check-in.
 * Seed active delivery is restored on first check-in of a session when eligible.
 */
export function createInitialDemoOrders(): DemoOrdersSnapshot {
  return syncSnapshotDerivedFields({
    available: [],
    acceptedIds: [],
    declinedIds: [],
    expiredIds: [],
    busyOrderId: null,
    runningById: {},
    runningOrderIds: [],
    selectedOrderId: null,
    activeDelivery: null,
    history: DEMO_HISTORY_SEED.map((entry) => ({ ...entry })),
    transitionLock: false,
  });
}

function buildExcludedOrderIds(state: DemoOrdersSnapshot): Set<string> {
  const excluded = new Set([
    ...state.acceptedIds,
    ...state.declinedIds,
    ...state.expiredIds,
    ...state.runningOrderIds,
  ]);
  for (const entry of state.history) {
    if (entry.source === 'session') excluded.add(entry.id);
  }
  return excluded;
}

/** Stamp absolute offer deadlines (staggered radar windows). */
export function stampOfferDeadlines(
  orders: DemoOrderRequest[],
  now = Date.now(),
): DemoOrderRequest[] {
  return orders.map((order, index) => ({
    ...order,
    offerDeadlineAt: now + INCOMING_ORDER_ALERT_MS + index * OFFER_RADAR_STAGGER_MS,
  }));
}

/** Expire timed radar offers only — store-assigned rows are never swept. */
export function sweepExpiredOffers(
  state: DemoOrdersSnapshot,
  now = Date.now(),
): DemoOrdersSnapshot {
  const stillLive: DemoOrderRequest[] = [];
  const newlyExpired: string[] = [];

  for (const order of state.available) {
    if (order.storeAssigned) {
      stillLive.push(order);
      continue;
    }
    const deadline = order.offerDeadlineAt;
    if (deadline != null && deadline <= now) {
      newlyExpired.push(order.id);
      continue;
    }
    stillLive.push(order);
  }

  if (newlyExpired.length === 0) return state;

  const expiredIds = [...state.expiredIds];
  for (const id of newlyExpired) {
    if (!expiredIds.includes(id)) expiredIds.push(id);
  }

  return {
    ...state,
    available: stillLive,
    expiredIds,
    busyOrderId:
      state.busyOrderId && newlyExpired.includes(state.busyOrderId)
        ? null
        : state.busyOrderId,
  };
}

/** Restart / extend the radar window for one live offer (test trigger). */
export function renewOfferDeadline(
  state: DemoOrdersSnapshot,
  orderId: string,
  now = Date.now(),
): DemoOrdersSnapshot {
  let changed = false;
  const available = state.available.map((order) => {
    if (order.id !== orderId) return order;
    // Store-assigned rows never carry a timed radar deadline.
    if (order.storeAssigned) return order;
    changed = true;
    return { ...order, offerDeadlineAt: now + INCOMING_ORDER_ALERT_MS };
  });
  if (!changed) return state;
  return { ...state, available };
}

/**
 * True while any running order exists (including return-to-store).
 * Used for duty checkout / "has work in progress" — not for suppressing new accepts.
 */
export function isDriverBusyWithActiveOrder(state: DemoOrdersSnapshot): boolean {
  return state.runningOrderIds.length > 0;
}

/**
 * Build store-assigned queue for a checked-in driver.
 * DEVELOPMENT-ONLY automatic assignment — driver Accept / Decline from the UI.
 * Step 2B: offers remain available while unlimited running orders are in progress.
 */
export function buildStoreAssignedFeed(
  state: DemoOrdersSnapshot,
  now = Date.now(),
): DemoOrderRequest[] {
  const excluded = buildExcludedOrderIds(state);
  return DEMO_ORDER_REQUESTS.filter((order) => !excluded.has(order.id)).map((order) => ({
    ...order,
    status: 'Assigned' as const,
    storeAssigned: true,
    assignedAt: now,
    /** Assigned orders do not auto-expire on the radar. */
    offerDeadlineAt: undefined,
  }));
}

/**
 * Remove one running order and restore eligible offers when the collection is empty.
 * Other running orders are preserved. Selection moves to the next remaining id only
 * when the removed order was selected (single-order UI continuity).
 */
function removeRunningOrderAndRestoreOffers(
  state: DemoOrdersSnapshot,
  orderId: string,
  extras: Partial<DemoOrdersSnapshot> = {},
  now = Date.now(),
): DemoOrdersSnapshot {
  if (!state.runningById[orderId]) {
    return syncSnapshotDerivedFields({ ...state, ...extras });
  }

  const { [orderId]: _removed, ...runningById } = state.runningById;
  const runningOrderIds = state.runningOrderIds.filter((id) => id !== orderId);
  const selectedOrderId =
    state.selectedOrderId === orderId ? (runningOrderIds[0] ?? null) : state.selectedOrderId;

  const cleared = syncSnapshotDerivedFields({
    ...state,
    ...extras,
    runningById,
    runningOrderIds,
    selectedOrderId,
    transitionLock: false,
    busyOrderId: null,
  });
  return {
    ...cleared,
    available: buildStoreAssignedFeed(cleared, now),
  };
}

/** @deprecated Use removeRunningOrderAndRestoreOffers — name kept for local call sites. */
function clearActiveDeliveryAndRestoreOffers(
  state: DemoOrdersSnapshot,
  extras: Partial<DemoOrdersSnapshot> = {},
  now = Date.now(),
): DemoOrdersSnapshot {
  const orderId = state.selectedOrderId;
  if (!orderId) {
    const cleared = syncSnapshotDerivedFields({
      ...state,
      ...extras,
      transitionLock: false,
      busyOrderId: null,
    });
    return {
      ...cleared,
      available: buildStoreAssignedFeed(cleared, now),
    };
  }
  return removeRunningOrderAndRestoreOffers(state, orderId, extras, now);
}

/**
 * Checked-in: load store-assigned demo orders.
 * Does not manufacture an active delivery — driver opens an assignment (legacy accept path).
 * Prefer `beginDemoAssignmentWaiting` + delayed `introduceNextDemoAssignment` for runtime
 * local-demo check-in; this immediate feed remains for tests and manual refresh.
 */
export function activateOrderFeedOnCheckIn(
  state: DemoOrdersSnapshot,
  options?: { includeSeedActive?: boolean },
  now = Date.now(),
): DemoOrdersSnapshot {
  let next = state;
  if (
    next.runningOrderIds.length === 0 &&
    options?.includeSeedActive === true &&
    !buildExcludedOrderIds(next).has(DEMO_SEED_ACTIVE_DELIVERY.id)
  ) {
    const seed = { ...DEMO_SEED_ACTIVE_DELIVERY };
    next = syncSnapshotDerivedFields({
      ...next,
      runningById: { [seed.id]: seed },
      runningOrderIds: [seed.id],
      selectedOrderId: seed.id,
    });
  }

  return {
    ...syncSnapshotDerivedFields(next),
    available: buildStoreAssignedFeed(next, now),
    busyOrderId: null,
    transitionLock: false,
  };
}

/**
 * Runtime local-demo check-in: clear unaccepted offers and wait for delayed assignment.
 * Preserves running orders and history. Does not fabricate admin assignments.
 */
export function beginDemoAssignmentWaiting(state: DemoOrdersSnapshot): DemoOrdersSnapshot {
  return {
    ...syncSnapshotDerivedFields(state),
    available: [],
    busyOrderId: null,
    transitionLock: false,
  };
}

/** True when at least one DEMO_ORDER_REQUESTS row is still eligible to introduce. */
export function hasEligibleDemoAssignment(state: DemoOrdersSnapshot, now = Date.now()): boolean {
  return buildStoreAssignedFeed(state, now).length > 0;
}

/**
 * Introduce exactly one next local demo assignment into `available`.
 * No-ops when an offer is already visible or the pool is exhausted — prevents duplicates.
 */
export function introduceNextDemoAssignment(
  state: DemoOrdersSnapshot,
  now = Date.now(),
): {
  ok: boolean;
  order: DemoOrderRequest | null;
  next: DemoOrdersSnapshot;
} {
  if (state.available.length > 0) {
    return { ok: false, order: null, next: state };
  }
  const nextOrder = buildStoreAssignedFeed(state, now)[0] ?? null;
  if (!nextOrder) {
    return { ok: false, order: null, next: state };
  }
  return {
    ok: true,
    order: nextOrder,
    next: {
      ...state,
      available: [nextOrder],
      busyOrderId: null,
      transitionLock: false,
    },
  };
}

/**
 * Guard for the local-demo assignment timer. Keeps a single pending schedule and
 * never arms while checked out or while an offer is already in the feed.
 */
export function shouldScheduleDemoAssignment(input: {
  localDemoMode: boolean;
  isCheckedIn: boolean;
  availableCount: number;
  hasEligibleAssignment: boolean;
  timerPending: boolean;
}): boolean {
  if (!input.localDemoMode) return false;
  if (!input.isCheckedIn) return false;
  if (input.availableCount > 0) return false;
  if (!input.hasEligibleAssignment) return false;
  if (input.timerPending) return false;
  return true;
}

/**
 * Checked-out: clear outstanding unaccepted offers. History and accepted IDs stay intact.
 */
export function clearVisibleOffersOnCheckout(state: DemoOrdersSnapshot): DemoOrdersSnapshot {
  return {
    ...state,
    available: [],
    busyOrderId: null,
    transitionLock: false,
  };
}

export function getDemoOrdersOverview(state: DemoOrdersSnapshot): DemoOrdersOverview {
  const pendingDemo = Number.parseInt(DEMO_TODAY_STATS.pending, 10);
  return {
    available: state.available.length,
    acceptedToday: DEMO_ACCEPTED_TODAY_BASE + state.acceptedIds.length,
    pending: Number.isFinite(pendingDemo) ? pendingDemo : state.available.length,
    pendingLabel: DEMO_TODAY_STATS.pending,
  };
}

export function isOrderExclusive(state: DemoOrdersSnapshot, orderId: string): boolean {
  const inAvailable = state.available.some((order) => order.id === orderId);
  const inAccepted = state.acceptedIds.includes(orderId);
  return !(inAvailable && inAccepted);
}

export function getNextDeliveryStage(stage: DeliveryStage): DeliveryStage | null {
  const index = DELIVERY_STAGES.indexOf(stage);
  if (index < 0 || index >= DELIVERY_STAGES.length - 1) return null;
  return DELIVERY_STAGES[index + 1] ?? null;
}

export function canAdvanceDeliveryStage(stage: DeliveryStage): boolean {
  return getNextDeliveryStage(stage) != null;
}

/**
 * Resolve the next stage the UI would apply for an order without mutating state.
 * Mirrors advanceDeliveryStage gates so live stage POSTs send the same toStage.
 */
export function peekNextDeliveryStageForOrder(
  state: DemoOrdersSnapshot,
  orderId?: string,
):
  | { ok: true; orderId: string; toStage: DeliveryStage }
  | { ok: false; reason: Extract<AdvanceResult, { ok: false }>['reason'] } {
  const targetId = resolveMutationOrderId(state, orderId);
  if (!targetId) {
    return { ok: false, reason: 'empty' };
  }
  const active = getRunningDelivery(state, targetId);
  if (!active) {
    return { ok: false, reason: orderId ? 'wrong_order' : 'empty' };
  }
  if (state.transitionLock || state.busyOrderId != null) {
    return { ok: false, reason: 'busy' };
  }
  if (active.returnFlow) {
    return { ok: false, reason: 'invalid' };
  }
  if (active.stage === 'delivered') {
    return { ok: false, reason: 'terminal' };
  }

  let nextStage = getNextDeliveryStage(active.stage);
  if (!nextStage) {
    return { ok: false, reason: 'invalid' };
  }

  if (active.stage === 'accepted' && isPickupVerifiedPreview(active)) {
    nextStage = 'picked_up';
  }

  if (
    nextStage === 'picked_up' &&
    !isPickupVerifiedPreview(active)
  ) {
    return { ok: false, reason: 'pickup_unverified' };
  }

  // Stage API must never complete delivery — local complete path stays separate.
  if (nextStage === 'delivered') {
    return { ok: false, reason: 'invalid' };
  }

  return { ok: true, orderId: targetId, toStage: nextStage };
}

/** Merge mapped live detail fields into a running delivery (present fields only). */
export function mergeRunningDeliveryPatch(
  state: DemoOrdersSnapshot,
  orderId: string,
  patch: Partial<DemoActiveDelivery>,
): DemoOrdersSnapshot {
  const current = state.runningById[orderId];
  if (!current) return state;
  const nextDelivery: DemoActiveDelivery = { ...current };
  for (const [key, value] of Object.entries(patch) as [
    keyof DemoActiveDelivery,
    DemoActiveDelivery[keyof DemoActiveDelivery],
  ][]) {
    if (value === undefined) continue;
    (nextDelivery as Record<string, unknown>)[key as string] = value;
  }
  return syncSnapshotDerivedFields({
    ...state,
    runningById: {
      ...state.runningById,
      [orderId]: nextDelivery,
    },
  });
}

/**
 * Accept a store-assigned order into the running collection.
 * Unlimited distinct running orders — duplicate ids rejected.
 * Does not clear unrelated available offers (feed refresh may still suppress — Step 2B).
 * Kept as `acceptDemoOrder` for existing UI call sites.
 */
export function acceptDemoOrder(
  state: DemoOrdersSnapshot,
  orderId: string,
  checkedIn: boolean,
  reference?: AssignmentReference,
  allowPreviouslyAcceptedOrder = false,
  includeDemoDetails = true,
): AcceptResult {
  if (!checkedIn) {
    return { ok: false, reason: 'not_checked_in', next: state };
  }
  if (state.busyOrderId != null || state.transitionLock) {
    return { ok: false, reason: 'busy', next: state };
  }
  if (
    state.runningById[orderId] ||
    (!allowPreviouslyAcceptedOrder && state.acceptedIds.includes(orderId))
  ) {
    return { ok: false, reason: 'already_accepted', next: state };
  }
  if (state.expiredIds.includes(orderId)) {
    return { ok: false, reason: 'expired', next: state };
  }
  const order = state.available.find(
    (item) => item.id === orderId && matchesAssignmentReference(item, reference),
  );
  if (!order) {
    return { ok: false, reason: 'missing', next: state };
  }
  if (
    !order.storeAssigned &&
    order.offerDeadlineAt != null &&
    order.offerDeadlineAt <= Date.now()
  ) {
    return {
      ok: false,
      reason: 'expired',
      next: expireDemoOrder(state, orderId).next,
    };
  }

  const delivery = toActiveDeliveryFromRequest(order, includeDemoDetails);
  const next = syncSnapshotDerivedFields({
    ...state,
    /** Remove only the accepted offer — leave unrelated offers intact. */
    available: state.available.filter(
      (item) => item.id !== orderId || !matchesAssignmentReference(item, reference),
    ),
    acceptedIds: state.acceptedIds.includes(orderId)
      ? state.acceptedIds
      : [...state.acceptedIds, orderId],
    busyOrderId: orderId,
    runningById: {
      ...state.runningById,
      [orderId]: delivery,
    },
    runningOrderIds: [...state.runningOrderIds, orderId],
    /** Select the newly accepted order for single-order UI navigation. */
    selectedOrderId: orderId,
  });

  return { ok: true, next, navigateToActive: true };
}

/**
 * UI selection helper — selects an existing running order only.
 * Invalid ids leave selection unchanged (no silent fallback).
 */
export function selectRunningOrder(
  state: DemoOrdersSnapshot,
  orderId: string,
): { ok: true; next: DemoOrdersSnapshot } | { ok: false; reason: 'missing_delivery'; next: DemoOrdersSnapshot } {
  if (!state.runningById[orderId]) {
    return { ok: false, reason: 'missing_delivery', next: state };
  }
  // Same selection — return identical snapshot so React setState can bail out.
  if (state.selectedOrderId === orderId) {
    return { ok: true, next: state };
  }
  return {
    ok: true,
    next: syncSnapshotDerivedFields({
      ...state,
      selectedOrderId: orderId,
    }),
  };
}

/** Alias — store assignment model (F0). */
export function startAssignedDelivery(
  state: DemoOrdersSnapshot,
  orderId: string,
  checkedIn: boolean,
): AcceptResult {
  return acceptDemoOrder(state, orderId, checkedIn);
}

/**
 * Remove an available offer from the driver's queue (Accept/Decline flow).
 * Works for store-assigned demo orders — declined IDs stay excluded on refresh.
 */
export function declineDemoOrder(
  state: DemoOrdersSnapshot,
  orderId: string,
  reference?: AssignmentReference,
): DeclineResult {
  if (state.busyOrderId != null) {
    return { ok: false, reason: 'busy', next: state };
  }
  if (state.acceptedIds.includes(orderId)) {
    return { ok: false, reason: 'already_accepted', next: state };
  }
  if (state.expiredIds.includes(orderId)) {
    return { ok: false, reason: 'missing', next: state };
  }
  const order = state.available.find(
    (item) => item.id === orderId && matchesAssignmentReference(item, reference),
  );
  if (!order) {
    return { ok: false, reason: 'missing', next: state };
  }

  const next: DemoOrdersSnapshot = {
    ...state,
    available: state.available.filter(
      (item) => item.id !== orderId || !matchesAssignmentReference(item, reference),
    ),
    declinedIds: state.declinedIds.includes(orderId)
      ? state.declinedIds
      : [...state.declinedIds, orderId],
    busyOrderId: null,
  };

  return { ok: true, next };
}

/**
 * Radar expiry for legacy timed offers only.
 * Store-assigned orders never expire via this path.
 */
export function expireDemoOrder(state: DemoOrdersSnapshot, orderId: string): ExpireResult {
  if (state.busyOrderId === orderId) {
    return { ok: false, reason: 'busy', next: state };
  }
  if (state.acceptedIds.includes(orderId)) {
    return { ok: false, reason: 'already_accepted', next: state };
  }
  if (state.expiredIds.includes(orderId)) {
    return {
      ok: true,
      next: {
        ...state,
        available: state.available.filter((order) => order.id !== orderId),
      },
    };
  }
  const order = state.available.find((item) => item.id === orderId);
  if (!order) {
    return { ok: false, reason: 'missing', next: state };
  }
  if (order.storeAssigned) {
    return { ok: false, reason: 'missing', next: state };
  }

  const next: DemoOrdersSnapshot = {
    ...state,
    available: state.available.filter((item) => item.id !== orderId),
    expiredIds: [...state.expiredIds, orderId],
    busyOrderId: null,
  };

  return { ok: true, next };
}

/** Clears the busy lock after navigation / UI settles. */
export function clearBusyOrder(state: DemoOrdersSnapshot): DemoOrdersSnapshot {
  if (state.busyOrderId == null && !state.transitionLock) return state;
  return { ...state, busyOrderId: null, transitionLock: false };
}

/**
 * Local preview refresh while checked in.
 * Checked-out callers should leave the queue empty (no simulated polling).
 */
export function refreshDemoOrders(
  state: DemoOrdersSnapshot,
  checkedIn = true,
  now = Date.now(),
): DemoOrdersSnapshot {
  if (!checkedIn) {
    return clearVisibleOffersOnCheckout(state);
  }
  return {
    ...state,
    available: buildStoreAssignedFeed(state, now),
    busyOrderId: null,
  };
}

export function getLatestAcceptedId(state: DemoOrdersSnapshot): string | null {
  if (state.acceptedIds.length === 0) return null;
  return state.acceptedIds[state.acceptedIds.length - 1] ?? null;
}

/**
 * Advance one running delivery one valid stage forward.
 * `orderId` targets an explicit running order; omitted → current selection (UI compat).
 * Works offline — finishing an accepted trip does not require online status.
 * Blocked while a return-to-store flow is active on that order.
 */
export function advanceDeliveryStage(
  state: DemoOrdersSnapshot,
  orderId?: string,
): AdvanceResult {
  const targetId = resolveMutationOrderId(state, orderId);
  if (!targetId) {
    return { ok: false, reason: 'empty', next: state };
  }
  const active = getRunningDelivery(state, targetId);
  if (!active) {
    return {
      ok: false,
      reason: orderId ? 'wrong_order' : 'empty',
      next: state,
    };
  }
  if (state.transitionLock || state.busyOrderId != null) {
    return { ok: false, reason: 'busy', next: state };
  }
  if (active.returnFlow) {
    return { ok: false, reason: 'invalid', next: state };
  }
  if (active.stage === 'delivered') {
    return { ok: false, reason: 'terminal', next: state };
  }

  let nextStage = getNextDeliveryStage(active.stage);
  if (!nextStage) {
    return { ok: false, reason: 'invalid', next: state };
  }

  // Legacy accepted stage: skip redundant "arrived at store" and jump to picked_up
  // when Confirm Pickup runs after QR / 4-digit verification.
  if (active.stage === 'accepted' && isPickupVerifiedPreview(active)) {
    nextStage = 'picked_up';
  }

  /** Pickup confirm requires order QR / 4-digit code verification (DEVELOPMENT-ONLY). */
  if (
    (active.stage === 'arrived_pickup' || active.stage === 'accepted') &&
    nextStage === 'picked_up' &&
    !isPickupVerifiedPreview(active)
  ) {
    return { ok: false, reason: 'pickup_unverified', next: state };
  }

  // Unverified accepted orders cannot advance via the old store-arrival step.
  if (active.stage === 'accepted' && nextStage === 'arrived_pickup') {
    return { ok: false, reason: 'pickup_unverified', next: state };
  }

  // Delivered is only reachable via completeActiveDelivery (payment + proof gates).
  if (nextStage === 'delivered') {
    return { ok: false, reason: 'invalid', next: state };
  }

  const next = upsertRunningDelivery(
    state,
    { ...active, stage: nextStage },
    { transitionLock: true },
  );

  return { ok: true, next, stage: nextStage };
}

/**
 * Complete a customer handoff delivery: move to history and remove only that running order.
 * Requires arrived_customer + pickup verification + piece review + proof.
 * COD orders also require cash-collected confirmation and a collect amount.
 * Never completes while return-to-store is required or in progress.
 */
export function completeActiveDelivery(
  state: DemoOrdersSnapshot,
  timeLabel: string,
  options?: {
    /** Explicit running order to complete — defaults to current selection. */
    orderId?: string;
    /**
     * How the customer payable was settled.
     * Defaults: COD → cash (legacy), Prepaid → prepaid.
     */
    paymentMode?: CustomerPaymentMode;
    /** Required when paymentMode is cash for COD. */
    cashCollectedConfirmed?: boolean;
    /**
     * Required when paymentMode is demo_scan_pay — explicit simulated success only.
     * Showing a demo QR alone must never set this.
     */
    demoScanPayConfirmed?: boolean;
    /**
     * DEVELOPMENT-ONLY — must be true after simulated proof photo upload,
     * or delivery.previewProofUploaded / proofPhotoConfirmed must already be set.
     */
    proofPhotoVerified?: boolean;
    /** Optional clock for tests / period filters. */
    now?: number;
  },
): CompleteResult {
  const explicitId =
    options?.orderId != null && options.orderId !== '' ? options.orderId : null;
  const targetId = resolveMutationOrderId(state, options?.orderId);
  if (!targetId) {
    return { ok: false, reason: 'empty', next: state };
  }
  if (
    explicitId &&
    !getRunningDelivery(state, explicitId) &&
    !state.history.some((entry) => entry.id === explicitId && entry.source === 'session')
  ) {
    return { ok: false, reason: 'wrong_order', next: state };
  }
  if (state.history.some((entry) => entry.id === targetId && entry.source === 'session')) {
    return { ok: false, reason: 'already_completed', next: state };
  }
  const active = getRunningDelivery(state, targetId);
  if (!active) {
    return {
      ok: false,
      reason: explicitId ? 'wrong_order' : 'empty',
      next: state,
    };
  }
  if (state.transitionLock || state.busyOrderId != null) {
    return { ok: false, reason: 'busy', next: state };
  }
  if (!active.payment) {
    return {
      ok: false,
      reason: 'payment_mode_required',
      next: state,
      message: 'Payment type is unavailable for this order.',
    };
  }

  const readiness = evaluateDeliveryCompletionReadiness(active, {
    busy: false,
    proofPhotoVerified: options?.proofPhotoVerified === true,
  });
  if (!readiness.ok) {
    const code = readiness.blockers[0]?.code;
    if (code === 'wrong_stage') {
      return { ok: false, reason: 'not_en_route', next: state };
    }
    if (code === 'pickup_unverified') {
      return { ok: false, reason: 'pickup_unverified', next: state };
    }
    if (code === 'piece_review_required') {
      return { ok: false, reason: 'piece_review_required', next: state };
    }
    if (code === 'payment_required') {
      return { ok: false, reason: 'payment_required', next: state };
    }
    if (code === 'proof_required') {
      return { ok: false, reason: 'proof_required', next: state };
    }
    if (code === 'delivery_otp_required') {
      return { ok: false, reason: 'delivery_otp_required', next: state };
    }
    if (code === 'no_accepted_items') {
      return { ok: false, reason: 'all_items_rejected', next: state };
    }
    if (code === 'pricing_unresolved') {
      return { ok: false, reason: 'pricing_unresolved', next: state };
    }
    if (code === 'return_pending') {
      return { ok: false, reason: 'return_in_progress', next: state };
    }
    if (code === 'return_required') {
      return { ok: false, reason: 'return_required', next: state };
    }
    return { ok: false, reason: 'not_en_route', next: state };
  }

  const bill = active.billSnapshot;
  if (bill?.status === 'all_rejected') {
    return { ok: false, reason: 'all_items_rejected', next: state };
  }
  if (
    bill?.hasRejections &&
    bill.status === 'unresolved' &&
    active.payment === 'COD'
  ) {
    return { ok: false, reason: 'pricing_unresolved', next: state };
  }

  const originalCollect = bill?.originalCollectAmount ?? active.collectAmount;
  const collectDisplay = resolveCollectDisplayLabel(bill, originalCollect);
  const resolvedCollectLabel = collectDisplay.verifiedPayable
    ? collectDisplay.label ?? undefined
    : undefined;

  const stored = active.customerPaymentRecord;
  const paymentMode: CustomerPaymentMode =
    options?.paymentMode ??
    stored?.mode ??
    (active.payment === 'COD' ? 'cash' : 'prepaid');
  // Explicit false/true flags override stored Confirm Payment; omit flag to reuse stored.
  const cashCollectedConfirmed =
    options?.cashCollectedConfirmed === true ||
    (options?.cashCollectedConfirmed !== false &&
      stored?.mode === 'cash' &&
      stored.writesCodLedger === true);
  const demoScanPayConfirmed =
    options?.demoScanPayConfirmed === true ||
    (options?.demoScanPayConfirmed !== false &&
      stored?.mode === 'demo_scan_pay' &&
      stored.demoScanPayStatus === 'simulated_success');

  if (active.payment === 'Prepaid') {
    if (paymentMode !== 'prepaid') {
      return { ok: false, reason: 'payment_mode_required', next: state };
    }
  } else {
    // COD
    if (!resolvedCollectLabel) {
      return {
        ok: false,
        reason: bill?.hasRejections ? 'pricing_unresolved' : 'cod_missing',
        next: state,
      };
    }
    if (paymentMode !== 'cash' && paymentMode !== 'demo_scan_pay') {
      return { ok: false, reason: 'payment_mode_required', next: state };
    }
    if (paymentMode === 'cash' && !cashCollectedConfirmed) {
      return { ok: false, reason: 'cod_not_confirmed', next: state };
    }
    if (paymentMode === 'demo_scan_pay' && !demoScanPayConfirmed) {
      return { ok: false, reason: 'demo_payment_not_confirmed', next: state };
    }
  }

  const completedAt = options?.now ?? Date.now();
  const paymentLabel =
    paymentMode === 'cash'
      ? 'Cash on delivery'
      : paymentMode === 'demo_scan_pay'
        ? 'Demo Scan & Pay (simulated)'
        : 'Online';

  const historyEntry: DemoHistoryEntry = {
    id: active.id,
    payment: paymentLabel,
    total:
      active.payment === 'COD' && resolvedCollectLabel
        ? resolvedCollectLabel
        : active.payout ?? '—',
    status: 'completed',
    time: timeLabel,
    source: 'session',
    destination: active.dropoff,
    earningsCredited: true,
    codReconciliationNeeded: false,
    prepaidReconciliationNeeded: Boolean(bill?.prepaidReconciliationNeeded),
    originalCollectAmount:
      active.payment === 'COD' && bill?.hasRejections ? originalCollect : undefined,
    paymentMode,
    demoPaymentSimulated: paymentMode === 'demo_scan_pay' ? true : undefined,
    payout: active.payout,
    completedAt,
  };

  const next = removeRunningOrderAndRestoreOffers(
    state,
    active.id,
    {
      history: [historyEntry, ...state.history.filter((entry) => entry.id !== active.id)],
    },
    completedAt,
  );

  // Cash only — never write COD ledger for demo Scan & Pay or prepaid.
  const codCollectionEvent: CodCollectionEvent | undefined =
    paymentMode === 'cash' &&
    active.payment === 'COD' &&
    resolvedCollectLabel &&
    cashCollectedConfirmed
      ? {
          orderId: active.id,
          collectAmount: resolvedCollectLabel,
          driverPayout: active.payout,
          storeName: active.pickup ?? 'Unavailable',
          storeAddress: active.pickupAddress ?? 'Unavailable',
        }
      : undefined;

  return { ok: true, next, historyEntry, codCollectionEvent };
}

/**
 * Report a delivery issue against the exact active order.
 * Does not complete, fail, or return the order by itself.
 */
export function reportDeliveryIssue(
  state: DemoOrdersSnapshot,
  input: {
    orderId: string;
    reason: DeliveryIssueReason;
    notes?: string;
    /** Cash already recorded before failure — flags reconciliation only. */
    codCashRecorded?: boolean;
  },
): ReportIssueResult {
  if (state.transitionLock || state.busyOrderId != null) {
    return { ok: false, reason: 'busy', next: state };
  }
  const active = getRunningDelivery(state, input.orderId);
  if (!active) {
    return { ok: false, reason: state.runningOrderIds.length ? 'wrong_order' : 'empty', next: state };
  }
  if (active.returnFlow) {
    return { ok: false, reason: 'return_in_progress', next: state };
  }
  if (
    active.stage !== 'en_route' &&
    active.stage !== 'picked_up' &&
    active.stage !== 'arrived_customer'
  ) {
    return { ok: false, reason: 'not_eligible_stage', next: state };
  }
  if (active.issue && active.issue.orderId === active.id) {
    return { ok: false, reason: 'duplicate', next: state };
  }

  const notesCheck = validateIssueNotes(input.reason, input.notes ?? '');
  if (!notesCheck.ok) {
    return {
      ok: false,
      reason: 'notes_required',
      next: state,
      message: notesCheck.message,
    };
  }

  const issue = createIssueRecord({
    orderId: active.id,
    reason: input.reason,
    notes: input.notes ?? '',
  });

  const codCashRecorded = Boolean(input.codCashRecorded) || Boolean(active.codCashRecorded);
  const next = upsertRunningDelivery(state, {
    ...active,
    issue,
    codCashRecorded,
    codReconciliationNeeded:
      codCashRecorded && active.payment === 'COD' ? true : active.codReconciliationNeeded,
  });

  return { ok: true, next };
}

/** Retry an eligible failed attempt — stays running; pickup / piece / proof preserved. */
export function retryActiveDelivery(
  state: DemoOrdersSnapshot,
  orderId: string,
): RetryDeliveryResult {
  if (state.transitionLock || state.busyOrderId != null) {
    return { ok: false, reason: 'busy', next: state };
  }
  const active = getRunningDelivery(state, orderId);
  if (!active) {
    return { ok: false, reason: state.runningOrderIds.length ? 'wrong_order' : 'empty', next: state };
  }
  if (active.returnFlow) {
    return { ok: false, reason: 'return_in_progress', next: state };
  }
  if (!active.issue) {
    return { ok: false, reason: 'not_eligible', next: state };
  }
  const retryCount = active.retryCount ?? 0;
  if (!isRetryEligible(active.issue, retryCount)) {
    return {
      ok: false,
      reason: retryCount >= 2 ? 'max_retries' : 'not_eligible',
      next: state,
    };
  }

  const next = upsertRunningDelivery(state, {
    ...active,
    stage: 'en_route',
    retryCount: retryCount + 1,
    issue: {
      ...active.issue,
      status: 'retry_eligible',
    },
    returnFlow: null,
  });

  return { ok: true, next };
}

export function startReturnToStore(
  state: DemoOrdersSnapshot,
  orderId: string,
): StartReturnResult {
  if (state.transitionLock || state.busyOrderId != null) {
    return { ok: false, reason: 'busy', next: state };
  }
  const active = getRunningDelivery(state, orderId);
  if (!active) {
    return { ok: false, reason: state.runningOrderIds.length ? 'wrong_order' : 'empty', next: state };
  }
  if (!active.issue) {
    return { ok: false, reason: 'no_issue', next: state };
  }
  if (active.returnFlow) {
    return { ok: false, reason: 'already_returning', next: state };
  }
  const retryCount = active.retryCount ?? 0;
  if (!canStartReturn(active.issue, retryCount)) {
    return { ok: false, reason: 'not_allowed', next: state };
  }

  const next = upsertRunningDelivery(
    state,
    {
      ...active,
      returnFlow: createReturnFlow(active.id, active.issue.reason),
      issue: {
        ...active.issue,
        status: 'returning',
      },
      codReconciliationNeeded:
        active.payment === 'COD' && active.codCashRecorded
          ? true
          : active.codReconciliationNeeded,
    },
    { transitionLock: true },
  );

  return { ok: true, next };
}

export function advanceReturnStage(state: DemoOrdersSnapshot, orderId: string): AdvanceReturnResult {
  if (state.transitionLock || state.busyOrderId != null) {
    return { ok: false, reason: 'busy', next: state };
  }
  const active = getRunningDelivery(state, orderId);
  if (!active) {
    return { ok: false, reason: state.runningOrderIds.length ? 'wrong_order' : 'empty', next: state };
  }
  if (!active.returnFlow) {
    return { ok: false, reason: 'no_return', next: state };
  }
  if (active.returnFlow.stage === 'handover_pending') {
    return { ok: false, reason: 'handover_required', next: state };
  }

  const nextStage = getNextReturnStage(active.returnFlow.stage);
  if (!nextStage || nextStage === 'return_completed') {
    return { ok: false, reason: 'invalid', next: state };
  }

  const next = upsertRunningDelivery(
    state,
    {
      ...active,
      returnFlow: {
        ...active.returnFlow,
        stage: nextStage,
      },
    },
    { transitionLock: true },
  );

  return { ok: true, next, stage: nextStage };
}

/**
 * Finalize return only after explicit store handover confirmation.
 * Writes Returned history — never Delivered — and removes only that running order.
 */
export function completeReturnToStore(
  state: DemoOrdersSnapshot,
  timeLabel: string,
  options: { orderId: string; handoverConfirmed: boolean },
): CompleteReturnResult {
  if (state.transitionLock || state.busyOrderId != null) {
    return { ok: false, reason: 'busy', next: state };
  }
  const active = getRunningDelivery(state, options.orderId);
  if (!active) {
    return { ok: false, reason: state.runningOrderIds.length ? 'wrong_order' : 'empty', next: state };
  }
  if (!active.returnFlow || !active.issue) {
    return { ok: false, reason: 'no_return', next: state };
  }
  if (
    active.returnFlow.stage !== 'arrived_at_store' &&
    active.returnFlow.stage !== 'handover_pending'
  ) {
    return { ok: false, reason: 'not_ready', next: state };
  }
  if (!options.handoverConfirmed) {
    return { ok: false, reason: 'handover_required', next: state };
  }

  const needsReconcile = Boolean(
    active.codReconciliationNeeded || (active.payment === 'COD' && active.codCashRecorded),
  );

  const historyEntry: DemoHistoryEntry = {
    id: active.id,
    payment:
      active.payment == null
        ? 'Unavailable'
        : active.payment === 'COD'
          ? 'Cash on delivery'
          : 'Online',
    total: active.payout ?? '—',
    status: 'returned',
    time: timeLabel,
    source: 'session',
    destination: active.dropoff,
    issueReason: issueReasonLabel(active.issue.reason),
    earningsCredited: false,
    codReconciliationNeeded: needsReconcile,
  };

  const next = removeRunningOrderAndRestoreOffers(state, active.id, {
    history: [historyEntry, ...state.history.filter((entry) => entry.id !== active.id)],
  });

  const codDiscrepancyEvent: CodDiscrepancyEvent | undefined =
    needsReconcile && active.collectAmount
      ? {
          orderId: active.id,
          amount: active.collectAmount,
          storeName: active.pickup ?? 'Unavailable',
          note: 'Cash recorded before return — pending reconciliation (not a settled collection).',
        }
      : undefined;

  return { ok: true, next, historyEntry, codDiscrepancyEvent };
}

/**
 * Mark unresolved failed delivery into history without inventing a successful delivery.
 * Only when return is not required / already impossible — prefer return path when required.
 */
export function markDeliveryFailed(
  state: DemoOrdersSnapshot,
  timeLabel: string,
  orderId: string,
): CompleteReturnResult {
  if (state.transitionLock || state.busyOrderId != null) {
    return { ok: false, reason: 'busy', next: state };
  }
  const active = getRunningDelivery(state, orderId);
  if (!active) {
    return { ok: false, reason: state.runningOrderIds.length ? 'wrong_order' : 'empty', next: state };
  }
  if (!active.issue) {
    return { ok: false, reason: 'no_return', next: state };
  }
  if (active.returnFlow) {
    return { ok: false, reason: 'not_ready', next: state };
  }
  if (isReturnRequired(active.issue, active.retryCount ?? 0)) {
    return { ok: false, reason: 'handover_required', next: state };
  }

  const needsReconcile = Boolean(
    active.codReconciliationNeeded || (active.payment === 'COD' && active.codCashRecorded),
  );

  const historyEntry: DemoHistoryEntry = {
    id: active.id,
    payment:
      active.payment == null
        ? 'Unavailable'
        : active.payment === 'COD'
          ? 'Cash on delivery'
          : 'Online',
    total: active.payout ?? '—',
    status: 'failed',
    time: timeLabel,
    source: 'session',
    destination: active.dropoff,
    issueReason: issueReasonLabel(active.issue.reason),
    earningsCredited: false,
    codReconciliationNeeded: needsReconcile,
  };

  const next = removeRunningOrderAndRestoreOffers(state, active.id, {
    history: [historyEntry, ...state.history.filter((entry) => entry.id !== active.id)],
  });

  const codDiscrepancyEvent: CodDiscrepancyEvent | undefined =
    needsReconcile && active.collectAmount
      ? {
          orderId: active.id,
          amount: active.collectAmount,
          storeName: active.pickup ?? 'Unavailable',
          note: 'Cash recorded before failed delivery — pending reconciliation.',
        }
      : undefined;

  return { ok: true, next, historyEntry, codDiscrepancyEvent };
}

export function escalateDeliveryIssue(
  state: DemoOrdersSnapshot,
  orderId: string,
): EscalateIssueResult {
  if (state.transitionLock || state.busyOrderId != null) {
    return { ok: false, reason: 'busy', next: state };
  }
  const active = getRunningDelivery(state, orderId);
  if (!active) {
    return { ok: false, reason: state.runningOrderIds.length ? 'wrong_order' : 'empty', next: state };
  }
  if (!active.issue) {
    return { ok: false, reason: 'no_issue', next: state };
  }

  const next = upsertRunningDelivery(state, {
    ...active,
    issue: {
      ...active.issue,
      escalated: true,
      status: active.issue.status === 'returning' ? 'returning' : 'escalated',
    },
  });

  return { ok: true, next };
}

/** Record a local contact attempt after the dialer opens (not call success). */
export function recordCustomerContactAttempt(
  state: DemoOrdersSnapshot,
  input: {
    orderId: string;
    reason: CustomerCallReason;
    notes?: string;
    /** Injected for tests — defaults to Date.now(). */
    now?: number;
  },
): RecordContactResult {
  const active = getRunningDelivery(state, input.orderId);
  if (!active) {
    return {
      ok: false,
      reason: state.runningOrderIds.length ? 'wrong_order' : 'empty',
      next: state,
    };
  }
  if (!canRevealCustomerDeliveryDetails(active)) {
    return { ok: false, reason: 'not_eligible_stage', next: state };
  }
  if (!isCustomerCallReason(input.reason)) {
    return { ok: false, reason: 'invalid_reason', next: state };
  }
  const notesCheck = validateCustomerCallNotes(input.reason, input.notes ?? '');
  if (!notesCheck.ok) {
    return {
      ok: false,
      reason: 'notes_required',
      next: state,
      message: notesCheck.message,
    };
  }

  const attempts = active.contactAttempts ?? 0;
  if (attempts >= MAX_CONTACT_ATTEMPTS) {
    return { ok: false, reason: 'max_attempts', next: state };
  }

  const now = input.now ?? Date.now();
  const notes = (input.notes ?? '').trim();
  const history = active.contactHistory ?? [];
  const last = history[history.length - 1];
  // Guard rapid double-submit of the same reason before dialer settles.
  if (
    last &&
    last.reason === input.reason &&
    last.notes === notes &&
    now - last.attemptedAt < 1500
  ) {
    return { ok: false, reason: 'duplicate', next: state };
  }

  const nextAttempts = attempts + 1;
  return {
    ok: true,
    attempts: nextAttempts,
    next: upsertRunningDelivery(state, {
      ...active,
      contactAttempts: nextAttempts,
      contactHistory: [
        ...history,
        {
          orderId: active.id,
          reason: input.reason,
          notes,
          attemptedAt: now,
        },
      ],
    }),
  };
}

export function countCompletedDeliveries(state: DemoOrdersSnapshot): number {
  return state.history.filter((entry) => entry.status === 'completed').length;
}

export function countFailedOrReturned(state: DemoOrdersSnapshot): number {
  return state.history.filter(
    (entry) => entry.status === 'failed' || entry.status === 'returned',
  ).length;
}

export function requiresReturnResolution(delivery: DemoActiveDelivery | null): boolean {
  if (!delivery?.issue) return false;
  return (
    Boolean(delivery.returnFlow) ||
    isReturnRequired(delivery.issue, delivery.retryCount ?? 0) ||
    getIssuePolicy(delivery.issue.reason).returnRequired
  );
}

/** Test/helper: clear selected (or all) running orders without completing (no history). */
export function clearActiveDelivery(state: DemoOrdersSnapshot): DemoOrdersSnapshot {
  if (state.runningOrderIds.length === 0) return state;
  if (state.selectedOrderId) {
    return removeRunningOrderAndRestoreOffers(state, state.selectedOrderId);
  }
  return clearActiveDeliveryAndRestoreOffers(state);
}

/** Test helper: clear every running order without inventing history. */
export function clearAllRunningDeliveries(state: DemoOrdersSnapshot): DemoOrdersSnapshot {
  if (state.runningOrderIds.length === 0) return state;
  const cleared = syncSnapshotDerivedFields({
    ...state,
    runningById: {},
    runningOrderIds: [],
    selectedOrderId: null,
    transitionLock: false,
    busyOrderId: null,
  });
  return {
    ...cleared,
    available: buildStoreAssignedFeed(cleared),
  };
}

export function getSessionCompletedHistory(state: DemoOrdersSnapshot): DemoHistoryEntry[] {
  return state.history.filter((entry) => entry.source === 'session' && entry.status === 'completed');
}

export function hasActiveDelivery(state: DemoOrdersSnapshot): boolean {
  return isDriverBusyWithActiveOrder(state);
}

/**
 * Ensure a piece-review draft exists for a running order (defaults to ordered qty).
 * Bound to `orderId` — rejects cross-order writes.
 */
export function ensurePieceReviewDraft(
  state: DemoOrdersSnapshot,
  orderId: string,
): PieceReviewResult {
  if (state.transitionLock || state.busyOrderId != null) {
    return { ok: false, reason: 'busy', next: state };
  }
  const active = getRunningDelivery(state, orderId);
  if (!active) {
    return {
      ok: false,
      reason: state.runningOrderIds.length ? 'wrong_order' : 'missing_delivery',
      next: state,
    };
  }
  if (active.stage !== 'arrived_customer') {
    return { ok: false, reason: 'not_at_customer', next: state };
  }
  if (!active.payment) {
    return {
      ok: false,
      reason: 'incomplete_draft',
      next: state,
      message: 'Payment type is unavailable for this order.',
    };
  }

  const items =
    active.items?.length
      ? active.items
      : LIVE_DRIVER_API_ENABLED
        ? []
        : (getAssignedOrderDetails(orderId)?.items.map((item) => ({ ...item })) ?? []);
  if (items.length === 0) {
    return { ok: false, reason: 'incomplete_draft', next: state };
  }

  if (active.pieceReviewDraft && Object.keys(active.pieceReviewDraft).length > 0) {
    if (active.items?.length) {
      return { ok: true, next: state };
    }
    return {
      ok: true,
      next: upsertRunningDelivery(state, { ...active, items }),
    };
  }

  const draft: Record<string, number> = {};
  for (const item of items) {
    draft[item.id] = active.pieceReviewConfirmed ? item.consentedQty : item.qty;
  }

  return {
    ok: true,
    next: upsertRunningDelivery(state, {
      ...active,
      items,
      pieceReviewDraft: draft,
    }),
  };
}

/** Update one line's delivered qty in a running order draft (0…ordered). */
export function setPieceReviewItemQty(
  state: DemoOrdersSnapshot,
  orderId: string,
  itemId: string,
  qty: number,
): PieceReviewResult {
  const ensured = ensurePieceReviewDraft(state, orderId);
  if (!ensured.ok) return ensured;
  state = ensured.next;
  const active = getRunningDelivery(state, orderId)!;
  if (!active.payment) {
    return {
      ok: false,
      reason: 'incomplete_draft',
      next: state,
      message: 'Payment type is unavailable for this order.',
    };
  }
  const items = active.items ?? [];
  const item = items.find((row) => row.id === itemId);
  if (!item) {
    return { ok: false, reason: 'unknown_item', next: state };
  }
  if (!Number.isFinite(qty) || qty < 0 || qty > item.qty || !Number.isInteger(qty)) {
    return { ok: false, reason: 'invalid_qty', next: state };
  }

  const nextRejections = { ...(active.pieceRejectionDraft ?? {}) };
  if (rejectedQuantity(item.qty, qty) === 0) {
    delete nextRejections[itemId];
  }

  return {
    ok: true,
    next: upsertRunningDelivery(state, {
      ...active,
      pieceReviewConfirmed: false,
      billSnapshot: undefined,
      pieceReviewDraft: {
        ...(active.pieceReviewDraft ?? {}),
        [itemId]: qty,
      },
      pieceRejectionDraft: nextRejections,
    }),
  };
}

/** Record / clear a rejection reason for a line with rejected quantity. */
export function setPieceRejectionReason(
  state: DemoOrdersSnapshot,
  orderId: string,
  itemId: string,
  input: { reason: ItemRejectionReason; notes?: string } | null,
): PieceReviewResult {
  const ensured = ensurePieceReviewDraft(state, orderId);
  if (!ensured.ok) return ensured;
  state = ensured.next;
  const active = getRunningDelivery(state, orderId)!;
  if (!active.payment) {
    return {
      ok: false,
      reason: 'incomplete_draft',
      next: state,
      message: 'Payment type is unavailable for this order.',
    };
  }
  const items = active.items ?? [];
  const item = items.find((row) => row.id === itemId);
  if (!item) {
    return { ok: false, reason: 'unknown_item', next: state };
  }

  const accepted = active.pieceReviewDraft?.[itemId] ?? item.qty;
  const rejected = rejectedQuantity(item.qty, accepted);
  const nextRejections = { ...(active.pieceRejectionDraft ?? {}) };

  if (input == null || rejected === 0) {
    delete nextRejections[itemId];
    return {
      ok: true,
      next: upsertRunningDelivery(state, {
        ...active,
        pieceReviewConfirmed: false,
        billSnapshot: undefined,
        pieceRejectionDraft: nextRejections,
      }),
    };
  }

  if (!isItemRejectionReason(input.reason)) {
    return { ok: false, reason: 'rejection_reason_required', next: state };
  }
  const notesCheck = validateItemRejectionNotes(input.reason, input.notes ?? '');
  if (!notesCheck.ok) {
    return {
      ok: false,
      reason: 'rejection_notes_required',
      next: state,
      message: notesCheck.message,
    };
  }

  nextRejections[itemId] = {
    reason: input.reason,
    notes: (input.notes ?? '').trim(),
  };

  return {
    ok: true,
    next: upsertRunningDelivery(state, {
      ...active,
      pieceReviewConfirmed: false,
      billSnapshot: undefined,
      pieceRejectionDraft: nextRejections,
    }),
  };
}

/**
 * Confirm piece review for a running order — writes consentedQty, keeps driver on
 * arrived_customer for the next Confirm Payment step (not completed).
 */
export function confirmPieceReview(
  state: DemoOrdersSnapshot,
  orderId: string,
): PieceReviewResult {
  const ensured = ensurePieceReviewDraft(state, orderId);
  if (!ensured.ok) return ensured;
  state = ensured.next;
  const active = getRunningDelivery(state, orderId)!;
  if (!active.payment) {
    return {
      ok: false,
      reason: 'incomplete_draft',
      next: state,
      message: 'Payment type is unavailable for this order.',
    };
  }
  const items = active.items ?? [];
  const draft = active.pieceReviewDraft ?? {};
  const rejections = active.pieceRejectionDraft ?? {};

  for (const item of items) {
    const value = draft[item.id];
    if (typeof value !== 'number' || value < 0 || value > item.qty || !Number.isInteger(value)) {
      return { ok: false, reason: 'incomplete_draft', next: state };
    }
    const rejected = rejectedQuantity(item.qty, value);
    if (rejected > 0) {
      const entry = rejections[item.id];
      if (!entry || !isItemRejectionReason(entry.reason)) {
        return {
          ok: false,
          reason: 'rejection_reason_required',
          next: state,
          message: `Select a rejection reason for ${item.name}.`,
        };
      }
      const notesCheck = validateItemRejectionNotes(entry.reason, entry.notes ?? '');
      if (!notesCheck.ok) {
        return {
          ok: false,
          reason: 'rejection_notes_required',
          next: state,
          message: notesCheck.message,
        };
      }
    }
  }

  const nextItems = items.map((item) => ({
    ...item,
    // Keep original qty immutable; consentedQty is the accepted quantity.
    consentedQty: draft[item.id]!,
  }));

  const billSnapshot = calculateOrderBill({
    lines: nextItems.map((item) => ({
      id: item.id,
      orderedQuantity: item.qty,
      acceptedQuantity: draft[item.id]!,
      unitPricePaise: item.unitPricePaise,
    })),
    extras: active.pricingExtras,
    payment: active.payment,
    originalCollectAmount: active.collectAmount,
    originalBillPaise: active.originalBillPaise,
  });

  return {
    ok: true,
    next: upsertRunningDelivery(state, {
      ...active,
      items: nextItems,
      pieceReviewDraft: { ...draft },
      pieceRejectionDraft: { ...rejections },
      billSnapshot,
      pieceReviewConfirmed: true,
    }),
  };
}

/**
 * Confirm customer payment for a running order after item review.
 * Does not complete delivery, write COD ledger, or credit earnings.
 */
export function confirmCustomerPayment(
  state: DemoOrdersSnapshot,
  orderId: string,
  options: {
    paymentMode: CustomerPaymentMode;
    cashCollectedConfirmed?: boolean;
    demoScanPayConfirmed?: boolean;
    now?: number;
  },
): PaymentConfirmResult {
  if (state.transitionLock || state.busyOrderId != null) {
    return { ok: false, reason: 'busy', next: state };
  }
  const active = getRunningDelivery(state, orderId);
  if (!active) {
    return {
      ok: false,
      reason: state.runningOrderIds.length ? 'wrong_order' : 'missing_delivery',
      next: state,
    };
  }
  if (active.stage !== 'arrived_customer') {
    return { ok: false, reason: 'not_at_customer', next: state };
  }
  if (!active.pieceReviewConfirmed) {
    return { ok: false, reason: 'piece_review_required', next: state };
  }
  if (!active.payment) {
    return {
      ok: false,
      reason: 'payment_mode_required',
      next: state,
      message: 'Payment type is unavailable for this order.',
    };
  }
  if (active.customerPaymentConfirmed) {
    return { ok: false, reason: 'already_confirmed', next: state };
  }

  const bill = active.billSnapshot;
  if (bill?.status === 'all_rejected') {
    return { ok: false, reason: 'all_items_rejected', next: state };
  }
  const acceptedCount = (active.items ?? []).reduce(
    (sum, item) => sum + Math.max(0, Math.trunc(item.consentedQty)),
    0,
  );
  if ((active.items?.length ?? 0) > 0 && acceptedCount <= 0) {
    return { ok: false, reason: 'no_accepted_items', next: state };
  }
  const originalCollect = bill?.originalCollectAmount ?? active.collectAmount;
  const display = resolveCollectDisplayLabel(bill, originalCollect);
  const resolvedCollectLabel = display.verifiedPayable ? display.label : undefined;
  const resolvedAmountPaise =
    bill?.finalPayablePaise != null && display.verifiedPayable
      ? bill.finalPayablePaise
      : undefined;

  // COD with rejections requires a verified adjusted payable.
  if (
    active.payment === 'COD' &&
    bill?.hasRejections &&
    (!display.verifiedPayable || bill.status === 'unresolved')
  ) {
    return { ok: false, reason: 'pricing_unresolved', next: state };
  }

  const paymentMode = options.paymentMode;
  const now = options.now ?? Date.now();

  if (active.payment === 'Prepaid') {
    if (paymentMode !== 'prepaid') {
      return { ok: false, reason: 'payment_mode_required', next: state };
    }
    // Adjusted prepaid (rejections) requires a verified payable — never invent refunds.
    if (
      bill?.hasRejections &&
      (bill.status === 'unresolved' || !display.verifiedPayable || !resolvedCollectLabel)
    ) {
      return { ok: false, reason: 'pricing_unresolved', next: state };
    }
    const prepaidLabel =
      resolvedCollectLabel ??
      (typeof active.originalBillPaise === 'number'
        ? formatPaise(active.originalBillPaise)
        : 'Already paid');
    const record: CustomerPaymentRecord = {
      orderId: active.id,
      mode: 'prepaid',
      amountLabel: prepaidLabel,
      amountPaise: resolvedAmountPaise ?? active.originalBillPaise,
      writesCodLedger: false,
      recordedAt: now,
    };
    return {
      ok: true,
      record,
      next: upsertRunningDelivery(state, {
        ...active,
        customerPaymentConfirmed: true,
        customerPaymentRecord: record,
      }),
    };
  }

  if (!resolvedCollectLabel) {
    return {
      ok: false,
      reason: bill?.hasRejections ? 'pricing_unresolved' : 'cod_missing',
      next: state,
    };
  }
  if (paymentMode !== 'cash' && paymentMode !== 'demo_scan_pay') {
    return { ok: false, reason: 'payment_mode_required', next: state };
  }
  if (paymentMode === 'cash' && !options.cashCollectedConfirmed) {
    return { ok: false, reason: 'cod_not_confirmed', next: state };
  }
  if (paymentMode === 'demo_scan_pay' && !options.demoScanPayConfirmed) {
    return { ok: false, reason: 'demo_payment_not_confirmed', next: state };
  }

  const record: CustomerPaymentRecord = {
    orderId: active.id,
    mode: paymentMode,
    amountLabel: resolvedCollectLabel,
    amountPaise: resolvedAmountPaise,
    writesCodLedger: paymentMode === 'cash',
    demoScanPayStatus:
      paymentMode === 'demo_scan_pay' ? 'simulated_success' : undefined,
    recordedAt: now,
  };

  return {
    ok: true,
    record,
    next: upsertRunningDelivery(state, {
      ...active,
      customerPaymentConfirmed: true,
      customerPaymentRecord: record,
    }),
  };
}

type ProofPhotoGate =
  | { ok: true; active: DemoActiveDelivery }
  | Extract<ProofPhotoResult, { ok: false }>;

function assertProofPhotoEditable(state: DemoOrdersSnapshot, orderId: string): ProofPhotoGate {
  if (state.transitionLock || state.busyOrderId != null) {
    return { ok: false, reason: 'busy', next: state };
  }
  const active = getRunningDelivery(state, orderId);
  if (!active) {
    return {
      ok: false,
      reason: state.runningOrderIds.length ? 'wrong_order' : 'missing_delivery',
      next: state,
    };
  }
  if (active.stage !== 'arrived_customer') {
    return { ok: false, reason: 'not_at_customer', next: state };
  }
  if (!active.pieceReviewConfirmed) {
    return { ok: false, reason: 'piece_review_required', next: state };
  }
  if (!active.customerPaymentConfirmed) {
    return { ok: false, reason: 'payment_required', next: state };
  }
  return { ok: true, active };
}

/** Append one local camera URI to a running order proof draft (max 3). */
export function addProofPhoto(
  state: DemoOrdersSnapshot,
  orderId: string,
  uri: string,
  now = Date.now(),
): ProofPhotoResult {
  const gate = assertProofPhotoEditable(state, orderId);
  if (!gate.ok) return gate;
  const { active } = gate;
  const trimmed = typeof uri === 'string' ? uri.trim() : '';
  if (!trimmed) {
    return { ok: false, reason: 'invalid_uri', next: state };
  }
  const draft = [...(active.proofPhotoDraft ?? [])];
  if (draft.length >= MAX_PROOF_PHOTOS) {
    return { ok: false, reason: 'max_photos', next: state };
  }
  draft.push({
    id: `proof-${orderId}-${now}-${draft.length}`,
    uri: trimmed,
    capturedAt: now,
  });
  return {
    ok: true,
    next: upsertRunningDelivery(state, {
      ...active,
      proofPhotoDraft: draft,
      proofPhotoConfirmed: false,
      previewProofUploaded: false,
    }),
  };
}

/** Remove one proof photo from a running order draft. */
export function removeProofPhoto(
  state: DemoOrdersSnapshot,
  orderId: string,
  photoId: string,
): ProofPhotoResult {
  const gate = assertProofPhotoEditable(state, orderId);
  if (!gate.ok) return gate;
  const { active } = gate;
  const draft = active.proofPhotoDraft ?? [];
  if (!draft.some((photo) => photo.id === photoId)) {
    return { ok: false, reason: 'unknown_photo', next: state };
  }
  const nextDraft = draft.filter((photo) => photo.id !== photoId);
  return {
    ok: true,
    next: upsertRunningDelivery(state, {
      ...active,
      proofPhotoDraft: nextDraft,
      proofPhotoConfirmed: false,
      previewProofUploaded: nextDraft.length > 0 ? active.previewProofUploaded : false,
    }),
  };
}

/**
 * Replace one proof photo URI (retake) — same slot id, new local camera URI.
 */
export function replaceProofPhoto(
  state: DemoOrdersSnapshot,
  orderId: string,
  photoId: string,
  uri: string,
  now = Date.now(),
): ProofPhotoResult {
  const gate = assertProofPhotoEditable(state, orderId);
  if (!gate.ok) return gate;
  const { active } = gate;
  const trimmed = typeof uri === 'string' ? uri.trim() : '';
  if (!trimmed) {
    return { ok: false, reason: 'invalid_uri', next: state };
  }
  const draft = active.proofPhotoDraft ?? [];
  const index = draft.findIndex((photo) => photo.id === photoId);
  if (index < 0) {
    return { ok: false, reason: 'unknown_photo', next: state };
  }
  const nextDraft = draft.map((photo, i) =>
    i === index ? { ...photo, uri: trimmed, capturedAt: now } : photo,
  );
  return {
    ok: true,
    next: upsertRunningDelivery(state, {
      ...active,
      proofPhotoDraft: nextDraft,
      proofPhotoConfirmed: false,
      previewProofUploaded: false,
    }),
  };
}

/**
 * Confirm proof photos for a running order — keeps arrived_customer for completion.
 * Sets previewProofUploaded so later completion gates see local proof as recorded.
 */
export function confirmProofPhotos(
  state: DemoOrdersSnapshot,
  orderId: string,
): ProofPhotoResult {
  const gate = assertProofPhotoEditable(state, orderId);
  if (!gate.ok) return gate;
  const { active } = gate;
  if (active.proofPhotoConfirmed) {
    return { ok: false, reason: 'already_confirmed', next: state };
  }
  const draft = active.proofPhotoDraft ?? [];
  if (draft.length < MIN_PROOF_PHOTOS) {
    return { ok: false, reason: 'min_photos', next: state };
  }
  if (draft.length > MAX_PROOF_PHOTOS) {
    return { ok: false, reason: 'max_photos', next: state };
  }
  return {
    ok: true,
    next: upsertRunningDelivery(state, {
      ...active,
      proofPhotoDraft: draft.map((photo) => ({ ...photo })),
      proofPhotoConfirmed: true,
      previewProofUploaded: true,
    }),
  };
}

/**
 * Mark delivery OTP verified after live Success (or local bypass/demo).
 * Does not invent OTP values — caller supplies verification outcome only.
 */
export function markDeliveryOtpVerified(
  state: DemoOrdersSnapshot,
  orderId: string,
): DeliveryOtpResult {
  if (state.transitionLock || state.busyOrderId != null) {
    return { ok: false, reason: 'busy', next: state };
  }
  const active = getRunningDelivery(state, orderId);
  if (!active) {
    return {
      ok: false,
      reason: state.runningOrderIds.length ? 'wrong_order' : 'missing_delivery',
      next: state,
    };
  }
  if (active.stage !== 'arrived_customer') {
    return { ok: false, reason: 'not_at_customer', next: state };
  }
  if (active.deliveryOtpVerified) {
    return { ok: false, reason: 'already_verified', next: state };
  }
  return {
    ok: true,
    next: upsertRunningDelivery(state, {
      ...active,
      deliveryOtpVerified: true,
    }),
  };
}

/**
 * Local/demo delivery OTP gate — accepts 4–8 digit codes only (no server check).
 * Used when live approved auth is off / onboarding bypass.
 */
export function verifyDeliveryOtpLocally(
  state: DemoOrdersSnapshot,
  orderId: string,
  otp: string,
): DeliveryOtpResult {
  const digits = otp.replace(/\s/g, '');
  if (!/^\d{4,8}$/.test(digits)) {
    return { ok: false, reason: 'invalid_otp', next: state, message: 'Enter the 4–8 digit delivery OTP.' };
  }
  return markDeliveryOtpVerified(state, orderId);
}

/**
 * DEVELOPMENT-ONLY — record pickup verification (order QR scan only) on a running delivery.
 * Bound to orderId — rejects cross-order codes.
 */
export function verifyActiveDeliveryBag(
  state: DemoOrdersSnapshot,
  orderId: string,
  code: string,
): VerifyBagResult {
  if (state.transitionLock || state.busyOrderId != null) {
    return { ok: false, reason: 'busy', next: state, simulation: 'qr_preview' };
  }
  const delivery = getRunningDelivery(state, orderId);
  const simulated = simulatePickupVerify({
    delivery,
    orderId,
    code,
  });
  if (!simulated.ok) {
    return { ok: false, reason: simulated.reason, next: state, simulation: 'qr_preview' };
  }
  const active = delivery!;

  return {
    ok: true,
    method: simulated.method,
    simulation: 'qr_preview',
    next: upsertRunningDelivery(state, {
      ...active,
      previewPickupVerified: true,
    }),
  };
}

/**
 * Mark pickup verified after live POST /pickup/verify Success.
 * Does not re-check the QR/box against local fixtures (server is authoritative).
 */
export function markPickupVerifiedAfterServer(
  state: DemoOrdersSnapshot,
  orderId: string,
  method: import('@/orders/mockDeliveryServices').PickupVerifyMethod = 'qr',
): VerifyBagResult {
  if (state.transitionLock || state.busyOrderId != null) {
    return { ok: false, reason: 'busy', next: state, simulation: 'live_api' };
  }
  const active = getRunningDelivery(state, orderId);
  if (!active) {
    return { ok: false, reason: 'missing_delivery', next: state, simulation: 'live_api' };
  }
  if (active.stage !== 'arrived_pickup' && active.stage !== 'accepted') {
    return { ok: false, reason: 'not_at_pickup', next: state, simulation: 'live_api' };
  }
  if (active.previewPickupVerified) {
    return { ok: false, reason: 'already_verified', next: state, simulation: 'live_api' };
  }
  return {
    ok: true,
    method,
    simulation: 'live_api',
    next: upsertRunningDelivery(state, {
      ...active,
      previewPickupVerified: true,
    }),
  };
}

/** DEVELOPMENT-ONLY — mark pickup verified for one running order (test helper). */
export function verifyAllActiveBagsPreview(
  state: DemoOrdersSnapshot,
  orderId?: string,
): DemoOrdersSnapshot {
  const targetId = resolveMutationOrderId(state, orderId);
  if (!targetId) return state;
  const active = getRunningDelivery(state, targetId);
  if (!active) return state;
  if (!active.pickupQrPayload && !active.pickupBoxNumber) return state;
  return upsertRunningDelivery(state, {
    ...active,
    previewPickupVerified: true,
  });
}

/** DEVELOPMENT-ONLY — simulate proof-of-delivery photo upload. */
export function recordActiveDeliveryProof(
  state: DemoOrdersSnapshot,
  orderId: string,
): RecordProofResult {
  if (state.transitionLock || state.busyOrderId != null) {
    return { ok: false, reason: 'busy', next: state, simulation: 'proof_preview' };
  }
  const delivery = getRunningDelivery(state, orderId);
  const simulated = simulateProofPhotoCapture({
    delivery,
    orderId,
  });
  if (!simulated.ok) {
    return { ok: false, reason: simulated.reason, next: state, simulation: 'proof_preview' };
  }
  const active = delivery!;
  return {
    ok: true,
    simulation: 'proof_preview',
    next: upsertRunningDelivery(state, {
      ...active,
      previewProofUploaded: true,
    }),
  };
}

/**
 * Test helper: advance one running order until en_route with pickup QR gates satisfied.
 * Defaults to the selected order. Stops once stage is en_route.
 */
export function advanceToEnRouteWithPickupGates(
  state: DemoOrdersSnapshot,
  orderId?: string,
): { ok: true; next: DemoOrdersSnapshot } | { ok: false; next: DemoOrdersSnapshot; reason: string } {
  const targetId = resolveMutationOrderId(state, orderId);
  if (!targetId) {
    return { ok: false, next: state, reason: 'empty' };
  }
  let next = clearBusyOrder(state);
  let guard = 0;
  while (getRunningDelivery(next, targetId)?.stage !== 'en_route' && guard < 6) {
    guard += 1;
    const current = getRunningDelivery(next, targetId);
    if (!current) {
      return { ok: false, next, reason: 'wrong_order' };
    }
    if (current.stage === 'arrived_pickup') {
      next = verifyAllActiveBagsPreview(next, targetId);
    }
    const step = advanceDeliveryStage(next, targetId);
    if (!step.ok) {
      return { ok: false, next: step.next, reason: step.reason };
    }
    next = clearBusyOrder(step.next);
  }
  if (getRunningDelivery(next, targetId)?.stage !== 'en_route') {
    return { ok: false, next, reason: 'not_en_route' };
  }
  return { ok: true, next };
}

/**
 * Test helper: inject synthetic available offers so multi-accept can be exercised
 * without waiting for Step 2B feed unlock.
 */
export function seedAvailableOrdersForTests(
  state: DemoOrdersSnapshot,
  orders: DemoOrderRequest[],
): DemoOrdersSnapshot {
  const known = new Set(state.available.map((order) => order.id));
  const merged = [...state.available];
  for (const order of orders) {
    if (known.has(order.id)) continue;
    if (state.runningById[order.id] || state.acceptedIds.includes(order.id)) continue;
    merged.push({ ...order });
    known.add(order.id);
  }
  return { ...state, available: merged };
}

/**
 * Test helper: advance to arrived_customer with pickup verified,
 * piece review + payment + proof confirmed (ready for Slide to Delivered).
 */
export function advanceToCustomerHandoffReady(
  state: DemoOrdersSnapshot,
  orderId?: string,
): { ok: true; next: DemoOrdersSnapshot } | { ok: false; next: DemoOrdersSnapshot; reason: string } {
  const targetId = resolveMutationOrderId(state, orderId);
  if (!targetId) {
    return { ok: false, next: state, reason: 'empty' };
  }

  const toEnRoute = advanceToEnRouteWithPickupGates(state, targetId);
  if (!toEnRoute.ok) return toEnRoute;
  let next = clearBusyOrder(toEnRoute.next);

  const toCustomer = advanceDeliveryStage(next, targetId);
  if (!toCustomer.ok) {
    return { ok: false, next: toCustomer.next, reason: toCustomer.reason };
  }
  next = clearBusyOrder(toCustomer.next);

  const piece = ensurePieceReviewDraft(next, targetId);
  if (!piece.ok) return { ok: false, next: piece.next, reason: piece.reason };
  next = piece.next;
  const confirmedPiece = confirmPieceReview(next, targetId);
  if (!confirmedPiece.ok) {
    return { ok: false, next: confirmedPiece.next, reason: confirmedPiece.reason };
  }
  next = confirmedPiece.next;

  const deliveryForPay = getRunningDelivery(next, targetId);
  if (!deliveryForPay) {
    return { ok: false, next, reason: 'wrong_order' };
  }
  const paid = confirmCustomerPayment(
    next,
    targetId,
    deliveryForPay.payment === 'Prepaid'
      ? { paymentMode: 'prepaid' }
      : { paymentMode: 'cash', cashCollectedConfirmed: true },
  );
  if (!paid.ok) {
    return { ok: false, next: paid.next, reason: paid.reason };
  }
  next = paid.next;

  const photo = addProofPhoto(next, targetId, `file://proof-${targetId}.jpg`);
  if (!photo.ok) return { ok: false, next: photo.next, reason: photo.reason };
  next = photo.next;
  const confirmedPhotos = confirmProofPhotos(next, targetId);
  if (!confirmedPhotos.ok) {
    return { ok: false, next: confirmedPhotos.next, reason: confirmedPhotos.reason };
  }
  next = confirmedPhotos.next;

  const otp = markDeliveryOtpVerified(next, targetId);
  if (!otp.ok) {
    return { ok: false, next: otp.next, reason: otp.reason };
  }
  next = otp.next;

  const delivery = getRunningDelivery(next, targetId);
  if (!delivery || !canOpenCompleteDelivery(delivery)) {
    return { ok: false, next, reason: 'not_ready' };
  }
  return { ok: true, next };
}
