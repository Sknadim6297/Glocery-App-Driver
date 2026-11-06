import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import type {
  DemoActiveDelivery,
  DemoHistoryEntry,
  DemoOrderRequest,
  DeliveryIssueReason,
} from '@/constants/dashboardDemo';
import { DEMO_ASSIGNED_STORE } from '@/constants/dutyDemo';
import { useCodLedger } from '@/context/CodLedgerContext';
import {
  acceptDemoOrder,
  activateOrderFeedOnCheckIn,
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
  getLatestAcceptedId,
  recordCustomerContactAttempt,
  refreshDemoOrders,
  renewOfferDeadline,
  reportDeliveryIssue,
  retryActiveDelivery,
  startReturnToStore,
  sweepExpiredOffers,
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
  type RecordContactResult,
  type ReportIssueResult,
  type RetryDeliveryResult,
  type StartReturnResult,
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
  activeDelivery: DemoActiveDelivery | null;
  history: DemoHistoryEntry[];
  accept: (orderId: string, checkedIn: boolean) => AcceptResult;
  decline: (orderId: string) => DeclineResult;
  expire: (orderId: string) => ExpireResult;
  renewDeadline: (orderId: string) => void;
  advanceStage: () => AdvanceResult;
  completeDelivery: (
    timeLabel?: string,
    options?: {
      cashCollectedConfirmed?: boolean;
      deliveryOtpVerified?: boolean;
      deliveryOtpOrderId?: string;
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
  recordContactAttempt: (orderId: string) => RecordContactResult;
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

  const advanceStage = useCallback((): AdvanceResult => {
    let result: AdvanceResult = {
      ok: false,
      reason: 'empty',
      next: createInitialDemoOrders(),
    };
    setState((prev) => {
      result = advanceDeliveryStage(prev);
      return result.next;
    });
    return result;
  }, []);

  const completeDelivery = useCallback(
    (
      timeLabel?: string,
      options?: {
        cashCollectedConfirmed?: boolean;
        deliveryOtpVerified?: boolean;
        deliveryOtpOrderId?: string;
      },
    ): CompleteResult => {
      const box: { result: CompleteResult } = {
        result: { ok: false, reason: 'empty', next: createInitialDemoOrders() },
      };
      const label = timeLabel ?? formatNowLabel();
      setState((prev) => {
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

  const recordContactAttempt = useCallback((orderId: string): RecordContactResult => {
    let result: RecordContactResult = {
      ok: false,
      reason: 'empty',
      next: createInitialDemoOrders(),
    };
    setState((prev) => {
      result = recordCustomerContactAttempt(prev, orderId);
      return result.next;
    });
    return result;
  }, []);

  const refresh = useCallback((checkedIn = true) => {
    setState((prev) => refreshDemoOrders(prev, checkedIn));
  }, []);

  const releaseBusy = useCallback(() => {
    setState((prev) => clearBusyOrder(prev));
  }, []);

  const onDutyCheckIn = useCallback(() => {
    setState((prev) => activateOrderFeedOnCheckIn(prev));
  }, []);

  const onDutyCheckOut = useCallback(() => {
    setState((prev) => clearVisibleOffersOnCheckout(prev));
  }, []);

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
      activeDelivery: state.activeDelivery,
      history: state.history,
      accept,
      decline,
      expire,
      renewDeadline,
      advanceStage,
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
      decline,
      expire,
      renewDeadline,
      advanceStage,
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
