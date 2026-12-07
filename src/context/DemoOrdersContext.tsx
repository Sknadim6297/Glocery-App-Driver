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
import { readDeviceGpsFix } from '@/location/readDeviceGpsFix';
import {
  filterResolvedLiveAssignments,
  getTargetAssignmentDiagnostics,
  getDriverAssignmentIdentity,
  mapDriverAssignmentsToOffers,
  retainPresentUnidentifiedResolutions,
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
import { isLiveDriverAuthEnabled, LIVE_DRIVER_API_ENABLED } from '@/api/mode';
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
import type { DemoOrderLineItem } from '@/constants/assignedOrderDemo';
import { DEMO_ASSIGNED_STORE } from '@/constants/dutyDemo';
import { UI_PREVIEW_MODE } from '@/constants/preview';
import { useCodLedger } from '@/context/CodLedgerContext';
import { useDemoDuty } from '@/context/DemoDutyContext';
import {
  acceptDemoOrder,
  advanceDeliveryStage,
  advanceReturnStage,
  beginDemoAssignmentWaiting,
  clearBusyOrder,
  clearVisibleOffersOnCheckout,
  completeActiveDelivery,
  completeReturnToStore,
  createInitialDemoOrders,
  declineDemoOrder,
  DEMO_ASSIGNMENT_DELAY_MS,
  escalateDeliveryIssue,
  expireDemoOrder,
  getDemoOrdersOverview,
  countRunningOrders,
  getLatestAcceptedId,
  hasEligibleDemoAssignment,
  introduceNextDemoAssignment,
  markDeliveryOtpVerified,
  markPickupVerifiedAfterServer,
  mergeRunningDeliveryPatch,
  peekNextDeliveryStageForOrder,
  recordCustomerContactAttempt,
  verifyDeliveryOtpLocally,
  refreshDemoOrders,
  renewOfferDeadline,
  reportDeliveryIssue,
  retryActiveDelivery,
  selectRunningOrder,
  shouldScheduleDemoAssignment,
  startReturnToStore,
  sweepExpiredOffers,
  verifyAllActiveBagsPreview,
  verifyActiveDeliveryBag,
  ensurePieceReviewDraft,
  setPieceReviewItemQty,
  setPieceRejectionReason,
  confirmPieceReview,
  confirmCustomerPayment,
  addProofPhoto,
  removeProofPhoto,
  replaceProofPhoto,
  confirmProofPhotos,
  recordActiveDeliveryProof,
  type AcceptResult,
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
  type RecordProofResult,
  type ReportIssueResult,
  type RetryDeliveryResult,
  type StartReturnResult,
  type VerifyBagResult,
} from '@/orders/demoOrderState';

/** Postman candidate reject reason until the request UI collects a taxonomy. */
const POSTMAN_CANDIDATE_REJECT_REASON = 'too_far';
const TARGET_ASSIGNMENT_DIAGNOSTIC_ORDER_ID = 'A201B92CD5D9E467285';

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
  verifyBagPreview: (orderId: string, code: string) => VerifyBagResult | Promise<VerifyBagResult>;
  /** DEVELOPMENT-ONLY test helper — mark pickup verified. */
  verifyAllBagsPreview: () => void;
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
      demoScanPayConfirmed?: boolean;
    },
  ) => PaymentConfirmResult | Promise<PaymentConfirmResult>;
  addProofPhoto: (orderId: string, uri: string) => ProofPhotoResult;
  removeProofPhoto: (orderId: string, photoId: string) => ProofPhotoResult;
  replaceProofPhoto: (orderId: string, photoId: string, uri: string) => ProofPhotoResult;
  confirmProofPhotos: (orderId: string) => ProofPhotoResult | Promise<ProofPhotoResult>;
  verifyDeliveryOtp: (orderId: string, otp: string) => DeliveryOtpResult | Promise<DeliveryOtpResult>;
  /** DEVELOPMENT-ONLY proof photo simulation (F0). */
  recordProofPreview: (orderId: string) => RecordProofResult;
  completeDelivery: (
    timeLabel?: string,
    options?: {
      orderId?: string;
      paymentMode?: CustomerPaymentMode;
      cashCollectedConfirmed?: boolean;
      demoScanPayConfirmed?: boolean;
      proofPhotoVerified?: boolean;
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
  onDutyCheckIn: () => void;
  onDutyCheckOut: () => void;
};

export type DriverOrderDetailLoadState = {
  status: 'idle' | 'loading' | 'loaded' | 'error';
  details?: DriverOrderDetailPatch;
  error?: string;
};

const DemoOrdersContext = createContext<DemoOrdersContextValue | null>(null);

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
  if (offer.id !== orderId) return false;
  if (reference?.assignmentId) return offer.assignmentId === reference.assignmentId;
  if (reference?.assignmentVersion) return offer.assignmentVersion === reference.assignmentVersion;
  return true;
}

function asDeliveryItems(
  items: DriverOrderDetailItem[] | undefined,
): DemoOrderLineItem[] | undefined {
  if (!items?.length) return undefined;
  const converted: DemoOrderLineItem[] = [];
  for (const item of items) {
    if (!item.name || item.qty == null) return undefined;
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
  const [state, setState] = useState<DemoOrdersSnapshot>(() => {
    const boot = createInitialDemoOrders();
    // Live/auth-test must not boot with demo history seed shown as backend data.
    return liveAuth ? { ...boot, history: [] } : boot;
  });
  const [liveAssignmentsNote, setLiveAssignmentsNote] = useState<string | null>(null);
  const [liveHistoryNote, setLiveHistoryNote] = useState<string | null>(null);
  const [orderDetailsById, setOrderDetailsById] = useState<
    Record<string, DriverOrderDetailLoadState>
  >({});
  const { recordCollection, recordDiscrepancy } = useCodLedger();
  const { isCheckedIn, approvalStatus } = useDemoDuty();
  const assignmentTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isCheckedInRef = useRef(isCheckedIn);
  const stateRef = useRef(state);
  const mutationInFlightRef = useRef(false);
  const assignmentRefreshSequenceRef = useRef(0);
  const assignmentMutationVersionRef = useRef(0);
  const detailRequestsInFlightRef = useRef(new Set<string>());
  const resolvedAssignmentIdentitiesRef = useRef(new Set<string>());
  const resolvedUnidentifiedOrderIdsRef = useRef(new Set<string>());
  const assignmentDiagnosticFingerprintRef = useRef<string | null>(null);

  const clearAssignmentTimer = useCallback(() => {
    if (assignmentTimerRef.current != null) {
      clearTimeout(assignmentTimerRef.current);
      assignmentTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    isCheckedInRef.current = isCheckedIn;
  }, [isCheckedIn]);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const applyLocalAccept = useCallback((
    orderId: string,
    checkedIn: boolean,
    reference?: AssignmentReference,
    fallbackOffer?: DemoOrderRequest,
    allowPreviouslyAcceptedOrder = false,
    includeDemoDetails = !LIVE_DRIVER_API_ENABLED,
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
        includeDemoDetails,
      );
      return result.ok ? result.next : prev;
    });
    return result;
  }, []);

  const refreshOrderDetail = useCallback(async (orderId: string): Promise<void> => {
    if (!LIVE_DRIVER_API_ENABLED || detailRequestsInFlightRef.current.has(orderId)) return;
    detailRequestsInFlightRef.current.add(orderId);
    setOrderDetailsById((prev) => ({
      ...prev,
      [orderId]: { ...prev[orderId], status: 'loading', error: undefined },
    }));

    try {
      const detail = await fetchOrderDetail(orderId);
      captureContractShape({
        endpoint: `GET /api/driver/v1/orders/${orderId}`,
        httpStatus: detail.status,
        success: detail.ok,
        body: detail.body,
        notes: ['post-accept order detail', `pathOrderId=${orderId}`],
      });
      if (!detail.ok) {
        throw new Error(detail.message ?? detail.errorCode ?? `Order details failed (${detail.status})`);
      }

      const patch = mapDriverOrderDetailToDeliveryPatch(detail.body);
      if (!patch) {
        throw new Error('The order details response contained no usable order fields.');
      }

      setOrderDetailsById((prev) => ({
        ...prev,
        [orderId]: { status: 'loaded', details: patch },
      }));

      const { items: apiItems, ...fields } = patch;
      const items = asDeliveryItems(apiItems);
      const deliveryPatch: Partial<DemoActiveDelivery> = { ...fields };
      if (items) deliveryPatch.items = items;
      setState((prev) => mergeRunningDeliveryPatch(prev, orderId, deliveryPatch));
    } catch (error) {
      const message =
        error instanceof Error && error.message.trim()
          ? error.message
          : 'Unable to load order details. Check your connection and retry.';
      setOrderDetailsById((prev) => ({
        ...prev,
        [orderId]: { ...prev[orderId], status: 'error', error: message },
      }));
    } finally {
      detailRequestsInFlightRef.current.delete(orderId);
    }
  }, []);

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
  }, []);

  const accept = useCallback(
    async (
      orderId: string,
      checkedIn: boolean,
      assignment?: AssignmentReference,
    ): Promise<AcceptResult> => {
      const snapshot = stateRef.current;
      const selectedOffer = snapshot.available.find((offer) =>
        offerMatchesReference(offer, orderId, assignment),
      );
      const reference = assignment ?? (selectedOffer
        ? {
            assignmentId: selectedOffer.assignmentId,
            assignmentVersion: selectedOffer.assignmentVersion,
          }
        : undefined);
      if (mutationInFlightRef.current) {
        return { ok: false, reason: 'busy', next: snapshot };
      }

      if (!LIVE_DRIVER_API_ENABLED) {
        // Bypass / demo: local UI only — never report live Success.
        return applyLocalAccept(orderId, checkedIn);
      }
      if (approvalStatus !== 'approved') {
        return {
          ok: false,
          reason: 'api_failed',
          next: snapshot,
          message: 'A live approved driver session is required to accept this order.',
        };
      }

      mutationInFlightRef.current = true;
      try {
        const live = await acceptDriverOrder(orderId, {
          checkedIn,
          clientAcceptedAt: new Date().toISOString(),
          idempotencyKey: createOrderIdempotencyKey(orderId),
        });
        captureContractShape({
          endpoint: `POST /api/driver/v1/orders/${orderId}/accept`,
          httpStatus: live.status,
          success: live.ok,
          body: live.body,
          notes: [
            'live order accept',
            `pathOrderId=${orderId}`,
            live.message ? `message=${live.message}` : 'message=omit',
            live.errorCode ? `errorCode=${live.errorCode}` : 'errorCode=omit',
          ],
        });
        if (!live.ok) {
          return {
            ok: false,
            reason: 'api_failed',
            next: stateRef.current,
            message: live.message ?? live.errorCode ?? `Accept failed (${live.status})`,
          };
        }

        const identity = selectedOffer ? getDriverAssignmentIdentity(selectedOffer) : null;
        if (identity) {
          resolvedAssignmentIdentitiesRef.current.add(identity);
        } else {
          resolvedUnidentifiedOrderIdsRef.current.add(orderId);
        }
        assignmentMutationVersionRef.current += 1;

        let local = applyLocalAccept(
          orderId,
          checkedIn,
          reference,
          selectedOffer,
          true,
          false,
        );
        if (!local.ok && local.reason === 'already_accepted') {
          // Server + local already have the order — continue to detail + navigate.
          local = { ok: true, next: local.next, navigateToActive: true };
        } else if (!local.ok) {
          return local;
        }

        void refreshOrderDetail(orderId);
        return local.ok
          ? local
          : { ok: true, next: stateRef.current, navigateToActive: true };
      } finally {
        mutationInFlightRef.current = false;
      }
    },
    [applyLocalAccept, approvalStatus, refreshOrderDetail],
  );

  const decline = useCallback(
    async (orderId: string, assignment?: AssignmentReference): Promise<DeclineResult> => {
      const snapshot = stateRef.current;
      const selectedOffer = snapshot.available.find((offer) =>
        offerMatchesReference(offer, orderId, assignment),
      );
      const reference = assignment ?? (selectedOffer
        ? {
            assignmentId: selectedOffer.assignmentId,
            assignmentVersion: selectedOffer.assignmentVersion,
          }
        : undefined);
      if (mutationInFlightRef.current) {
        return { ok: false, reason: 'busy', next: snapshot };
      }

      const callLiveReject = liveAuth && approvalStatus === 'approved';
      if (!callLiveReject) {
        return applyLocalDecline(orderId);
      }

      mutationInFlightRef.current = true;
      try {
        const live = await rejectDriverOrder(orderId, {
          reason: POSTMAN_CANDIDATE_REJECT_REASON,
          notes: '',
        });
        captureContractShape({
          endpoint: `POST /api/driver/v1/orders/${orderId}/reject`,
          httpStatus: live.status,
          success: live.ok,
          body: live.body,
          notes: ['live order reject', `reason=${POSTMAN_CANDIDATE_REJECT_REASON}`],
        });
        if (!live.ok) {
          return {
            ok: false,
            reason: 'api_failed',
            next: stateRef.current,
            message: live.message ?? live.errorCode ?? `Reject failed (${live.status})`,
          };
        }
        const identity = selectedOffer ? getDriverAssignmentIdentity(selectedOffer) : null;
        if (identity) {
          resolvedAssignmentIdentitiesRef.current.add(identity);
        } else {
          resolvedUnidentifiedOrderIdsRef.current.add(orderId);
        }
        assignmentMutationVersionRef.current += 1;
        return applyLocalDecline(orderId, reference, selectedOffer);
      } finally {
        mutationInFlightRef.current = false;
      }
    },
    [applyLocalDecline, approvalStatus, liveAuth],
  );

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
  }, []);

  const renewDeadline = useCallback((orderId: string) => {
    setState((prev) => renewOfferDeadline(prev, orderId));
  }, []);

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
  }, [state.available.length]);

  // LOCAL DEMO ONLY — never while live driver auth/test is on (no mock orders for live tests).
  useEffect(() => {
    clearAssignmentTimer();

    if (liveAuth || !isCheckedIn) {
      return;
    }

    const snapshot = stateRef.current;
    const shouldSchedule = shouldScheduleDemoAssignment({
      localDemoMode: UI_PREVIEW_MODE && !liveAuth,
      isCheckedIn,
      availableCount: snapshot.available.length,
      hasEligibleAssignment: hasEligibleDemoAssignment(snapshot),
      timerPending: false,
    });

    if (!shouldSchedule) {
      return;
    }

    assignmentTimerRef.current = setTimeout(() => {
      assignmentTimerRef.current = null;
      if (liveAuth || !UI_PREVIEW_MODE || !isCheckedInRef.current) return;
      setState((prev) => introduceNextDemoAssignment(prev).next);
    }, DEMO_ASSIGNMENT_DELAY_MS);

    return () => {
      clearAssignmentTimer();
    };
  }, [
    liveAuth,
    isCheckedIn,
    state.available.length,
    state.acceptedIds.length,
    state.declinedIds.length,
    state.expiredIds.length,
    state.runningOrderIds.length,
    clearAssignmentTimer,
  ]);

  useEffect(() => {
    return () => {
      clearAssignmentTimer();
    };
  }, [clearAssignmentTimer]);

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
  }, []);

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
  }, []);

  const advanceStage = useCallback(
    async (orderId?: string): Promise<AdvanceResult> => {
      const snapshot = stateRef.current;
      if (mutationInFlightRef.current) {
        return { ok: false, reason: 'busy', next: snapshot };
      }

      const callLiveStage = liveAuth && approvalStatus === 'approved';
      if (!callLiveStage) {
        // Bypass keeps local stage UI; live Success is never invented.
        return applyLocalAdvanceStage(orderId);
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

  const applyLocalVerifyBag = useCallback((orderId: string, qrPayload: string): VerifyBagResult => {
    let result: VerifyBagResult = {
      ok: false,
      reason: 'missing_delivery',
      next: createInitialDemoOrders(),
      simulation: 'qr_preview',
    };
    setState((prev) => {
      result = verifyActiveDeliveryBag(prev, orderId, qrPayload);
      return result.next;
    });
    return result;
  }, []);

  const verifyBagPreview = useCallback(
    async (orderId: string, qrPayload: string): Promise<VerifyBagResult> => {
      const snapshot = stateRef.current;
      if (mutationInFlightRef.current) {
        return { ok: false, reason: 'busy', next: snapshot, simulation: 'live_api' };
      }

      if (!LIVE_DRIVER_API_ENABLED) {
        return applyLocalVerifyBag(orderId, qrPayload);
      }
      if (approvalStatus !== 'approved') {
        return {
          ok: false,
          reason: 'api_failed',
          next: snapshot,
          simulation: 'live_api',
          message: 'A live approved driver session is required to verify pickup.',
        };
      }

      const delivery = snapshot.runningById[orderId];
      if (!delivery) {
        return { ok: false, reason: 'missing_delivery', next: snapshot, simulation: 'live_api' };
      }
      if (delivery.stage !== 'arrived_pickup' && delivery.stage !== 'accepted') {
        return { ok: false, reason: 'not_at_pickup', next: snapshot, simulation: 'live_api' };
      }
      if (delivery.previewPickupVerified) {
        return { ok: false, reason: 'already_verified', next: snapshot, simulation: 'live_api' };
      }

      const code = qrPayload.trim();
      if (!code) {
        return { ok: false, reason: 'unknown_payload', next: snapshot, simulation: 'live_api' };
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
            simulation: 'live_api',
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
          simulation: 'live_api',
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
    [applyLocalVerifyBag, approvalStatus],
  );

  const verifyAllBagsPreview = useCallback(() => {
    setState((prev) => verifyAllActiveBagsPreview(prev, prev.selectedOrderId ?? undefined));
  }, []);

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
  }, []);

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
    [],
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
    [],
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
  }, []);

  const confirmPieceReviewFn = useCallback(
    async (orderId: string): Promise<PieceReviewResult> => {
      const snapshot = stateRef.current;
      if (mutationInFlightRef.current) {
        return { ok: false, reason: 'busy', next: snapshot };
      }

      const callLive = liveAuth && approvalStatus === 'approved';
      if (!callLive) {
        return applyLocalConfirmPieceReview(orderId);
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
    [applyLocalConfirmPieceReview, approvalStatus, liveAuth],
  );

  const applyLocalConfirmPayment = useCallback(
    (
      orderId: string,
      options: {
        paymentMode: CustomerPaymentMode;
        cashCollectedConfirmed?: boolean;
        demoScanPayConfirmed?: boolean;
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
    [],
  );

  const confirmCustomerPaymentFn = useCallback(
    async (
      orderId: string,
      options: {
        paymentMode: CustomerPaymentMode;
        cashCollectedConfirmed?: boolean;
        demoScanPayConfirmed?: boolean;
      },
    ): Promise<PaymentConfirmResult> => {
      const snapshot = stateRef.current;
      if (mutationInFlightRef.current) {
        return { ok: false, reason: 'busy', next: snapshot };
      }

      const callLive = liveAuth && approvalStatus === 'approved';
      if (!callLive) {
        return applyLocalConfirmPayment(orderId, options);
      }

      // Live path never posts demo_scan_pay (excluded from PROPOSED production modes).
      if (options.paymentMode === 'demo_scan_pay') {
        return {
          ok: false,
          reason: 'payment_mode_required',
          next: snapshot,
          message: 'Demo Scan & Pay is not available for live payment confirm.',
        };
      }
      if (options.paymentMode !== 'cash' && options.paymentMode !== 'prepaid') {
        return { ok: false, reason: 'payment_mode_required', next: snapshot };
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
  }, []);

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
    [],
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
    [],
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
  }, []);

  const confirmProofPhotosFn = useCallback(
    async (orderId: string): Promise<ProofPhotoResult> => {
      const snapshot = stateRef.current;
      if (mutationInFlightRef.current) {
        return { ok: false, reason: 'busy', next: snapshot };
      }

      const callLive = liveAuth && approvalStatus === 'approved';
      if (!callLive) {
        return applyLocalConfirmProofPhotos(orderId);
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

      const callLive = liveAuth && approvalStatus === 'approved';
      if (!callLive) {
        let result: DeliveryOtpResult = {
          ok: false,
          reason: 'invalid_otp',
          next: snapshot,
        };
        setState((prev) => {
          result = verifyDeliveryOtpLocally(prev, orderId, otp);
          return result.next;
        });
        return result;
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
    [approvalStatus, liveAuth],
  );

  const recordProofPreview = useCallback((orderId: string): RecordProofResult => {
    let result: RecordProofResult = {
      ok: false,
      reason: 'missing_delivery',
      next: createInitialDemoOrders(),
      simulation: 'proof_preview',
    };
    setState((prev) => {
      result = recordActiveDeliveryProof(prev, orderId);
      return result.next;
    });
    return result;
  }, []);

  const applyLocalCompleteDelivery = useCallback(
    (
      timeLabel?: string,
      options?: {
        orderId?: string;
        paymentMode?: CustomerPaymentMode;
        cashCollectedConfirmed?: boolean;
        demoScanPayConfirmed?: boolean;
        proofPhotoVerified?: boolean;
      },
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
        if (event) {
          recordCollection({
            orderId: event.orderId,
            storeId: DEMO_ASSIGNED_STORE.id,
            storeName: event.storeName || DEMO_ASSIGNED_STORE.name,
            collectAmountLabel: event.collectAmount,
            driverEarningLabel: event.driverPayout,
            collectedAtLabel: label,
          });
        }
      }
      return result;
    },
    [recordCollection],
  );

  const completeDelivery = useCallback(
    async (
      timeLabel?: string,
      options?: {
        orderId?: string;
        paymentMode?: CustomerPaymentMode;
        cashCollectedConfirmed?: boolean;
        demoScanPayConfirmed?: boolean;
        proofPhotoVerified?: boolean;
      },
    ): Promise<CompleteResult> => {
      const snapshot = stateRef.current;
      if (mutationInFlightRef.current) {
        return { ok: false, reason: 'busy', next: snapshot };
      }

      const callLive = liveAuth && approvalStatus === 'approved';
      if (!callLive) {
        return applyLocalCompleteDelivery(timeLabel, options);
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
        return applyLocalCompleteDelivery(timeLabel, options);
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
    [],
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

      const callLive = liveAuth && approvalStatus === 'approved';
      if (!callLive) {
        return applyLocalReportIssue(input);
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
  }, []);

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
  }, []);

  const startReturn = useCallback(
    async (orderId: string): Promise<StartReturnResult> => {
      const snapshot = stateRef.current;
      if (mutationInFlightRef.current) {
        return { ok: false, reason: 'busy', next: snapshot };
      }
      const callLive = liveAuth && approvalStatus === 'approved';
      if (!callLive) {
        return applyLocalStartReturn(orderId);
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
  }, []);

  const advanceReturn = useCallback(
    async (orderId: string): Promise<AdvanceReturnResult> => {
      const snapshot = stateRef.current;
      if (mutationInFlightRef.current) {
        return { ok: false, reason: 'busy', next: snapshot };
      }
      const callLive = liveAuth && approvalStatus === 'approved';
      if (!callLive) {
        return applyLocalAdvanceReturn(orderId);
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
      timeLabel?: string,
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
        if (event) {
          recordDiscrepancy({
            orderId: event.orderId,
            storeId: DEMO_ASSIGNED_STORE.id,
            storeName: event.storeName || DEMO_ASSIGNED_STORE.name,
            amountLabel: event.amount,
            reason: 'cash_before_failed_delivery',
            note: event.note,
            createdAtLabel: label,
          });
        }
      }
      return result;
    },
    [recordDiscrepancy],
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
      const callLive = liveAuth && approvalStatus === 'approved';
      if (!callLive) {
        return applyLocalCompleteReturn(orderId, handoverConfirmed, timeLabel);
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
        return applyLocalCompleteReturn(orderId, handoverConfirmed, timeLabel);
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
          `History unavailable (${result.message ?? result.errorCode ?? result.status}). Not showing local mock history as live data.`,
        );
        setState((prev) => ({ ...prev, history: [] }));
        return null;
      }
      const mapped = mapDriverOrderHistory(result.body);
      setLiveHistoryNote(
        mapped.length > 0
          ? `Live history: ${mapped.length} row(s).`
          : 'Live history: empty list.',
      );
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
    [approvalStatus, liveAuth],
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
  }, []);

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
    [],
  );

  const refreshLiveAssignments = useCallback(async () => {
    const requestSequence = ++assignmentRefreshSequenceRef.current;
    const mutationVersion = assignmentMutationVersionRef.current;
    const result = await fetchOrderAssignments();
    if (!shouldApplyAssignmentFeedResponse({
      requestSequence,
      latestRequestSequence: assignmentRefreshSequenceRef.current,
      mutationVersionAtRequest: mutationVersion,
      currentMutationVersion: assignmentMutationVersionRef.current,
    })) {
      return;
    }
    captureContractShape({
      endpoint: 'GET /api/driver/v1/orders/assignments',
      httpStatus: result.status,
      success: result.ok,
      body: result.body,
      notes: ['live assignments refresh'],
    });
    if (!result.ok) {
      setLiveAssignmentsNote(
        `Assignments unavailable (${result.message ?? result.errorCode ?? result.status}).`,
      );
      return;
    }
    if (typeof __DEV__ !== 'undefined' && __DEV__) {
      const diagnostic = {
        httpStatus: result.status,
        targetOrderIdSuffix: TARGET_ASSIGNMENT_DIAGNOSTIC_ORDER_ID.slice(-6),
        assignments: getTargetAssignmentDiagnostics(
          result.body,
          TARGET_ASSIGNMENT_DIAGNOSTIC_ORDER_ID,
        ),
      };
      const fingerprint = JSON.stringify(diagnostic);
      if (assignmentDiagnosticFingerprintRef.current !== fingerprint) {
        assignmentDiagnosticFingerprintRef.current = fingerprint;
        console.info('[driver-assignment-diagnostic]', {
          ...diagnostic,
          targetOrderPresent: diagnostic.assignments.length > 0,
        });
      }
    }
    const offers = mapDriverAssignmentsToOffers(result.body);
    resolvedUnidentifiedOrderIdsRef.current = retainPresentUnidentifiedResolutions(
      resolvedUnidentifiedOrderIdsRef.current,
      offers,
    );
    const visibleOffers = filterResolvedLiveAssignments(
      offers,
      resolvedAssignmentIdentitiesRef.current,
      resolvedUnidentifiedOrderIdsRef.current,
    );
    setLiveAssignmentsNote(
      visibleOffers.length > 0
        ? `Live assignments: ${visibleOffers.length} order(s).`
        : 'Live assignments: empty list (none assigned to this driver).',
    );
    setState((prev) => ({
      ...prev,
      available: visibleOffers,
    }));
  }, []);

  const refresh = useCallback(
    (checkedIn = true) => {
      if (!checkedIn) {
        setState((prev) => refreshDemoOrders(prev, false));
        setLiveAssignmentsNote(null);
        return;
      }
      if (liveAuth) {
        return refreshLiveAssignments();
      }
      setState((prev) => refreshDemoOrders(prev, true));
    },
    [liveAuth, refreshLiveAssignments],
  );

  const releaseBusy = useCallback(() => {
    setState((prev) => clearBusyOrder(prev));
  }, []);

  const onDutyCheckIn = useCallback(() => {
    clearAssignmentTimer();
    if (liveAuth) {
      setState((prev) => beginDemoAssignmentWaiting(prev));
      void refreshLiveAssignments();
      return;
    }
    setState((prev) => beginDemoAssignmentWaiting(prev));
  }, [clearAssignmentTimer, liveAuth, refreshLiveAssignments]);

  const onDutyCheckOut = useCallback(() => {
    clearAssignmentTimer();
    setState((prev) => clearVisibleOffersOnCheckout(prev));
  }, [clearAssignmentTimer]);

  // Poll live assignments while checked in — supports admin assignment without push.
  useEffect(() => {
    if (!liveAuth || !isCheckedIn || approvalStatus !== 'approved') return;
    void Promise.resolve().then(refreshLiveAssignments);
    const poll = setInterval(() => {
      void refreshLiveAssignments();
    }, 20_000);
    return () => clearInterval(poll);
  }, [approvalStatus, isCheckedIn, liveAuth, refreshLiveAssignments]);

  const resetOrdersSession = useCallback(() => {
    clearAssignmentTimer();
    mutationInFlightRef.current = false;
    detailRequestsInFlightRef.current.clear();
    assignmentRefreshSequenceRef.current += 1;
    assignmentMutationVersionRef.current += 1;
    resolvedAssignmentIdentitiesRef.current.clear();
    resolvedUnidentifiedOrderIdsRef.current.clear();
    setLiveAssignmentsNote(null);
    setLiveHistoryNote(null);
    setOrderDetailsById({});
    const boot = createInitialDemoOrders();
    setState(liveAuth ? { ...boot, history: [] } : boot);
  }, [clearAssignmentTimer, liveAuth]);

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
      verifyBagPreview,
      verifyAllBagsPreview,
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
      recordProofPreview,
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
      onDutyCheckIn,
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
      verifyBagPreview,
      verifyAllBagsPreview,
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
      recordProofPreview,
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
      onDutyCheckIn,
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
