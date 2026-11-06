import {
  DEMO_ACCEPTED_TODAY_BASE,
  DEMO_HISTORY_SEED,
  DEMO_ORDER_REQUESTS,
  DEMO_SEED_ACTIVE_DELIVERY,
  DEMO_TODAY_STATS,
  DELIVERY_STAGES,
  toActiveDeliveryFromRequest,
  type DemoActiveDelivery,
  type DemoHistoryEntry,
  type DemoOrderRequest,
  type DeliveryIssueReason,
  type DeliveryStage,
} from '@/constants/dashboardDemo';
import { INCOMING_ORDER_ALERT_MS } from '@/constants/incomingOrderAlert';
import {
  blocksSuccessfulDelivery,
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

/** Stagger between consecutive radar offers so they come and go, not all at once. */
export const OFFER_RADAR_STAGGER_MS = 4_000;

export type DemoOrdersSnapshot = {
  available: DemoOrderRequest[];
  /** Orders accepted in this preview session — never also listed as available */
  acceptedIds: string[];
  declinedIds: string[];
  /** Offers that timed out in the incoming popup — never resurrected by refresh */
  expiredIds: string[];
  /** Blocks duplicate Accept / Decline taps while an action settles */
  busyOrderId: string | null;
  /** Current in-progress delivery — null when empty */
  activeDelivery: DemoActiveDelivery | null;
  /** Local completed/rejected history (seed + session) */
  history: DemoHistoryEntry[];
  /** Blocks duplicate stage advancement taps */
  transitionLock: boolean;
};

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
        | 'expired';
      next: DemoOrdersSnapshot;
    };

export type ExpireResult =
  | { ok: true; next: DemoOrdersSnapshot }
  | { ok: false; reason: 'missing' | 'already_accepted' | 'busy'; next: DemoOrdersSnapshot };

export type DeclineResult =
  | { ok: true; next: DemoOrdersSnapshot }
  | { ok: false; reason: 'busy' | 'missing' | 'already_accepted'; next: DemoOrdersSnapshot };

export type AdvanceResult =
  | { ok: true; next: DemoOrdersSnapshot; stage: DeliveryStage }
  | {
      ok: false;
      reason: 'empty' | 'busy' | 'terminal' | 'invalid';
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
        | 'otp_required'
        | 'otp_order_mismatch'
        | 'return_in_progress'
        | 'return_required';
      next: DemoOrdersSnapshot;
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
        | 'return_in_progress';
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
      reason: 'empty' | 'busy' | 'wrong_order' | 'no_issue' | 'not_allowed' | 'already_returning';
      next: DemoOrdersSnapshot;
    };

export type AdvanceReturnResult =
  | { ok: true; next: DemoOrdersSnapshot; stage: ReturnStageLike }
  | {
      ok: false;
      reason: 'empty' | 'busy' | 'wrong_order' | 'no_return' | 'invalid' | 'handover_required';
      next: DemoOrdersSnapshot;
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
      reason: 'empty' | 'busy' | 'wrong_order' | 'no_return' | 'handover_required' | 'not_ready';
      next: DemoOrdersSnapshot;
    };

export type EscalateIssueResult =
  | { ok: true; next: DemoOrdersSnapshot }
  | { ok: false; reason: 'empty' | 'busy' | 'wrong_order' | 'no_issue'; next: DemoOrdersSnapshot };

export type RecordContactResult =
  | { ok: true; next: DemoOrdersSnapshot; attempts: number }
  | {
      ok: false;
      reason: 'empty' | 'wrong_order' | 'max_attempts';
      next: DemoOrdersSnapshot;
    };

type ReturnStageLike = NonNullable<DemoActiveDelivery['returnFlow']>['stage'];

/**
 * Cold-start orders: no visible offers until store check-in.
 * Seed active delivery is restored on first check-in of a session when eligible.
 */
export function createInitialDemoOrders(): DemoOrdersSnapshot {
  return {
    available: [],
    acceptedIds: [],
    declinedIds: [],
    expiredIds: [],
    busyOrderId: null,
    activeDelivery: null,
    history: DEMO_HISTORY_SEED.map((entry) => ({ ...entry })),
    transitionLock: false,
  };
}

function buildExcludedOrderIds(state: DemoOrdersSnapshot): Set<string> {
  const excluded = new Set([
    ...state.acceptedIds,
    ...state.declinedIds,
    ...state.expiredIds,
  ]);
  if (state.activeDelivery) {
    excluded.add(state.activeDelivery.id);
  }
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

/** Expire every available offer whose absolute deadline has passed. */
export function sweepExpiredOffers(
  state: DemoOrdersSnapshot,
  now = Date.now(),
): DemoOrdersSnapshot {
  const stillLive: DemoOrderRequest[] = [];
  const newlyExpired: string[] = [];

  for (const order of state.available) {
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
    changed = true;
    return { ...order, offerDeadlineAt: now + INCOMING_ORDER_ALERT_MS };
  });
  if (!changed) return state;
  return { ...state, available };
}

/**
 * Checked-in: load eligible demo requests. Never resurrects accepted/declined/session-completed.
 * Does not manufacture an active delivery — Active Delivery stays empty until Accept.
 */
export function activateOrderFeedOnCheckIn(
  state: DemoOrdersSnapshot,
  options?: { includeSeedActive?: boolean },
  now = Date.now(),
): DemoOrdersSnapshot {
  const excluded = buildExcludedOrderIds(state);
  const available = stampOfferDeadlines(
    DEMO_ORDER_REQUESTS.filter((order) => !excluded.has(order.id)).map((order) => ({
      ...order,
    })),
    now,
  );

  let activeDelivery = state.activeDelivery;
  if (
    !activeDelivery &&
    options?.includeSeedActive === true &&
    !excluded.has(DEMO_SEED_ACTIVE_DELIVERY.id)
  ) {
    activeDelivery = { ...DEMO_SEED_ACTIVE_DELIVERY };
  }

  return {
    ...state,
    available,
    activeDelivery,
    busyOrderId: null,
    transitionLock: false,
  };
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

export function acceptDemoOrder(
  state: DemoOrdersSnapshot,
  orderId: string,
  checkedIn: boolean,
): AcceptResult {
  if (!checkedIn) {
    return { ok: false, reason: 'not_checked_in', next: state };
  }
  if (state.busyOrderId != null || state.transitionLock) {
    return { ok: false, reason: 'busy', next: state };
  }
  if (state.activeDelivery != null) {
    return { ok: false, reason: 'active_exists', next: state };
  }
  if (state.acceptedIds.includes(orderId)) {
    return { ok: false, reason: 'already_accepted', next: state };
  }
  if (state.expiredIds.includes(orderId)) {
    return { ok: false, reason: 'expired', next: state };
  }
  const order = state.available.find((item) => item.id === orderId);
  if (!order) {
    return { ok: false, reason: 'missing', next: state };
  }
  if (order.offerDeadlineAt != null && order.offerDeadlineAt <= Date.now()) {
    return {
      ok: false,
      reason: 'expired',
      next: expireDemoOrder(state, orderId).next,
    };
  }

  const next: DemoOrdersSnapshot = {
    ...state,
    available: state.available.filter((item) => item.id !== orderId),
    acceptedIds: [...state.acceptedIds, orderId],
    busyOrderId: orderId,
    activeDelivery: toActiveDeliveryFromRequest(order),
  };

  return { ok: true, next, navigateToActive: true };
}

export function declineDemoOrder(state: DemoOrdersSnapshot, orderId: string): DeclineResult {
  if (state.busyOrderId != null) {
    return { ok: false, reason: 'busy', next: state };
  }
  if (state.acceptedIds.includes(orderId)) {
    return { ok: false, reason: 'already_accepted', next: state };
  }
  if (state.expiredIds.includes(orderId)) {
    return { ok: false, reason: 'missing', next: state };
  }
  if (!state.available.some((order) => order.id === orderId)) {
    return { ok: false, reason: 'missing', next: state };
  }

  const next: DemoOrdersSnapshot = {
    ...state,
    available: state.available.filter((order) => order.id !== orderId),
    declinedIds: [...state.declinedIds, orderId],
    busyOrderId: null,
  };

  return { ok: true, next };
}

/**
 * True 20s offer expiry: remove from available and permanently exclude from refresh.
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
  if (!state.available.some((order) => order.id === orderId)) {
    return { ok: false, reason: 'missing', next: state };
  }

  const next: DemoOrdersSnapshot = {
    ...state,
    available: state.available.filter((order) => order.id !== orderId),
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
  const excluded = buildExcludedOrderIds(state);
  return {
    ...state,
    available: stampOfferDeadlines(
      DEMO_ORDER_REQUESTS.filter((order) => !excluded.has(order.id)).map((order) => ({
        ...order,
      })),
      now,
    ),
    busyOrderId: null,
  };
}

export function getLatestAcceptedId(state: DemoOrdersSnapshot): string | null {
  if (state.acceptedIds.length === 0) return null;
  return state.acceptedIds[state.acceptedIds.length - 1] ?? null;
}

/**
 * Advance active delivery one valid stage forward.
 * Works offline — finishing an accepted trip does not require online status.
 * Blocked while a return-to-store flow is active.
 */
export function advanceDeliveryStage(state: DemoOrdersSnapshot): AdvanceResult {
  if (!state.activeDelivery) {
    return { ok: false, reason: 'empty', next: state };
  }
  if (state.transitionLock || state.busyOrderId != null) {
    return { ok: false, reason: 'busy', next: state };
  }
  if (state.activeDelivery.returnFlow) {
    return { ok: false, reason: 'invalid', next: state };
  }
  if (state.activeDelivery.stage === 'delivered') {
    return { ok: false, reason: 'terminal', next: state };
  }

  const nextStage = getNextDeliveryStage(state.activeDelivery.stage);
  if (!nextStage) {
    return { ok: false, reason: 'invalid', next: state };
  }

  const next: DemoOrdersSnapshot = {
    ...state,
    transitionLock: true,
    activeDelivery: {
      ...state.activeDelivery,
      stage: nextStage,
    },
  };

  return { ok: true, next, stage: nextStage };
}

/**
 * Complete an En Route delivery: move to history and clear Active Delivery.
 * Requires prior local delivery OTP verification for the same order ID.
 * COD orders also require cash-collected confirmation and a collect amount.
 * Never completes while return-to-store is required or in progress.
 */
export function completeActiveDelivery(
  state: DemoOrdersSnapshot,
  timeLabel: string,
  options?: {
    cashCollectedConfirmed?: boolean;
    /** Must be true after successful delivery OTP verify (not login OTP). */
    deliveryOtpVerified?: boolean;
    /** Order ID that was OTP-verified — must match active delivery. */
    deliveryOtpOrderId?: string;
  },
): CompleteResult {
  if (!state.activeDelivery) {
    return { ok: false, reason: 'empty', next: state };
  }
  if (state.transitionLock || state.busyOrderId != null) {
    return { ok: false, reason: 'busy', next: state };
  }
  if (state.activeDelivery.stage !== 'en_route') {
    return { ok: false, reason: 'not_en_route', next: state };
  }

  const active = state.activeDelivery;

  if (active.returnFlow) {
    return { ok: false, reason: 'return_in_progress', next: state };
  }
  if (blocksSuccessfulDelivery(active)) {
    return { ok: false, reason: 'return_required', next: state };
  }

  if (!options?.deliveryOtpVerified) {
    return { ok: false, reason: 'otp_required', next: state };
  }
  if (options.deliveryOtpOrderId && options.deliveryOtpOrderId !== active.id) {
    return { ok: false, reason: 'otp_order_mismatch', next: state };
  }

  if (active.payment === 'COD') {
    if (!active.collectAmount) {
      return { ok: false, reason: 'cod_missing', next: state };
    }
    if (!options?.cashCollectedConfirmed) {
      return { ok: false, reason: 'cod_not_confirmed', next: state };
    }
  }

  const historyEntry: DemoHistoryEntry = {
    id: active.id,
    payment: active.payment === 'COD' ? 'Cash on delivery' : 'Online',
    total:
      active.payment === 'COD' && active.collectAmount
        ? active.collectAmount
        : active.payout ?? '—',
    status: 'completed',
    time: timeLabel,
    source: 'session',
    destination: active.dropoff,
    earningsCredited: true,
    codReconciliationNeeded: false,
  };

  const next: DemoOrdersSnapshot = {
    ...state,
    activeDelivery: null,
    transitionLock: false,
    busyOrderId: null,
    history: [historyEntry, ...state.history.filter((entry) => entry.id !== active.id)],
  };

  const codCollectionEvent: CodCollectionEvent | undefined =
    active.payment === 'COD' && active.collectAmount && options?.cashCollectedConfirmed
      ? {
          orderId: active.id,
          collectAmount: active.collectAmount,
          driverPayout: active.payout,
          storeName: active.pickup,
          storeAddress: active.pickupAddress,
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
  if (!state.activeDelivery) {
    return { ok: false, reason: 'empty', next: state };
  }
  if (state.transitionLock || state.busyOrderId != null) {
    return { ok: false, reason: 'busy', next: state };
  }
  const active = state.activeDelivery;
  if (active.id !== input.orderId) {
    return { ok: false, reason: 'wrong_order', next: state };
  }
  if (active.returnFlow) {
    return { ok: false, reason: 'return_in_progress', next: state };
  }
  if (active.stage !== 'en_route' && active.stage !== 'picked_up') {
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
  const next: DemoOrdersSnapshot = {
    ...state,
    activeDelivery: {
      ...active,
      issue,
      codCashRecorded,
      codReconciliationNeeded:
        codCashRecorded && active.payment === 'COD' ? true : active.codReconciliationNeeded,
    },
  };

  return { ok: true, next };
}

/** Retry an eligible failed attempt — stays active; OTP must be re-verified later. */
export function retryActiveDelivery(
  state: DemoOrdersSnapshot,
  orderId: string,
): RetryDeliveryResult {
  if (!state.activeDelivery) {
    return { ok: false, reason: 'empty', next: state };
  }
  if (state.transitionLock || state.busyOrderId != null) {
    return { ok: false, reason: 'busy', next: state };
  }
  const active = state.activeDelivery;
  if (active.id !== orderId) {
    return { ok: false, reason: 'wrong_order', next: state };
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

  const next: DemoOrdersSnapshot = {
    ...state,
    activeDelivery: {
      ...active,
      stage: 'en_route',
      retryCount: retryCount + 1,
      issue: {
        ...active.issue,
        status: 'retry_eligible',
      },
      returnFlow: null,
    },
  };

  return { ok: true, next };
}

export function startReturnToStore(
  state: DemoOrdersSnapshot,
  orderId: string,
): StartReturnResult {
  if (!state.activeDelivery) {
    return { ok: false, reason: 'empty', next: state };
  }
  if (state.transitionLock || state.busyOrderId != null) {
    return { ok: false, reason: 'busy', next: state };
  }
  const active = state.activeDelivery;
  if (active.id !== orderId) {
    return { ok: false, reason: 'wrong_order', next: state };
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

  const next: DemoOrdersSnapshot = {
    ...state,
    transitionLock: true,
    activeDelivery: {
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
  };

  return { ok: true, next };
}

export function advanceReturnStage(state: DemoOrdersSnapshot, orderId: string): AdvanceReturnResult {
  if (!state.activeDelivery) {
    return { ok: false, reason: 'empty', next: state };
  }
  if (state.transitionLock || state.busyOrderId != null) {
    return { ok: false, reason: 'busy', next: state };
  }
  const active = state.activeDelivery;
  if (active.id !== orderId) {
    return { ok: false, reason: 'wrong_order', next: state };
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

  const next: DemoOrdersSnapshot = {
    ...state,
    transitionLock: true,
    activeDelivery: {
      ...active,
      returnFlow: {
        ...active.returnFlow,
        stage: nextStage,
      },
    },
  };

  return { ok: true, next, stage: nextStage };
}

/**
 * Finalize return only after explicit store handover confirmation.
 * Writes Returned history — never Delivered — and clears Active Delivery.
 */
export function completeReturnToStore(
  state: DemoOrdersSnapshot,
  timeLabel: string,
  options: { orderId: string; handoverConfirmed: boolean },
): CompleteReturnResult {
  if (!state.activeDelivery) {
    return { ok: false, reason: 'empty', next: state };
  }
  if (state.transitionLock || state.busyOrderId != null) {
    return { ok: false, reason: 'busy', next: state };
  }
  const active = state.activeDelivery;
  if (active.id !== options.orderId) {
    return { ok: false, reason: 'wrong_order', next: state };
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
    payment: active.payment === 'COD' ? 'Cash on delivery' : 'Online',
    total: active.payout ?? '—',
    status: 'returned',
    time: timeLabel,
    source: 'session',
    destination: active.dropoff,
    issueReason: issueReasonLabel(active.issue.reason),
    earningsCredited: false,
    codReconciliationNeeded: needsReconcile,
  };

  const next: DemoOrdersSnapshot = {
    ...state,
    activeDelivery: null,
    transitionLock: false,
    busyOrderId: null,
    history: [historyEntry, ...state.history.filter((entry) => entry.id !== active.id)],
  };

  const codDiscrepancyEvent: CodDiscrepancyEvent | undefined =
    needsReconcile && active.collectAmount
      ? {
          orderId: active.id,
          amount: active.collectAmount,
          storeName: active.pickup,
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
  if (!state.activeDelivery) {
    return { ok: false, reason: 'empty', next: state };
  }
  if (state.transitionLock || state.busyOrderId != null) {
    return { ok: false, reason: 'busy', next: state };
  }
  const active = state.activeDelivery;
  if (active.id !== orderId) {
    return { ok: false, reason: 'wrong_order', next: state };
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
    payment: active.payment === 'COD' ? 'Cash on delivery' : 'Online',
    total: active.payout ?? '—',
    status: 'failed',
    time: timeLabel,
    source: 'session',
    destination: active.dropoff,
    issueReason: issueReasonLabel(active.issue.reason),
    earningsCredited: false,
    codReconciliationNeeded: needsReconcile,
  };

  const next: DemoOrdersSnapshot = {
    ...state,
    activeDelivery: null,
    transitionLock: false,
    busyOrderId: null,
    history: [historyEntry, ...state.history.filter((entry) => entry.id !== active.id)],
  };

  const codDiscrepancyEvent: CodDiscrepancyEvent | undefined =
    needsReconcile && active.collectAmount
      ? {
          orderId: active.id,
          amount: active.collectAmount,
          storeName: active.pickup,
          note: 'Cash recorded before failed delivery — pending reconciliation.',
        }
      : undefined;

  return { ok: true, next, historyEntry, codDiscrepancyEvent };
}

export function escalateDeliveryIssue(
  state: DemoOrdersSnapshot,
  orderId: string,
): EscalateIssueResult {
  if (!state.activeDelivery) {
    return { ok: false, reason: 'empty', next: state };
  }
  if (state.transitionLock || state.busyOrderId != null) {
    return { ok: false, reason: 'busy', next: state };
  }
  const active = state.activeDelivery;
  if (active.id !== orderId) {
    return { ok: false, reason: 'wrong_order', next: state };
  }
  if (!active.issue) {
    return { ok: false, reason: 'no_issue', next: state };
  }

  const next: DemoOrdersSnapshot = {
    ...state,
    activeDelivery: {
      ...active,
      issue: {
        ...active.issue,
        escalated: true,
        status: active.issue.status === 'returning' ? 'returning' : 'escalated',
      },
    },
  };

  return { ok: true, next };
}

/** Record a local contact attempt after the dialer opens (not call success). */
export function recordCustomerContactAttempt(
  state: DemoOrdersSnapshot,
  orderId: string,
): RecordContactResult {
  if (!state.activeDelivery) {
    return { ok: false, reason: 'empty', next: state };
  }
  const active = state.activeDelivery;
  if (active.id !== orderId) {
    return { ok: false, reason: 'wrong_order', next: state };
  }
  const attempts = active.contactAttempts ?? 0;
  if (attempts >= MAX_CONTACT_ATTEMPTS) {
    return { ok: false, reason: 'max_attempts', next: state };
  }
  const nextAttempts = attempts + 1;
  return {
    ok: true,
    attempts: nextAttempts,
    next: {
      ...state,
      activeDelivery: {
        ...active,
        contactAttempts: nextAttempts,
      },
    },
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

/** Test/helper: clear active without completing (does not invent history). */
export function clearActiveDelivery(state: DemoOrdersSnapshot): DemoOrdersSnapshot {
  if (!state.activeDelivery) return state;
  return { ...state, activeDelivery: null, transitionLock: false };
}

export function getSessionCompletedHistory(state: DemoOrdersSnapshot): DemoHistoryEntry[] {
  return state.history.filter((entry) => entry.source === 'session' && entry.status === 'completed');
}

export function hasActiveDelivery(state: DemoOrdersSnapshot): boolean {
  return state.activeDelivery != null;
}
