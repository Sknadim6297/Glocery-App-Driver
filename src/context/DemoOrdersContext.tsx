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

import type {
  CustomerCallReason,
  CustomerPaymentMode,
  DemoActiveDelivery,
  DemoHistoryEntry,
  DemoOrderRequest,
  DeliveryIssueReason,
  ItemRejectionReason,
} from '@/constants/dashboardDemo';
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
  recordCustomerContactAttempt,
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
  type AdvanceResult,
  type AdvanceReturnResult,
  type CompleteResult,
  type CompleteReturnResult,
  type DeclineResult,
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
  accept: (orderId: string, checkedIn: boolean) => AcceptResult;
  selectOrder: (orderId: string) => boolean;
  decline: (orderId: string) => DeclineResult;
  expire: (orderId: string) => ExpireResult;
  renewDeadline: (orderId: string) => void;
  advanceStage: (orderId?: string) => AdvanceResult;
  /** DEVELOPMENT-ONLY pickup QR / box simulation (local match only). */
  verifyBagPreview: (orderId: string, code: string) => VerifyBagResult;
  /** DEVELOPMENT-ONLY test helper — mark pickup verified. */
  verifyAllBagsPreview: () => void;
  ensurePieceReviewDraft: (orderId: string) => PieceReviewResult;
  setPieceReviewQty: (orderId: string, itemId: string, qty: number) => PieceReviewResult;
  setPieceRejection: (
    orderId: string,
    itemId: string,
    input: { reason: ItemRejectionReason; notes?: string } | null,
  ) => PieceReviewResult;
  confirmPieceReview: (orderId: string) => PieceReviewResult;
  confirmCustomerPayment: (
    orderId: string,
    options: {
      paymentMode: CustomerPaymentMode;
      cashCollectedConfirmed?: boolean;
      demoScanPayConfirmed?: boolean;
    },
  ) => PaymentConfirmResult;
  addProofPhoto: (orderId: string, uri: string) => ProofPhotoResult;
  removeProofPhoto: (orderId: string, photoId: string) => ProofPhotoResult;
  replaceProofPhoto: (orderId: string, photoId: string, uri: string) => ProofPhotoResult;
  confirmProofPhotos: (orderId: string) => ProofPhotoResult;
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
  ) => CompleteResult;
  reportIssue: (input: {
    orderId: string;
    reason: DeliveryIssueReason;
    notes?: string;
    codCashRecorded?: boolean;
  }) => ReportIssueResult;
  retryDelivery: (orderId: string) => RetryDeliveryResult;
  startReturn: (orderId: string) => StartReturnResult;
  advanceReturn: (orderId: string) => AdvanceReturnResult;
  completeReturn: (
    orderId: string,
    handoverConfirmed: boolean,
    timeLabel?: string,
  ) => CompleteReturnResult;
  escalateIssue: (orderId: string) => EscalateIssueResult;
  recordContactAttempt: (input: {
    orderId: string;
    reason: CustomerCallReason;
    notes?: string;
  }) => RecordContactResult;
  refresh: (checkedIn?: boolean) => void;
  releaseBusy: () => void;
  onDutyCheckIn: () => void;
  onDutyCheckOut: () => void;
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

export function DemoOrdersProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DemoOrdersSnapshot>(() => createInitialDemoOrders());
  const { recordCollection, recordDiscrepancy } = useCodLedger();
  const { isCheckedIn } = useDemoDuty();
  const assignmentTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isCheckedInRef = useRef(isCheckedIn);
  const stateRef = useRef(state);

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

  const accept = useCallback((orderId: string, checkedIn: boolean): AcceptResult => {
    let result: AcceptResult = {
      ok: false,
      reason: 'missing',
      next: createInitialDemoOrders(),
    };
    setState((prev) => {
      result = acceptDemoOrder(prev, orderId, checkedIn);
      return result.next;
    });
    return result;
  }, []);

  const decline = useCallback((orderId: string): DeclineResult => {
    let result: DeclineResult = {
      ok: false,
      reason: 'missing',
      next: createInitialDemoOrders(),
    };
    setState((prev) => {
      result = declineDemoOrder(prev, orderId);
      return result.next;
    });
    return result;
  }, []);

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

  // LOCAL DEMO ONLY — drip one store-assigned offer into the shared feed after a delay.
  // Reuses IncomingOrderAlertContext enqueue/popup; never runs while checked out.
  useEffect(() => {
    clearAssignmentTimer();

    if (!isCheckedIn) {
      return;
    }

    const snapshot = stateRef.current;
    const shouldSchedule = shouldScheduleDemoAssignment({
      localDemoMode: UI_PREVIEW_MODE,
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
      if (!UI_PREVIEW_MODE || !isCheckedInRef.current) return;
      setState((prev) => introduceNextDemoAssignment(prev).next);
    }, DEMO_ASSIGNMENT_DELAY_MS);

    return () => {
      clearAssignmentTimer();
    };
  }, [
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

  const advanceStage = useCallback((orderId?: string): AdvanceResult => {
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

  const verifyBagPreview = useCallback((orderId: string, qrPayload: string): VerifyBagResult => {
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

  const confirmPieceReviewFn = useCallback((orderId: string): PieceReviewResult => {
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

  const confirmCustomerPaymentFn = useCallback(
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

  const confirmProofPhotosFn = useCallback((orderId: string): ProofPhotoResult => {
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

  const completeDelivery = useCallback(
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

  const reportIssue = useCallback(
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

  const startReturn = useCallback((orderId: string): StartReturnResult => {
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

  const advanceReturn = useCallback((orderId: string): AdvanceReturnResult => {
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

  const completeReturn = useCallback(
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

  const refresh = useCallback((checkedIn = true) => {
    setState((prev) => refreshDemoOrders(prev, checkedIn));
  }, []);

  const releaseBusy = useCallback(() => {
    setState((prev) => clearBusyOrder(prev));
  }, []);

  const onDutyCheckIn = useCallback(() => {
    clearAssignmentTimer();
    setState((prev) => beginDemoAssignmentWaiting(prev));
  }, [clearAssignmentTimer]);

  const onDutyCheckOut = useCallback(() => {
    clearAssignmentTimer();
    setState((prev) => clearVisibleOffersOnCheckout(prev));
  }, [clearAssignmentTimer]);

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
      releaseBusy,
      onDutyCheckIn,
      onDutyCheckOut,
    }),
    [
      state,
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
