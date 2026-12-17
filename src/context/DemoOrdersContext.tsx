import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { addSessionTeardownListener } from '@/api/session/sessionTeardown';
import { fetchDriverMe } from '@/api/auth/driverAuthClient';
import { resolveDutyCheckInStoreId } from '@/api/auth/dutyCheckInStore';
import { mapDriverMeProfile } from '@/api/auth/driverProfile';
import { readDeviceGpsFix } from '@/location/readDeviceGpsFix';
import {
  filterResolvedLiveAssignments,
  getAcceptedAssignmentOrderIds,
  getDriverAssignmentIdentity,
  mapDriverAssignmentsToOffers,
  shouldApplyAssignmentFeedResponse,
} from '@/api/auth/mapDriverAssignments';
import { mapDriverOrderDetailToDeliveryPatch } from '@/api/auth/mapDriverOrderDetail';
import type { DriverOrderDetailItem, DriverOrderDetailPatch } from '@/api/auth/mapDriverOrderDetail';
import { buildPieceReviewItemsPayload } from '@/api/auth/mapPieceReviewPayload';
import { mapDriverOrderHistory } from '@/api/auth/mapDriverOrderHistory';
import {
  acceptDriverOrder,
  advanceDriverOrderStage,
  completeDriverOrder,
  completeDriverReturn,
  confirmDriverPayment,
  createOrderIdempotencyKey,
  fetchOrderAssignments,
  fetchOrderDetail,
  fetchOrderHistory,
  inferPickupMethodHint,
  postDriverReturnAction,
  rejectDriverOrder,
  reportDriverOrderIssue,
  submitDriverPieceReview,
  uploadDriverDeliveryProof,
  verifyDriverDeliveryOtp,
  verifyDriverPickup,
  type DriverOrderHistoryQuery,
} from '@/api/auth/ordersClient';
import { captureContractShape } from '@/api/auth/saveContractShape';
import { isLiveDriverAuthEnabled } from '@/api/mode';
import { getIssuePolicy, getNextReturnStage } from '@/orders/failedDelivery';

import type {
  CustomerCallReason,
  CustomerPaymentMode,
  DemoActiveDelivery,
  DemoHistoryEntry,
  DemoOrderRequest,
  DeliveryIssueReason,
  ItemRejectionReason,
} from '@/constants/dashboardDemo';
import { DELIVERY_STAGES } from '@/constants/dashboardDemo';
import type { DemoOrderLineItem } from '@/constants/assignedOrderDemo';
import { useCodLedger } from '@/context/CodLedgerContext';
import { useDemoDuty } from '@/context/DemoDutyContext';
import {
  acceptDemoOrder,
  advanceDeliveryStage,
  advanceReturnStage,
  clearBusyOrder,
  clearVisibleOffersOnCheckout,
  completeActiveDelivery,
  completeReturnToStore,
  createInitialDemoOrders,
  declineDemoOrder,
  escalateDeliveryIssue,
  expireDemoOrder,
  getDemoOrdersOverview,
  countRunningOrders,
  getLatestAcceptedId,
  markDeliveryOtpVerified,
  markPickupVerifiedAfterServer,
  mergeRunningDeliveryPatch,
  peekNextDeliveryStageForOrder,
  recordCustomerContactAttempt,
  renewOfferDeadline,
  reportDeliveryIssue,
  retryActiveDelivery,
  selectRunningOrder,
  startReturnToStore,
  sweepExpiredOffers,
  syncSnapshotDerivedFields,
  ensurePieceReviewDraft,
  setPieceReviewItemQty,
  setPieceRejectionReason,
  confirmPieceReview,
  confirmCustomerPayment,
  addProofPhoto,
  removeProofPhoto,
  replaceProofPhoto,
  confirmProofPhotos,
  type AcceptResult,
  matchesAssignmentReference,
  type AssignmentReference,
  type AdvanceResult,
  type AdvanceReturnResult,
  type CompleteResult,
  type CompleteReturnResult,
  type DeclineResult,
  type DeliveryOtpResult,
  type DemoOrdersOverview,
  type DemoOrdersSnapshot,
  type EscalateIssueResult,
  type ExpireResult,
  type PaymentConfirmResult,
  type PieceReviewResult,
  type ProofPhotoResult,
  type RecordContactResult,
  type ReportIssueResult,
  type RetryDeliveryResult,
  type StartReturnResult,
  type VerifyBagResult,
} from '@/orders/demoOrderState';

/** Postman candidate reject reason until the request UI collects a taxonomy. */
const POSTMAN_CANDIDATE_REJECT_REASON = 'too_far';

/** Same Mayapur candidate coords used by duty check-in while GPS contract is open. */

type DemoOrdersContextValue = {
  available: DemoOrderRequest[];
  acceptedIds: string[];
  declinedIds: string[];
  expiredIds: string[];
  busyOrderId: string | null;
  transitionLock: boolean;
  latestAcceptedId: string | null;
  overview: DemoOrdersOverview;
  /** Authoritative running collection (Step 2A). */
  runningById: Record<string, DemoActiveDelivery>;
  runningOrderIds: string[];
  selectedOrderId: string | null;
  runningCount: number;
  /**
   * Compatibility: selected running order only (derived — not a second store).
   * Step 2B will expose Running Orders UI selection.
   */
  activeDelivery: DemoActiveDelivery | null;
  history: DemoHistoryEntry[];
  orderDetailsById: Record<string, DriverOrderDetailLoadState>;
  refreshOrderDetail: (orderId: string) => Promise<void>;
  accept: (
    orderId: string,
    checkedIn: boolean,
    assignment?: AssignmentReference,
  ) => AcceptResult | Promise<AcceptResult>;
  selectOrder: (orderId: string) => boolean;
  decline: (orderId: string, assignment?: AssignmentReference) => DeclineResult | Promise<DeclineResult>;
  expire: (orderId: string) => ExpireResult;
  renewDeadline: (orderId: string) => void;
  advanceStage: (orderId?: string) => AdvanceResult | Promise<AdvanceResult>;
  /** Pickup QR / box verify — live API when approved; local preview otherwise. */
  verifyPickup: (orderId: string, code: string) => VerifyBagResult | Promise<VerifyBagResult>;
  ensurePieceReviewDraft: (orderId: string) => PieceReviewResult;
  setPieceReviewQty: (orderId: string, itemId: string, qty: number) => PieceReviewResult;
  setPieceRejection: (
    orderId: string,
    itemId: string,
    input: { reason: ItemRejectionReason; notes?: string } | null,
  ) => PieceReviewResult;
  confirmPieceReview: (orderId: string) => PieceReviewResult | Promise<PieceReviewResult>;
  confirmCustomerPayment: (
    orderId: string,
    options: {
      paymentMode: CustomerPaymentMode;
      cashCollectedConfirmed?: boolean;
    },
  ) => PaymentConfirmResult | Promise<PaymentConfirmResult>;
  addProofPhoto: (orderId: string, uri: string) => ProofPhotoResult;
  removeProofPhoto: (orderId: string, photoId: string) => ProofPhotoResult;
  replaceProofPhoto: (orderId: string, photoId: string, uri: string) => ProofPhotoResult;
  confirmProofPhotos: (orderId: string) => ProofPhotoResult | Promise<ProofPhotoResult>;
  verifyDeliveryOtp: (orderId: string, otp: string) => DeliveryOtpResult | Promise<DeliveryOtpResult>;
  completeDelivery: (
    timeLabel?: string,
    options?: {
      orderId?: string;
      paymentMode?: CustomerPaymentMode;
      cashCollectedConfirmed?: boolean;
    },
  ) => CompleteResult | Promise<CompleteResult>;
  reportIssue: (input: {
    orderId: string;
    reason: DeliveryIssueReason;
    notes?: string;
    codCashRecorded?: boolean;
  }) => ReportIssueResult | Promise<ReportIssueResult>;
  retryDelivery: (orderId: string) => RetryDeliveryResult;
  startReturn: (orderId: string) => StartReturnResult | Promise<StartReturnResult>;
  advanceReturn: (orderId: string) => AdvanceReturnResult | Promise<AdvanceReturnResult>;
  completeReturn: (
    orderId: string,
    handoverConfirmed: boolean,
    timeLabel?: string,
  ) => CompleteReturnResult | Promise<CompleteReturnResult>;
  /** Live history refresh — date filters + documented cursor pagination. */
  refreshHistory: (query?: DriverOrderHistoryQuery) => Promise<string | null>;
  liveHistoryNote: string | null;
  escalateIssue: (orderId: string) => EscalateIssueResult;
  recordContactAttempt: (input: {
    orderId: string;
    reason: CustomerCallReason;
    notes?: string;
  }) => RecordContactResult;
  refresh: (checkedIn?: boolean) => void | Promise<void>;
  /** Last live assignments probe note (empty when unused). */
  liveAssignmentsNote: string | null;
  releaseBusy: () => void;
  onDutyCheckOut: () => void;
};

export type DriverOrderDetailLoadState = {
  status: 'idle' | 'loading' | 'loaded' | 'error';
  details?: DriverOrderDetailPatch;
  error?: string;
};

const DemoOrdersContext = createContext<DemoOrdersContextValue | null>(null);

async function fetchSettlementStoreId(): Promise<string | null> {
  const me = await fetchDriverMe();
  if (!me.ok) return null;
  const store = resolveDutyCheckInStoreId(mapDriverMeProfile(me.body));
  return store.ok ? store.storeId : null;
}

function formatNowLabel(): string {
  try {
    return new Date().toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return 'Just now';
  }
}

function offerMatchesReference(
  offer: DemoOrderRequest,
  orderId: string,
  reference?: AssignmentReference,
): boolean {
  return offer.id === orderId && matchesAssignmentReference(offer, reference);
}

function asDeliveryItems(
  items: DriverOrderDetailItem[] | undefined,
): DemoOrderLineItem[] | undefined {
  if (!items?.length) return undefined;
  const converted: DemoOrderLineItem[] = [];
  for (const item of items) {
    if (!item.id || !item.name || item.qty == null) return undefined;
    converted.push({
      id: item.id,
      name: item.name,
      qty: item.qty,
      consentedQty: item.consentedQty ?? item.qty,
      category: item.category ?? 'Item',
      unit: item.unit,
      imageUrl: item.imageUrl,
      unitPriceLabel: item.unitPriceLabel,
      unitPricePaise: item.unitPricePaise,
    });
  }
  return converted;
}

export function DemoOrdersProvider({ children }: { children: ReactNode }) {
  const liveAuth = isLiveDriverAuthEnabled();
  const [state, setRenderedState] = useState(createInitialDemoOrders);
  const [liveAssignmentsNote, setLiveAssignmentsNote] = useState<string | null>(null);
  const [liveHistoryNote, setLiveHistoryNote] = useState<string | null>(null);
  const [orderDetailsById, setOrderDetailsById] = useState<
    Record<string, DriverOrderDetailLoadState>
  >({});
  const { recordCollection, recordDiscrepancy } = useCodLedger();
  const { isCheckedIn, approvalStatus } = useDemoDuty();
  const stateRef = useRef(state);
  const mutationInFlightRef = useRef(false);
  const assignmentRefreshSequenceRef = useRef(0);
  const assignmentRequestRef = useRef<AbortController | null>(null);
  const assignmentMutationVersionRef = useRef(0);
  const detailRequestsInFlightRef = useRef(new Map<string, AbortController>());
  const restorableOrderIdsRef = useRef(new Set<string>());
  const finishedOrderIdsRef = useRef(new Set<string>());
  const resolvedAssignmentIdentitiesRef = useRef(new Set<string>());

  // Commit synchronously to the snapshot so API handlers can return their
  // result without depending on when React runs a queued state updater.
  const setState = useCallback((update: (snapshot: DemoOrdersSnapshot) => DemoOrdersSnapshot) => {
    const next = update(stateRef.current);
    stateRef.current = next;
    setRenderedState(next);
  }, []);

  const applyLocalAccept = useCallback((
    orderId: string,
    checkedIn: boolean,
    reference?: AssignmentReference,
    fallbackOffer?: DemoOrderRequest,
    allowPreviouslyAcceptedOrder = false,
  ): AcceptResult => {
    let result: AcceptResult = {
      ok: false,
      reason: 'missing',
      next: createInitialDemoOrders(),
    };
    setState((prev) => {
      const hasMatchingOffer = prev.available.some((offer) =>
        offerMatchesReference(offer, orderId, reference),
      );
      const withFallback = !hasMatchingOffer && fallbackOffer
        ? { ...prev, available: [...prev.available, fallbackOffer] }
        : prev;
      result = acceptDemoOrder(
        withFallback,
        orderId,
        checkedIn,
        reference,
        allowPreviouslyAcceptedOrder,
      );
      return result.ok ? result.next : prev;
    });
    return result;
  }, [setState]);

  const applyOrderDetails = useCallback((orderId: string, patch: DriverOrderDetailPatch) => {
    const { items: apiItems, ...fields } = patch;
    const items = asDeliveryItems(apiItems);
    setState((prev) => {
      const current = prev.runningById[orderId];
      const deliveryPatch: Partial<DemoActiveDelivery> = { ...fields };
      if (items && !current?.pieceReviewConfirmed) deliveryPatch.items = items;
      if (current) {
        if (fields.stage === 'delivered') {
          const runningById = { ...prev.runningById };
          delete runningById[orderId];
          const runningOrderIds = prev.runningOrderIds.filter((id) => id !== orderId);
          return syncSnapshotDerivedFields({
            ...prev, runningById, runningOrderIds,
            selectedOrderId: prev.selectedOrderId === orderId ? runningOrderIds[0] ?? null : prev.selectedOrderId,
          });
        }
        if (fields.stage && DELIVERY_STAGES.indexOf(fields.stage) < DELIVERY_STAGES.indexOf(current.stage)) {
          delete deliveryPatch.stage;
        }
        if (current.previewPickupVerified) delete deliveryPatch.previewPickupVerified;
        return mergeRunningDeliveryPatch(prev, orderId, deliveryPatch);
      }

      // A route or cached order ID is not proof that this driver still has
      // the order. Restoration needs both an accepted row and an active stage.
      const stage = fields.stage;
      if (!restorableOrderIdsRef.current.has(orderId) || finishedOrderIdsRef.current.has(orderId) || !stage || stage === 'delivered' ||
          prev.history.some((entry) => entry.id === orderId)) return prev;
      return syncSnapshotDerivedFields({
        ...prev,
        runningById: { ...prev.runningById, [orderId]: { ...deliveryPatch, id: orderId, stage } },
        runningOrderIds: [...prev.runningOrderIds, orderId],
        selectedOrderId: prev.selectedOrderId ?? orderId,
      });
    });
  }, [setState]);

  const refreshOrderDetail = useCallback(async (orderId: string): Promise<void> => {
    if (!liveAuth || approvalStatus !== 'approved' || detailRequestsInFlightRef.current.has(orderId)) return;
    if (!stateRef.current.runningById[orderId] &&
        (!restorableOrderIdsRef.current.has(orderId) || finishedOrderIdsRef.current.has(orderId))) return;

    const request = new AbortController();
    detailRequestsInFlightRef.current.set(orderId, request);
    setOrderDetailsById((prev) => ({
      ...prev,
      [orderId]: { ...prev[orderId], status: 'loading', error: undefined },
    }));

    try {
      const detail = await fetchOrderDetail(orderId, { signal: request.signal });
      if (request.signal.aborted) return;
      if (__DEV__) {
        captureContractShape({
          endpoint: 'GET /api/driver/v1/orders/{orderId}',
          httpStatus: detail.status,
          success: detail.ok,
          body: detail.body,
        });
      }
      const patch = detail.ok ? mapDriverOrderDetailToDeliveryPatch(detail.body, orderId) : null;
      if (!patch) throw new Error('Order details unavailable');
      if (patch.stage === 'delivered') finishedOrderIdsRef.current.add(orderId);

      applyOrderDetails(orderId, patch);
      setOrderDetailsById((prev) => ({
        ...prev,
        [orderId]: { status: 'loaded', details: { ...prev[orderId]?.details, ...patch } },
      }));
    } catch {
      if (request.signal.aborted) return;
      setOrderDetailsById((prev) => ({
        ...prev,
        [orderId]: {
          ...prev[orderId],
          status: 'error',
          error: 'Could not load order details. Check your connection and try again.',
        },
      }));
    } finally {
      if (detailRequestsInFlightRef.current.get(orderId) === request) {
        detailRequestsInFlightRef.current.delete(orderId);
      }
    }
  }, [applyOrderDetails, approvalStatus, liveAuth]);

  const applyLocalDecline = useCallback((
    orderId: string,
    reference?: AssignmentReference,
    fallbackOffer?: DemoOrderRequest,
  ): DeclineResult => {
    let result: DeclineResult = {
      ok: false,
      reason: 'missing',
      next: createInitialDemoOrders(),
    };
    setState((prev) => {
      const hasMatchingOffer = prev.available.some((offer) =>
        offerMatchesReference(offer, orderId, reference),
      );
      const withFallback = !hasMatchingOffer && fallbackOffer
        ? { ...prev, available: [...prev.available, fallbackOffer] }
        : prev;
      result = declineDemoOrder(withFallback, orderId, reference);
      return result.ok ? result.next : prev;
    });
    return result;
  }, [setState]);

  const expire = useCallback((orderId: string): ExpireResult => {
    let result: ExpireResult = {
      ok: false,
      reason: 'missing',
      next: createInitialDemoOrders(),
    };
    setState((prev) => {
      result = expireDemoOrder(prev, orderId);
      return result.next;
    });
    return result;
  }, [setState]);

  const renewDeadline = useCallback((orderId: string) => {
    setState((prev) => renewOfferDeadline(prev, orderId));
  }, [setState]);

  // Radar sweep — offers come and go on absolute deadlines across the whole app.
  useEffect(() => {
    if (state.available.length === 0) return;

    const sweep = () => {
      setState((prev) => sweepExpiredOffers(prev));
    };

    const interval = setInterval(sweep, 500);
    const onAppState = (next: AppStateStatus) => {
      if (next === 'active') sweep();
    };
    const sub = AppState.addEventListener('change', onAppState);

    return () => {
      clearInterval(interval);
      sub.remove();
    };
  }, [state.available.length, setState]);

  const selectOrder = useCallback((orderId: string): boolean => {
    let ok = false;
    setState((prev) => {
      // Bail with the same reference when already selected — avoids render loops
      // from stacked delivery screens calling selectOrder repeatedly.
      if (prev.selectedOrderId === orderId && prev.runningById[orderId]) {
        ok = true;
        return prev;
      }
      const result = selectRunningOrder(prev, orderId);
      ok = result.ok;
      return result.next;
    });
    return ok;
  }, [setState]);

  const applyLocalAdvanceStage = useCallback((orderId?: string): AdvanceResult => {
    let result: AdvanceResult = {
      ok: false,
      reason: 'empty',
      next: createInitialDemoOrders(),
    };
    setState((prev) => {
      // Explicit orderId is required for stale-safe mutations; omit only for selection fallback.
      result = advanceDeliveryStage(prev, orderId);
      return result.next;
    });
    return result;
  }, [setState]);

  const advanceStage = useCallback(
    async (orderId?: string): Promise<AdvanceResult> => {
      const snapshot = stateRef.current;
      if (mutationInFlightRef.current) {
        return { ok: false, reason: 'busy', next: snapshot };
      }

      if (!liveAuth || approvalStatus !== 'approved') {
        return { ok: false, reason: 'api_failed', next: snapshot };
      }

      const peeked = peekNextDeliveryStageForOrder(snapshot, orderId);
      if (!peeked.ok) {
        return { ok: false, reason: peeked.reason, next: snapshot };
      }

      mutationInFlightRef.current = true;
      try {
        const gps = await readDeviceGpsFix();
        const live = await advanceDriverOrderStage(peeked.orderId, {
          toStage: peeked.toStage,
          ...(gps.ok ? { lat: gps.fix.lat, lng: gps.fix.lng } : {}),
          clientEventAt: new Date().toISOString(),
        });
        captureContractShape({
          endpoint: `POST /api/driver/v1/orders/${peeked.orderId}/stage`,
          httpStatus: live.status,
          success: live.ok,
          body: live.body,
          notes: [
            'live order stage',
            `toStage=${peeked.toStage}`,
            gps.ok ? 'real device GPS' : `gps_omit:${gps.reason}`,
          ],
        });
        if (!live.ok) {
          return {
            ok: false,
            reason: 'api_failed',
            next: stateRef.current,
          };
        }
        return applyLocalAdvanceStage(peeked.orderId);
      } finally {
        mutationInFlightRef.current = false;
      }
    },
    [applyLocalAdvanceStage, approvalStatus, liveAuth],
  );

  const verifyPickup = useCallback(
    async (orderId: string, qrPayload: string): Promise<VerifyBagResult> => {
      const snapshot = stateRef.current;
      if (mutationInFlightRef.current) {
        return { ok: false, reason: 'busy', next: snapshot };
      }

      if (!liveAuth || approvalStatus !== 'approved') {
        return {
          ok: false,
          reason: 'api_failed',
          next: snapshot,
          message: 'A live approved driver session is required to verify pickup.',
        };
      }

      const delivery = snapshot.runningById[orderId];
      if (!delivery) {
        return { ok: false, reason: 'missing_delivery', next: snapshot };
      }
      if (delivery.stage !== 'arrived_pickup' && delivery.stage !== 'accepted') {
        return { ok: false, reason: 'not_at_pickup', next: snapshot };
      }
      if (delivery.previewPickupVerified) {
        return { ok: false, reason: 'already_verified', next: snapshot };
      }

      const code = qrPayload.trim();
      if (!code) {
        return { ok: false, reason: 'unknown_payload', next: snapshot };
      }

      mutationInFlightRef.current = true;
      try {
        const live = await verifyDriverPickup(orderId, {
          code,
          methodHint: inferPickupMethodHint(code),
        });
        captureContractShape({
          endpoint: `POST /api/driver/v1/orders/${orderId}/pickup/verify`,
          httpStatus: live.status,
          success: live.ok,
          body: live.body,
          notes: ['live pickup verify'],
        });
        if (!live.ok) {
          return {
            ok: false,
            reason: 'api_failed',
            next: stateRef.current,
            message: live.message ?? undefined,
          };
        }

        const methodRaw =
          live.body && typeof live.body === 'object' && !Array.isArray(live.body)
            ? (live.body as Record<string, unknown>).method
            : null;
        const method = methodRaw === 'box_code' ? 'box_code' : 'qr';

    let result: VerifyBagResult = {
      ok: false,
      reason: 'missing_delivery',
          next: stateRef.current,
    };
    setState((prev) => {
          result = markPickupVerifiedAfterServer(prev, orderId, method);
      return result.next;
    });
    return result;
      } finally {
        mutationInFlightRef.current = false;
      }
    },
    [approvalStatus, liveAuth, setState],
  );

  const ensurePieceReviewDraftFn = useCallback((orderId: string): PieceReviewResult => {
    let result: PieceReviewResult = {
      ok: false,
      reason: 'missing_delivery',
      next: createInitialDemoOrders(),
    };
    setState((prev) => {
      result = ensurePieceReviewDraft(prev, orderId);
      return result.next;
    });
    return result;
  }, [setState]);

  const setPieceReviewQty = useCallback(
    (orderId: string, itemId: string, qty: number): PieceReviewResult => {
      let result: PieceReviewResult = {
        ok: false,
        reason: 'missing_delivery',
        next: createInitialDemoOrders(),
      };
      setState((prev) => {
        result = setPieceReviewItemQty(prev, orderId, itemId, qty);
        return result.next;
      });
      return result;
    },
    [setState],
  );

  const setPieceRejection = useCallback(
    (
      orderId: string,
      itemId: string,
      input: { reason: ItemRejectionReason; notes?: string } | null,
    ): PieceReviewResult => {
      let result: PieceReviewResult = {
        ok: false,
        reason: 'missing_delivery',
        next: createInitialDemoOrders(),
      };
      setState((prev) => {
        result = setPieceRejectionReason(prev, orderId, itemId, input);
        return result.next;
      });
      return result;
    },
    [setState],
  );

  const applyLocalConfirmPieceReview = useCallback((orderId: string): PieceReviewResult => {
    let result: PieceReviewResult = {
      ok: false,
      reason: 'missing_delivery',
      next: createInitialDemoOrders(),
    };
    setState((prev) => {
      result = confirmPieceReview(prev, orderId);
      return result.next;
    });
    return result;
  }, [setState]);

  const confirmPieceReviewFn = useCallback(
    async (orderId: string): Promise<PieceReviewResult> => {
      const snapshot = stateRef.current;
      if (mutationInFlightRef.current) {
        return { ok: false, reason: 'busy', next: snapshot };
      }

      if (!liveAuth || approvalStatus !== 'approved') {
        return { ok: false, reason: 'api_failed', next: snapshot, message: 'A live approved driver session is required.' };
      }

      // Ensure draft exists locally before building the PROPOSED payload.
      let ensured: PieceReviewResult = {
        ok: false,
        reason: 'missing_delivery',
        next: snapshot,
      };
      setState((prev) => {
        ensured = ensurePieceReviewDraft(prev, orderId);
        return ensured.next;
      });
      if (!ensured.ok) return ensured;

      const delivery = stateRef.current.runningById[orderId];
      if (!delivery) {
        return { ok: false, reason: 'missing_delivery', next: stateRef.current };
      }
      if (delivery.stage !== 'arrived_customer') {
        return { ok: false, reason: 'not_at_customer', next: stateRef.current };
      }

      const built = buildPieceReviewItemsPayload(delivery);
      if (!built.ok) {
        return {
          ok: false,
          reason: built.reason,
          next: stateRef.current,
          message: built.message,
        };
      }

      mutationInFlightRef.current = true;
      try {
        const live = await submitDriverPieceReview(orderId, { items: built.items });
        captureContractShape({
          endpoint: `POST /api/driver/v1/orders/${orderId}/piece-review`,
          httpStatus: live.status,
          success: live.ok,
          body: live.body,
          notes: ['live piece review'],
        });
        if (!live.ok) {
          return {
            ok: false,
            reason: 'api_failed',
            next: stateRef.current,
            message: live.message ?? 'Piece review was rejected by the server.',
          };
        }

        const local = applyLocalConfirmPieceReview(orderId);
        if (!local.ok) return local;

        // Prefer server billSnapshot fields when present (never invent missing ones).
        const body = live.body;
        const root =
          body && typeof body === 'object' && !Array.isArray(body)
            ? (body as Record<string, unknown>)
            : null;
        const bill =
          root && root.billSnapshot && typeof root.billSnapshot === 'object'
            ? (root.billSnapshot as DemoActiveDelivery['billSnapshot'])
            : null;
        if (bill) {
          setState((prev) => {
            const current = prev.runningById[orderId];
            if (!current) return prev;
            return mergeRunningDeliveryPatch(prev, orderId, { billSnapshot: bill });
          });
        }
        return local;
      } finally {
        mutationInFlightRef.current = false;
      }
    },
    [applyLocalConfirmPieceReview, approvalStatus, liveAuth, setState],
  );

  const applyLocalConfirmPayment = useCallback(
    (
      orderId: string,
      options: {
        paymentMode: CustomerPaymentMode;
        cashCollectedConfirmed?: boolean;
      },
    ): PaymentConfirmResult => {
      let result: PaymentConfirmResult = {
        ok: false,
        reason: 'missing_delivery',
        next: createInitialDemoOrders(),
      };
      setState((prev) => {
        result = confirmCustomerPayment(prev, orderId, options);
        return result.next;
      });
      return result;
    },
    [setState],
  );

  const confirmCustomerPaymentFn = useCallback(
    async (
      orderId: string,
      options: {
        paymentMode: CustomerPaymentMode;
        cashCollectedConfirmed?: boolean;
      },
    ): Promise<PaymentConfirmResult> => {
      const snapshot = stateRef.current;
      if (mutationInFlightRef.current) {
        return { ok: false, reason: 'busy', next: snapshot };
      }

      if (!liveAuth || approvalStatus !== 'approved') {
        return { ok: false, reason: 'api_failed', next: snapshot, message: 'A live approved driver session is required.' };
      }

      const preflight = confirmCustomerPayment(snapshot, orderId, options);
      if (!preflight.ok) {
        return preflight;
      }

      const amountPaise = preflight.record.amountPaise;
      if (amountPaise == null || !Number.isFinite(amountPaise) || amountPaise < 0) {
        return {
          ok: false,
          reason: 'pricing_unresolved',
          next: snapshot,
          message: 'Payable amount unavailable for live payment confirm.',
        };
      }

      mutationInFlightRef.current = true;
      try {
        const live = await confirmDriverPayment(orderId, {
          mode: options.paymentMode,
          amountPaise: Math.trunc(amountPaise),
        });
        captureContractShape({
          endpoint: `POST /api/driver/v1/orders/${orderId}/payment/confirm`,
          httpStatus: live.status,
          success: live.ok,
          body: live.body,
          notes: ['live payment confirm', `mode=${options.paymentMode}`],
        });
        if (!live.ok) {
          return {
            ok: false,
            reason: 'api_failed',
            next: stateRef.current,
            message: live.message ?? 'Payment confirm was rejected by the server.',
          };
        }
        return applyLocalConfirmPayment(orderId, options);
      } finally {
        mutationInFlightRef.current = false;
      }
    },
    [applyLocalConfirmPayment, approvalStatus, liveAuth],
  );

  const addProofPhotoFn = useCallback((orderId: string, uri: string): ProofPhotoResult => {
    let result: ProofPhotoResult = {
      ok: false,
      reason: 'missing_delivery',
      next: createInitialDemoOrders(),
    };
    setState((prev) => {
      result = addProofPhoto(prev, orderId, uri);
      return result.next;
    });
    return result;
  }, [setState]);

  const removeProofPhotoFn = useCallback(
    (orderId: string, photoId: string): ProofPhotoResult => {
      let result: ProofPhotoResult = {
        ok: false,
        reason: 'missing_delivery',
        next: createInitialDemoOrders(),
      };
      setState((prev) => {
        result = removeProofPhoto(prev, orderId, photoId);
        return result.next;
      });
      return result;
    },
    [setState],
  );

  const replaceProofPhotoFn = useCallback(
    (orderId: string, photoId: string, uri: string): ProofPhotoResult => {
      let result: ProofPhotoResult = {
        ok: false,
        reason: 'missing_delivery',
        next: createInitialDemoOrders(),
      };
      setState((prev) => {
        result = replaceProofPhoto(prev, orderId, photoId, uri);
        return result.next;
      });
      return result;
    },
    [setState],
  );

  const applyLocalConfirmProofPhotos = useCallback((orderId: string): ProofPhotoResult => {
    let result: ProofPhotoResult = {
      ok: false,
      reason: 'missing_delivery',
      next: createInitialDemoOrders(),
    };
    setState((prev) => {
      result = confirmProofPhotos(prev, orderId);
      return result.next;
    });
    return result;
  }, [setState]);

  const confirmProofPhotosFn = useCallback(
    async (orderId: string): Promise<ProofPhotoResult> => {
      const snapshot = stateRef.current;
      if (mutationInFlightRef.current) {
        return { ok: false, reason: 'busy', next: snapshot };
      }

      if (!liveAuth || approvalStatus !== 'approved') {
        return { ok: false, reason: 'api_failed', next: snapshot, message: 'A live approved driver session is required.' };
      }

      const delivery = snapshot.runningById[orderId];
      if (!delivery) {
        return { ok: false, reason: 'missing_delivery', next: snapshot };
      }
      const draft = delivery.proofPhotoDraft ?? [];
      if (draft.length < 1) {
        return { ok: false, reason: 'min_photos', next: snapshot };
      }

      // Local gates first (payment/stage) without committing confirmation.
      const preflight = confirmProofPhotos(snapshot, orderId);
      if (!preflight.ok) {
        return preflight;
      }

      mutationInFlightRef.current = true;
      try {
        const live = await uploadDriverDeliveryProof(
          orderId,
          draft.map((photo, index) => ({
            uri: photo.uri,
            fileName: `proof-${orderId}-${index + 1}.jpg`,
            mimeType: 'image/jpeg',
            capturedAt: photo.capturedAt,
          })),
        );
        captureContractShape({
          endpoint: `POST /api/driver/v1/orders/${orderId}/proof`,
          httpStatus: live.status,
          success: live.ok,
          body: live.body,
          notes: ['live proof upload', `photos=${draft.length}`],
        });
        if (!live.ok) {
          return {
            ok: false,
            reason: 'api_failed',
            next: stateRef.current,
            message: live.message ?? 'Proof upload was rejected by the server.',
          };
        }
        return applyLocalConfirmProofPhotos(orderId);
      } finally {
        mutationInFlightRef.current = false;
      }
    },
    [applyLocalConfirmProofPhotos, approvalStatus, liveAuth],
  );

  const verifyDeliveryOtp = useCallback(
    async (orderId: string, otp: string): Promise<DeliveryOtpResult> => {
      const snapshot = stateRef.current;
      if (mutationInFlightRef.current) {
        return { ok: false, reason: 'busy', next: snapshot };
      }

      if (!liveAuth || approvalStatus !== 'approved') {
        return { ok: false, reason: 'api_failed', next: snapshot, message: 'A live approved driver session is required.' };
      }

      const digits = otp.replace(/\s/g, '');
      if (!/^\d{4,8}$/.test(digits)) {
        return {
          ok: false,
          reason: 'invalid_otp',
          next: snapshot,
          message: 'Enter the 4–8 digit delivery OTP.',
        };
      }

      mutationInFlightRef.current = true;
      try {
        const live = await verifyDriverDeliveryOtp(orderId, { otp: digits });
        captureContractShape({
          endpoint: `POST /api/driver/v1/orders/${orderId}/delivery/verify-otp`,
          httpStatus: live.status,
          success: live.ok,
          body: live.body,
          notes: ['live delivery OTP — payload candidate {otp} UNVERIFIED'],
        });
        if (!live.ok) {
          return {
            ok: false,
            reason: 'api_failed',
            next: stateRef.current,
            message: live.message ?? 'Delivery OTP was rejected by the server.',
          };
        }
        let result: DeliveryOtpResult = {
      ok: false,
      reason: 'missing_delivery',
          next: stateRef.current,
    };
    setState((prev) => {
          result = markDeliveryOtpVerified(prev, orderId);
      return result.next;
    });
    return result;
      } finally {
        mutationInFlightRef.current = false;
      }
    },
    [approvalStatus, liveAuth, setState],
  );

  const applyLocalCompleteDelivery = useCallback(
    (
      timeLabel: string | undefined,
      options: {
        orderId?: string;
        paymentMode?: CustomerPaymentMode;
        cashCollectedConfirmed?: boolean;
      } | undefined,
      storeId: string | null,
    ): CompleteResult => {
      const box: { result: CompleteResult } = {
        result: { ok: false, reason: 'empty', next: createInitialDemoOrders() },
      };
      const label = timeLabel ?? formatNowLabel();
      setState((prev) => {
        // Pass through explicit orderId only — never substitute another running order for a stale id.
        box.result = completeActiveDelivery(prev, label, options);
        return box.result.next;
      });
      const { result } = box;
      if (result.ok) {
        const event = result.codCollectionEvent;
        if (event && storeId) {
          recordCollection({
            orderId: event.orderId,
            storeId,
            storeName: event.storeName,
            collectAmountLabel: event.collectAmount,
            driverEarningLabel: event.driverPayout,
            collectedAtLabel: label,
          });
        }
      }
      return result;
    },
    [recordCollection, setState],
  );

  const completeDelivery = useCallback(
    async (
      timeLabel?: string,
      options?: {
        orderId?: string;
        paymentMode?: CustomerPaymentMode;
        cashCollectedConfirmed?: boolean;
      },
    ): Promise<CompleteResult> => {
      const snapshot = stateRef.current;
      if (mutationInFlightRef.current) {
        return { ok: false, reason: 'busy', next: snapshot };
      }

      if (!liveAuth || approvalStatus !== 'approved') {
        return { ok: false, reason: 'api_failed', next: snapshot, message: 'A live approved driver session is required.' };
      }

      const preflight = completeActiveDelivery(
        snapshot,
        timeLabel ?? formatNowLabel(),
        options,
      );
      if (!preflight.ok) {
        return preflight;
      }

      const orderId = options?.orderId ?? preflight.historyEntry.id;
      mutationInFlightRef.current = true;
      try {
        const storeId = preflight.codCollectionEvent ? await fetchSettlementStoreId() : null;
        if (preflight.codCollectionEvent && !storeId) {
          return {
            ok: false, reason: 'api_failed', next: stateRef.current,
            message: 'Could not verify the store for cash reconciliation. Try again.',
          };
        }
        const gps = await readDeviceGpsFix();
        const live = await completeDriverOrder(orderId, {
          clientCompletedAt: new Date().toISOString(),
          ...(gps.ok ? { lat: gps.fix.lat, lng: gps.fix.lng } : {}),
          idempotencyKey: createOrderIdempotencyKey(orderId),
        });
        captureContractShape({
          endpoint: `POST /api/driver/v1/orders/${orderId}/complete`,
          httpStatus: live.status,
          success: live.ok,
          body: live.body,
          notes: [
            'live delivery complete',
            gps.ok ? 'real device GPS' : `gps_omit:${gps.reason}`,
          ],
        });
        if (!live.ok) {
          return {
            ok: false,
            reason: 'api_failed',
            next: stateRef.current,
            message: live.message ?? 'Delivery complete was rejected by the server.',
          };
        }
        finishedOrderIdsRef.current.add(orderId);
        return applyLocalCompleteDelivery(timeLabel, options, storeId);
      } finally {
        mutationInFlightRef.current = false;
      }
    },
    [applyLocalCompleteDelivery, approvalStatus, liveAuth],
  );

  const applyLocalReportIssue = useCallback(
    (input: {
      orderId: string;
      reason: DeliveryIssueReason;
      notes?: string;
      codCashRecorded?: boolean;
    }): ReportIssueResult => {
      let result: ReportIssueResult = {
        ok: false,
        reason: 'empty',
        next: createInitialDemoOrders(),
      };
      setState((prev) => {
        result = reportDeliveryIssue(prev, input);
        return result.next;
      });
      return result;
    },
    [setState],
  );

  const reportIssue = useCallback(
    async (input: {
      orderId: string;
      reason: DeliveryIssueReason;
      notes?: string;
      codCashRecorded?: boolean;
    }): Promise<ReportIssueResult> => {
      const snapshot = stateRef.current;
      if (mutationInFlightRef.current) {
        return { ok: false, reason: 'busy', next: snapshot };
      }

      if (!liveAuth || approvalStatus !== 'approved') {
        return { ok: false, reason: 'api_failed', next: snapshot, message: 'A live approved driver session is required.' };
      }

      // Local gate first — avoid posting when stage/notes are invalid.
      const preflight = reportDeliveryIssue(snapshot, input);
      if (!preflight.ok) {
        return preflight;
      }

      const policy = getIssuePolicy(input.reason);
      const action = policy.returnRequired
        ? 'return'
        : policy.retryEligible
          ? 'retry'
          : 'escalate';

      mutationInFlightRef.current = true;
      try {
        const live = await reportDriverOrderIssue(input.orderId, {
          reason: input.reason,
          notes: input.notes ?? '',
          action,
        });
        captureContractShape({
          endpoint: `POST /api/driver/v1/orders/${input.orderId}/issues`,
          httpStatus: live.status,
          success: live.ok,
          body: live.body,
          notes: ['live order issue', `action=${action}`],
        });
        if (!live.ok) {
          return {
            ok: false,
            reason: 'api_failed',
            next: stateRef.current,
            message: live.message ?? 'Issue report was rejected by the server.',
          };
        }
        return applyLocalReportIssue(input);
      } finally {
        mutationInFlightRef.current = false;
      }
    },
    [applyLocalReportIssue, approvalStatus, liveAuth],
  );

  const retryDelivery = useCallback((orderId: string): RetryDeliveryResult => {
    let result: RetryDeliveryResult = {
      ok: false,
      reason: 'empty',
      next: createInitialDemoOrders(),
    };
    setState((prev) => {
      result = retryActiveDelivery(prev, orderId);
      return result.next;
    });
    return result;
  }, [setState]);

  const applyLocalStartReturn = useCallback((orderId: string): StartReturnResult => {
    let result: StartReturnResult = {
      ok: false,
      reason: 'empty',
      next: createInitialDemoOrders(),
    };
    setState((prev) => {
      result = startReturnToStore(prev, orderId);
      return result.next;
    });
    return result;
  }, [setState]);

  const startReturn = useCallback(
    async (orderId: string): Promise<StartReturnResult> => {
      const snapshot = stateRef.current;
      if (mutationInFlightRef.current) {
        return { ok: false, reason: 'busy', next: snapshot };
      }
      if (!liveAuth || approvalStatus !== 'approved') {
        return { ok: false, reason: 'api_failed', next: snapshot, message: 'A live approved driver session is required.' };
      }

      const preflight = startReturnToStore(snapshot, orderId);
      if (!preflight.ok) {
        return preflight;
      }

      mutationInFlightRef.current = true;
      try {
        const live = await postDriverReturnAction(orderId, {
          action: 'start',
          toStage: 'return_initiated',
        });
        captureContractShape({
          endpoint: `POST /api/driver/v1/orders/${orderId}/return`,
          httpStatus: live.status,
          success: live.ok,
          body: live.body,
          notes: ['live return start'],
        });
        if (!live.ok) {
          return {
            ok: false,
            reason: 'api_failed',
            next: stateRef.current,
            message: live.message ?? 'Return start was rejected by the server.',
          };
        }
        return applyLocalStartReturn(orderId);
      } finally {
        mutationInFlightRef.current = false;
      }
    },
    [applyLocalStartReturn, approvalStatus, liveAuth],
  );

  const applyLocalAdvanceReturn = useCallback((orderId: string): AdvanceReturnResult => {
    let result: AdvanceReturnResult = {
      ok: false,
      reason: 'empty',
      next: createInitialDemoOrders(),
    };
    setState((prev) => {
      result = advanceReturnStage(prev, orderId);
      return result.next;
    });
    return result;
  }, [setState]);

  const advanceReturn = useCallback(
    async (orderId: string): Promise<AdvanceReturnResult> => {
      const snapshot = stateRef.current;
      if (mutationInFlightRef.current) {
        return { ok: false, reason: 'busy', next: snapshot };
      }
      if (!liveAuth || approvalStatus !== 'approved') {
        return { ok: false, reason: 'api_failed', next: snapshot, message: 'A live approved driver session is required.' };
      }

      const delivery = snapshot.runningById[orderId];
      const currentStage = delivery?.returnFlow?.stage;
      if (!currentStage) {
        return { ok: false, reason: 'no_return', next: snapshot };
      }
      const toStage = getNextReturnStage(currentStage);
      if (!toStage || toStage === 'return_completed') {
        return { ok: false, reason: currentStage === 'handover_pending' ? 'handover_required' : 'invalid', next: snapshot };
      }

      const preflight = advanceReturnStage(snapshot, orderId);
      if (!preflight.ok) {
        return preflight;
      }

      mutationInFlightRef.current = true;
      try {
        const live = await postDriverReturnAction(orderId, {
          action: 'advance',
          toStage,
        });
        captureContractShape({
          endpoint: `POST /api/driver/v1/orders/${orderId}/return`,
          httpStatus: live.status,
          success: live.ok,
          body: live.body,
          notes: ['live return advance', `toStage=${toStage}`],
        });
        if (!live.ok) {
          return {
            ok: false,
            reason: 'api_failed',
            next: stateRef.current,
            message: live.message ?? 'Return advance was rejected by the server.',
          };
        }
        return applyLocalAdvanceReturn(orderId);
      } finally {
        mutationInFlightRef.current = false;
      }
    },
    [applyLocalAdvanceReturn, approvalStatus, liveAuth],
  );

  const applyLocalCompleteReturn = useCallback(
    (
      orderId: string,
      handoverConfirmed: boolean,
      timeLabel: string | undefined,
      storeId: string | null,
    ): CompleteReturnResult => {
      const box: { result: CompleteReturnResult } = {
        result: { ok: false, reason: 'empty', next: createInitialDemoOrders() },
      };
      const label = timeLabel ?? formatNowLabel();
      setState((prev) => {
        box.result = completeReturnToStore(prev, label, {
          orderId,
          handoverConfirmed,
        });
        return box.result.next;
      });
      const { result } = box;
      if (result.ok) {
        const event = result.codDiscrepancyEvent;
        if (event && storeId) {
          recordDiscrepancy({
            orderId: event.orderId,
            storeId,
            storeName: event.storeName,
            amountLabel: event.amount,
            reason: 'cash_before_failed_delivery',
            note: event.note,
            createdAtLabel: label,
          });
        }
      }
      return result;
    },
    [recordDiscrepancy, setState],
  );

  const completeReturn = useCallback(
    async (
      orderId: string,
      handoverConfirmed: boolean,
      timeLabel?: string,
    ): Promise<CompleteReturnResult> => {
      const snapshot = stateRef.current;
      if (mutationInFlightRef.current) {
        return { ok: false, reason: 'busy', next: snapshot };
      }
      if (!liveAuth || approvalStatus !== 'approved') {
        return { ok: false, reason: 'api_failed', next: snapshot, message: 'A live approved driver session is required.' };
      }

      const preflight = completeReturnToStore(snapshot, timeLabel ?? formatNowLabel(), {
        orderId,
        handoverConfirmed,
      });
      if (!preflight.ok) {
        return preflight;
      }

      mutationInFlightRef.current = true;
      try {
        const storeId = preflight.codDiscrepancyEvent ? await fetchSettlementStoreId() : null;
        if (preflight.codDiscrepancyEvent && !storeId) {
          return {
            ok: false, reason: 'api_failed', next: stateRef.current,
            message: 'Could not verify the store for cash reconciliation. Try again.',
          };
        }
        // handoverCode omitted — existing UI has confirm checkbox only (field UNVERIFIED when absent).
        const live = await completeDriverReturn(orderId, {
          handoverConfirmed,
        });
        captureContractShape({
          endpoint: `POST /api/driver/v1/orders/${orderId}/return/complete`,
          httpStatus: live.status,
          success: live.ok,
          body: live.body,
          notes: ['live return complete'],
        });
        if (!live.ok) {
          return {
            ok: false,
            reason: 'api_failed',
            next: stateRef.current,
            message: live.message ?? 'Return complete was rejected by the server.',
          };
        }
        finishedOrderIdsRef.current.add(orderId);
        return applyLocalCompleteReturn(orderId, handoverConfirmed, timeLabel, storeId);
      } finally {
        mutationInFlightRef.current = false;
      }
    },
    [applyLocalCompleteReturn, approvalStatus, liveAuth],
  );

  const refreshHistory = useCallback(
    async (query?: DriverOrderHistoryQuery): Promise<string | null> => {
      if (!(liveAuth && approvalStatus === 'approved')) {
        setLiveHistoryNote(null);
        return null;
      }
      const result = await fetchOrderHistory(query);
      captureContractShape({
        endpoint: 'GET /api/driver/v1/orders/history',
        httpStatus: result.status,
        success: result.ok,
        body: result.body,
        notes: [
          'live order history',
          query?.from ? `from=${query.from}` : 'from=omit',
          query?.to ? `to=${query.to}` : 'to=omit',
          query?.cursor ? `cursor=${query.cursor}` : 'cursor=omit',
        ],
      });
      if (!result.ok) {
        setLiveHistoryNote(
          'Could not load delivery history. Please try again.',
        );
        setState((prev) => ({ ...prev, history: [] }));
        return null;
      }
      const mapped = mapDriverOrderHistory(result.body);
      setLiveHistoryNote(mapped.length > 0 ? null : 'No deliveries found for these dates.');
      setState((prev) => ({
        ...prev,
        history: mapped,
      }));
      const root =
        result.body && typeof result.body === 'object' && !Array.isArray(result.body)
          ? (result.body as Record<string, unknown>)
          : null;
      const nextCursor =
        root && typeof root.nextCursor === 'string' && root.nextCursor.trim()
          ? root.nextCursor.trim()
          : root && typeof root.NextCursor === 'string' && root.NextCursor.trim()
            ? root.NextCursor.trim()
            : null;
      return nextCursor;
    },
    [approvalStatus, liveAuth, setState],
  );

  const escalateIssue = useCallback((orderId: string): EscalateIssueResult => {
    let result: EscalateIssueResult = {
      ok: false,
      reason: 'empty',
      next: createInitialDemoOrders(),
    };
    setState((prev) => {
      result = escalateDeliveryIssue(prev, orderId);
      return result.next;
    });
    return result;
  }, [setState]);

  const recordContactAttempt = useCallback(
    (input: {
      orderId: string;
      reason: CustomerCallReason;
      notes?: string;
    }): RecordContactResult => {
      let result: RecordContactResult = {
        ok: false,
        reason: 'empty',
        next: createInitialDemoOrders(),
      };
      setState((prev) => {
        result = recordCustomerContactAttempt(prev, input);
        return result.next;
      });
      return result;
    },
    [setState],
  );

  const cancelAssignmentRefresh = useCallback(() => {
    assignmentRefreshSequenceRef.current += 1;
    assignmentRequestRef.current?.abort();
    assignmentRequestRef.current = null;
  }, []);

  const refreshLiveAssignments = useCallback(async (
    trigger: 'eligible' | 'resume' | 'poll' | 'manual' | 'revalidate',
  ) => {
    if (trigger === 'poll' && assignmentRequestRef.current) return;
    cancelAssignmentRefresh();
    const request = new AbortController();
    assignmentRequestRef.current = request;
    const requestSequence = assignmentRefreshSequenceRef.current;
    const mutationVersion = assignmentMutationVersionRef.current;
    try {
      const result = await fetchOrderAssignments({ status: 'all' }, { signal: request.signal });
      const applicable = !request.signal.aborted && shouldApplyAssignmentFeedResponse({
        requestSequence,
        latestRequestSequence: assignmentRefreshSequenceRef.current,
        mutationVersionAtRequest: mutationVersion,
        currentMutationVersion: assignmentMutationVersionRef.current,
      });
      if (!applicable) return;
      if (!result.ok) {
        setLiveAssignmentsNote('Could not refresh orders. Please try again.');
        return;
      }
      const available = filterResolvedLiveAssignments(
        mapDriverAssignmentsToOffers(result.body), resolvedAssignmentIdentitiesRef.current,
      );
      setLiveAssignmentsNote(null);
      setState((prev) => ({ ...prev, available }));
      restorableOrderIdsRef.current = new Set(getAcceptedAssignmentOrderIds(result.body));
      if (trigger !== 'revalidate') {
        for (const orderId of restorableOrderIdsRef.current) {
          if (!stateRef.current.runningById[orderId] &&
              !stateRef.current.history.some((entry) => entry.id === orderId)) {
            void refreshOrderDetail(orderId);
          }
        }
      }
      return true;
    } finally {
      if (assignmentRequestRef.current === request) assignmentRequestRef.current = null;
    }
  }, [cancelAssignmentRefresh, refreshOrderDetail, setState]);

  const feedEligible = liveAuth && isCheckedIn && approvalStatus === 'approved';

  const accept = useCallback(
    async (
      orderId: string,
      checkedIn: boolean,
      assignment?: AssignmentReference,
    ): Promise<AcceptResult> => {
      const snapshot = stateRef.current;
      if (mutationInFlightRef.current) {
        return { ok: false, reason: 'busy', next: snapshot };
      }

      if (!feedEligible) {
        return {
          ok: false,
          reason: 'api_failed',
          next: snapshot,
          message: 'A live approved driver session is required to accept this order.',
        };
      }

      const initialOffer = snapshot.available.find((offer) =>
        offerMatchesReference(offer, orderId, assignment),
      );
      const offerKey = initialOffer && getDriverAssignmentIdentity(initialOffer);
      if (!offerKey) return { ok: false, reason: 'missing', next: snapshot };
      const reference = { offerKey };

      mutationInFlightRef.current = true;
      try {
        const verified = await refreshLiveAssignments('revalidate');
        const fresh = stateRef.current;
        const selectedOffer = verified && fresh.available.find((offer) =>
          offerMatchesReference(offer, orderId, reference),
        );
        if (!selectedOffer) {
          return {
            ok: false, reason: 'api_failed', next: fresh,
            message: 'This offer may have changed. Refresh orders and try again.',
          };
        }
        const preflight = acceptDemoOrder(fresh, orderId, checkedIn, reference, true);
        if (!preflight.ok) return preflight;

        const live = await acceptDriverOrder(orderId, {
          checkedIn,
          clientAcceptedAt: new Date().toISOString(),
          idempotencyKey: createOrderIdempotencyKey(orderId),
        });
        if (!live.ok) {
          return {
            ok: false,
            reason: 'api_failed',
            next: stateRef.current,
            message: 'Could not accept this order. Refresh orders and try again.',
          };
        }

        resolvedAssignmentIdentitiesRef.current.add(offerKey);
        assignmentMutationVersionRef.current += 1;

        let local = applyLocalAccept(
          orderId,
          checkedIn,
          reference,
          selectedOffer,
          true,
        );
        if (!local.ok && local.reason === 'already_accepted') {
          // Server + local already have the order — continue to detail + navigate.
          local = { ok: true, next: local.next, navigateToActive: true };
        } else if (!local.ok) {
          return local;
        }

        finishedOrderIdsRef.current.delete(orderId);
        const acceptedDetails = mapDriverOrderDetailToDeliveryPatch(live.body, orderId);
        if (acceptedDetails) {
          applyOrderDetails(orderId, acceptedDetails);
          setOrderDetailsById((prev) => ({
            ...prev,
            [orderId]: { status: 'idle', details: acceptedDetails },
          }));
        }
        void refreshOrderDetail(orderId);
        return local.ok
          ? local
          : { ok: true, next: stateRef.current, navigateToActive: true };
      } finally {
        mutationInFlightRef.current = false;
      }
    },
    [applyLocalAccept, applyOrderDetails, feedEligible, refreshLiveAssignments, refreshOrderDetail],
  );

  const decline = useCallback(
    async (orderId: string, assignment?: AssignmentReference): Promise<DeclineResult> => {
      const snapshot = stateRef.current;
      if (mutationInFlightRef.current) {
        return { ok: false, reason: 'busy', next: snapshot };
      }

      if (!feedEligible) {
        return { ok: false, reason: 'api_failed', next: snapshot, message: 'A live approved driver session is required.' };
      }

      const initialOffer = snapshot.available.find((offer) =>
        offerMatchesReference(offer, orderId, assignment),
      );
      const offerKey = initialOffer && getDriverAssignmentIdentity(initialOffer);
      if (!offerKey) return { ok: false, reason: 'missing', next: snapshot };
      const reference = { offerKey };

      mutationInFlightRef.current = true;
      try {
        const verified = await refreshLiveAssignments('revalidate');
        const fresh = stateRef.current;
        const selectedOffer = verified && fresh.available.find((offer) =>
          offerMatchesReference(offer, orderId, reference),
        );
        if (!selectedOffer) {
          return {
            ok: false, reason: 'api_failed', next: fresh,
            message: 'This offer may have changed. Refresh orders and try again.',
          };
        }
        const preflight = declineDemoOrder(fresh, orderId, reference);
        if (!preflight.ok) return preflight;

        const live = await rejectDriverOrder(orderId, {
          reason: POSTMAN_CANDIDATE_REJECT_REASON,
          notes: '',
        });
        if (!live.ok) {
          return {
            ok: false,
            reason: 'api_failed',
            next: stateRef.current,
            message: 'Could not decline this order. Refresh orders and try again.',
          };
        }
        resolvedAssignmentIdentitiesRef.current.add(offerKey);
        assignmentMutationVersionRef.current += 1;
        return applyLocalDecline(orderId, reference, selectedOffer);
      } finally {
        mutationInFlightRef.current = false;
      }
    },
    [applyLocalDecline, feedEligible, refreshLiveAssignments],
  );

  const refresh = useCallback(async (checkedIn = true) => {
    if (!checkedIn) {
      cancelAssignmentRefresh();
      restorableOrderIdsRef.current.clear();
      setState(clearVisibleOffersOnCheckout);
      setLiveAssignmentsNote(null);
      return;
    }
    if (feedEligible) await refreshLiveAssignments('manual');
  }, [cancelAssignmentRefresh, feedEligible, refreshLiveAssignments, setState]);

  const releaseBusy = useCallback(() => {
    setState(clearBusyOrder);
  }, [setState]);

  const onDutyCheckOut = useCallback(() => {
    refresh(false);
  }, [refresh]);

  useEffect(() => {
    if (!feedEligible) {
      const clear = setTimeout(() => refresh(false), 0);
      return () => clearTimeout(clear);
    }

    let appState = AppState.currentState;
    void refreshLiveAssignments('eligible');
    const poll = setInterval(() => {
      if (appState == null || appState === 'active') void refreshLiveAssignments('poll');
    }, 20_000);
    const subscription = AppState.addEventListener('change', (next: AppStateStatus) => {
      if (next === 'active' && appState !== 'active') void refreshLiveAssignments('resume');
      appState = next;
    });
    return () => {
      clearInterval(poll);
      subscription.remove();
      cancelAssignmentRefresh();
    };
  }, [cancelAssignmentRefresh, feedEligible, refresh, refreshLiveAssignments]);

  const resetOrdersSession = useCallback(() => {
    mutationInFlightRef.current = false;
    for (const request of detailRequestsInFlightRef.current.values()) request.abort();
    detailRequestsInFlightRef.current.clear();
    restorableOrderIdsRef.current.clear();
    finishedOrderIdsRef.current.clear();
    cancelAssignmentRefresh();
    assignmentMutationVersionRef.current += 1;
    resolvedAssignmentIdentitiesRef.current.clear();
    setLiveAssignmentsNote(null);
    setLiveHistoryNote(null);
    setOrderDetailsById({});
    setState(createInitialDemoOrders);
  }, [cancelAssignmentRefresh, setState]);

  useEffect(
    () =>
      addSessionTeardownListener(() => {
        resetOrdersSession();
      }),
    [resetOrdersSession],
  );

  const value = useMemo<DemoOrdersContextValue>(
    () => ({
      available: state.available,
      acceptedIds: state.acceptedIds,
      declinedIds: state.declinedIds,
      expiredIds: state.expiredIds,
      busyOrderId: state.busyOrderId,
      transitionLock: state.transitionLock,
      latestAcceptedId: getLatestAcceptedId(state),
      overview: getDemoOrdersOverview(state),
      runningById: state.runningById,
      runningOrderIds: state.runningOrderIds,
      selectedOrderId: state.selectedOrderId,
      runningCount: countRunningOrders(state),
      activeDelivery: state.activeDelivery,
      history: state.history,
      orderDetailsById,
      refreshOrderDetail,
      accept,
      selectOrder,
      decline,
      expire,
      renewDeadline,
      advanceStage,
      verifyPickup,
      ensurePieceReviewDraft: ensurePieceReviewDraftFn,
      setPieceReviewQty,
      setPieceRejection,
      confirmPieceReview: confirmPieceReviewFn,
      confirmCustomerPayment: confirmCustomerPaymentFn,
      addProofPhoto: addProofPhotoFn,
      removeProofPhoto: removeProofPhotoFn,
      replaceProofPhoto: replaceProofPhotoFn,
      confirmProofPhotos: confirmProofPhotosFn,
      verifyDeliveryOtp,
      completeDelivery,
      reportIssue,
      retryDelivery,
      startReturn,
      advanceReturn,
      completeReturn,
      escalateIssue,
      recordContactAttempt,
      refresh,
      refreshHistory,
      liveAssignmentsNote,
      liveHistoryNote,
      releaseBusy,
      onDutyCheckOut,
    }),
    [
      state,
      orderDetailsById,
      refreshOrderDetail,
      liveAssignmentsNote,
      liveHistoryNote,
      accept,
      selectOrder,
      decline,
      expire,
      renewDeadline,
      advanceStage,
      verifyPickup,
      ensurePieceReviewDraftFn,
      setPieceReviewQty,
      setPieceRejection,
      confirmPieceReviewFn,
      confirmCustomerPaymentFn,
      addProofPhotoFn,
      removeProofPhotoFn,
      replaceProofPhotoFn,
      confirmProofPhotosFn,
      verifyDeliveryOtp,
      completeDelivery,
      reportIssue,
      retryDelivery,
      startReturn,
      advanceReturn,
      completeReturn,
      escalateIssue,
      recordContactAttempt,
      refresh,
      refreshHistory,
      releaseBusy,
      onDutyCheckOut,
    ],
  );

  return <DemoOrdersContext.Provider value={value}>{children}</DemoOrdersContext.Provider>;
}

export function useDemoOrders() {
  const ctx = useContext(DemoOrdersContext);
  if (!ctx) {
    throw new Error('useDemoOrders must be used within DemoOrdersProvider');
  }
  return ctx;
}
