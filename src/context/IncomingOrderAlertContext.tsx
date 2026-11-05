import { router } from 'expo-router';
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

import { IncomingOrderPopup } from '@/components/orders/IncomingOrderPopup';
import { INCOMING_ORDER_ALERT_MS } from '@/constants/incomingOrderAlert';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoOrders } from '@/context/DemoOrdersContext';
import {
  enqueueIncomingIds,
  isPopupOnlyOrder,
  resolveAutomaticIncomingEnqueue,
  resolveTestIncomingOrder,
  type IncomingAlertOrder,
} from '@/orders/incomingOrderAlertLogic';
import { playIncomingOrderAlert, stopIncomingOrderAlert } from '@/utils/orderAlertSound';

type IncomingOrderAlertContextValue = {
  /** Re-open / restart the incoming popup for testing (checked-in only). */
  triggerTestIncomingOrder: () => void;
};

const IncomingOrderAlertContext = createContext<IncomingOrderAlertContextValue | null>(null);

/**
 * One-at-a-time FIFO incoming-order alerts with true 20s offer expiry.
 */
export function IncomingOrderAlertProvider({ children }: { children: ReactNode }) {
  const { isCheckedIn, approvalStatus } = useDemoDuty();
  const {
    available,
    activeDelivery,
    busyOrderId,
    accept,
    decline,
    expire,
    renewDeadline,
    releaseBusy,
  } = useDemoOrders();

  const [queue, setQueue] = useState<string[]>([]);
  const [current, setCurrent] = useState<IncomingAlertOrder | null>(null);
  const [deadlineAt, setDeadlineAt] = useState(0);
  const [presentationKey, setPresentationKey] = useState(0);
  const [actionLocked, setActionLocked] = useState(false);
  const [exitRequested, setExitRequested] = useState(false);
  const [sheetVisible, setSheetVisible] = useState(false);

  const knownIdsRef = useRef<Set<string>>(new Set());
  const wasCheckedInRef = useRef(false);
  const presentationEpochRef = useRef(0);
  const navigatingRef = useRef(false);
  const queueRef = useRef<string[]>([]);
  const currentRef = useRef<IncomingAlertOrder | null>(null);
  const afterExitRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  useEffect(() => {
    currentRef.current = current;
  }, [current]);

  const resetAlertSession = useCallback(() => {
    presentationEpochRef.current += 1;
    setQueue([]);
    queueRef.current = [];
    setCurrent(null);
    currentRef.current = null;
    setDeadlineAt(0);
    setActionLocked(false);
    setExitRequested(false);
    setSheetVisible(false);
    afterExitRef.current = null;
    navigatingRef.current = false;
    void stopIncomingOrderAlert();
  }, []);

  const lookupSharedOrder = useCallback(
    (orderId: string): IncomingAlertOrder | null => {
      const match = available.find((order) => order.id === orderId);
      if (!match) return null;
      return { ...match, popupOnly: false };
    },
    [available],
  );

  const presentOrder = useCallback((order: IncomingAlertOrder) => {
    presentationEpochRef.current += 1;
    const sharedDeadline = order.offerDeadlineAt;
    const nextDeadline =
      sharedDeadline != null && sharedDeadline > Date.now()
        ? sharedDeadline
        : Date.now() + INCOMING_ORDER_ALERT_MS;

    setCurrent({ ...order, offerDeadlineAt: nextDeadline });
    currentRef.current = { ...order, offerDeadlineAt: nextDeadline };
    setDeadlineAt(nextDeadline);
    setPresentationKey((value) => value + 1);
    setActionLocked(false);
    setExitRequested(false);
    setSheetVisible(true);
    afterExitRef.current = null;

    void playIncomingOrderAlert();
  }, []);

  const advanceQueue = useCallback(() => {
    void stopIncomingOrderAlert();

    const nextQueue = [...queueRef.current];
    while (nextQueue.length > 0) {
      const nextId = nextQueue.shift()!;
      const shared = lookupSharedOrder(nextId);
      if (!shared) continue;
      setQueue(nextQueue);
      queueRef.current = nextQueue;
      presentOrder(shared);
      return;
    }

    setQueue([]);
    queueRef.current = [];
    setCurrent(null);
    currentRef.current = null;
    setDeadlineAt(0);
    setSheetVisible(false);
    setExitRequested(false);
    setActionLocked(false);
  }, [lookupSharedOrder, presentOrder]);

  const requestExitThen = useCallback((afterExit: () => void) => {
    afterExitRef.current = afterExit;
    setExitRequested(true);
  }, []);

  const onExitComplete = useCallback(() => {
    const after = afterExitRef.current;
    afterExitRef.current = null;
    setExitRequested(false);
    if (after) {
      after();
      return;
    }
    advanceQueue();
  }, [advanceQueue]);

  const handleOfferExpired = useCallback(
    (order: IncomingAlertOrder) => {
      if (actionLocked) return;
      setActionLocked(true);
      void stopIncomingOrderAlert();

      if (!isPopupOnlyOrder(order)) {
        expire(order.id);
      }

      setQueue((prev) => {
        const next = prev.filter((id) => id !== order.id);
        queueRef.current = next;
        return next;
      });

      requestExitThen(() => {
        setActionLocked(false);
        advanceQueue();
      });
    },
    [actionLocked, advanceQueue, expire, requestExitThen],
  );

  // Absolute deadline watcher — never extends an expired offer after backgrounding.
  useEffect(() => {
    if (!sheetVisible || !current || deadlineAt <= 0 || exitRequested) return;

    const remaining = Math.max(0, deadlineAt - Date.now());
    const timer = setTimeout(() => {
      const latest = currentRef.current;
      if (!latest || latest.id !== current.id) return;
      if (Date.now() < deadlineAt) return;
      handleOfferExpired(latest);
    }, remaining);

    return () => clearTimeout(timer);
  }, [sheetVisible, current, deadlineAt, exitRequested, handleOfferExpired]);

  useEffect(() => {
    const onAppState = (next: AppStateStatus) => {
      if (next !== 'active') return;
      const latest = currentRef.current;
      if (!latest || deadlineAt <= 0 || !sheetVisible || exitRequested) return;
      if (Date.now() >= deadlineAt) {
        handleOfferExpired(latest);
      }
    };
    const sub = AppState.addEventListener('change', onAppState);
    return () => sub.remove();
  }, [deadlineAt, exitRequested, handleOfferExpired, sheetVisible]);

  // Automatic enqueue when eligible orders enter the shared feed.
  useEffect(() => {
    const resolved = resolveAutomaticIncomingEnqueue({
      isCheckedIn,
      isApproved: approvalStatus === 'approved',
      available,
      knownIds: knownIdsRef.current,
      wasCheckedIn: wasCheckedInRef.current,
    });

    if (resolved == null) return;

    wasCheckedInRef.current = resolved.settleCheckedIn;
    knownIdsRef.current = resolved.nextKnownIds;

    if (!resolved.settleCheckedIn) {
      knownIdsRef.current = new Set();
      resetAlertSession();
      return;
    }

    if (resolved.enqueueIds.length === 0) return;

    setQueue((prev) => {
      const next = enqueueIncomingIds(prev, resolved.enqueueIds);
      queueRef.current = next;
      return next;
    });
  }, [available, isCheckedIn, approvalStatus, resetAlertSession]);

  // Present head of queue when idle.
  useEffect(() => {
    if (!isCheckedIn || approvalStatus !== 'approved') return;
    if (sheetVisible || exitRequested || current != null) return;
    if (queue.length === 0) return;

    const nextId = queue[0]!;
    const shared = lookupSharedOrder(nextId);
    if (!shared) {
      setQueue((prev) => {
        const next = prev.slice(1);
        queueRef.current = next;
        return next;
      });
      return;
    }

    setQueue((prev) => {
      const next = prev.slice(1);
      queueRef.current = next;
      return next;
    });
    presentOrder(shared);
  }, [
    queue,
    sheetVisible,
    exitRequested,
    current,
    isCheckedIn,
    approvalStatus,
    lookupSharedOrder,
    presentOrder,
  ]);

  // Drop current if it left available (accepted/declined elsewhere) — except popup-only.
  useEffect(() => {
    if (!current || isPopupOnlyOrder(current)) return;
    if (available.some((order) => order.id === current.id)) return;
    if (exitRequested) return;
    const timer = setTimeout(() => {
      requestExitThen(() => {
        advanceQueue();
      });
    }, 0);
    return () => clearTimeout(timer);
  }, [available, current, exitRequested, requestExitThen, advanceQueue]);

  useEffect(() => {
    return () => {
      void stopIncomingOrderAlert();
    };
  }, []);

  const triggerTestIncomingOrder = useCallback(() => {
    if (!isCheckedIn || approvalStatus !== 'approved') return;

    const testOrder = resolveTestIncomingOrder(available);

    if (isPopupOnlyOrder(testOrder)) {
      presentOrder({
        ...testOrder,
        offerDeadlineAt: Date.now() + INCOMING_ORDER_ALERT_MS,
      });
      return;
    }

    // Restart shared radar window for this offer, then reopen popup.
    renewDeadline(testOrder.id);
    const refreshed = {
      ...testOrder,
      offerDeadlineAt: Date.now() + INCOMING_ORDER_ALERT_MS,
    };

    if (current && sheetVisible && current.id === testOrder.id) {
      presentOrder(refreshed);
      return;
    }

    if (current && sheetVisible) {
      setQueue((prev) => {
        const next = prev.filter((id) => id !== testOrder.id);
        queueRef.current = next;
        return next;
      });
      presentOrder(refreshed);
      return;
    }

    setQueue((prev) => {
      const next = prev.filter((id) => id !== testOrder.id);
      queueRef.current = next;
      return next;
    });
    knownIdsRef.current.add(testOrder.id);
    presentOrder(refreshed);
  }, [
    available,
    isCheckedIn,
    approvalStatus,
    current,
    sheetVisible,
    presentOrder,
    renewDeadline,
  ]);

  const onAccept = useCallback(
    (orderId: string) => {
      if (actionLocked || exitRequested) return;
      if (!isCheckedIn || approvalStatus !== 'approved') return;

      const card = current;
      if (!card || card.id !== orderId) return;
      if (isPopupOnlyOrder(card)) return;
      if (deadlineAt > 0 && Date.now() >= deadlineAt) {
        handleOfferExpired(card);
        return;
      }
      if (!available.some((order) => order.id === orderId)) return;

      if (activeDelivery) {
        void stopIncomingOrderAlert();
        requestExitThen(() => {
          resetAlertSession();
          if (!navigatingRef.current) {
            navigatingRef.current = true;
            router.push('/delivery/active');
          }
        });
        return;
      }

      setActionLocked(true);
      void stopIncomingOrderAlert();

      const result = accept(orderId, true);
      if (!result.ok) {
        setActionLocked(false);
        if (result.reason === 'expired') {
          handleOfferExpired(card);
          return;
        }
        if (result.reason === 'active_exists') {
          requestExitThen(() => {
            resetAlertSession();
            if (!navigatingRef.current) {
              navigatingRef.current = true;
              router.push('/delivery/active');
            }
          });
        }
        return;
      }

      releaseBusy();
      requestExitThen(() => {
        resetAlertSession();
        if (!navigatingRef.current) {
          navigatingRef.current = true;
          router.push('/delivery/active');
        }
      });
    },
    [
      accept,
      actionLocked,
      activeDelivery,
      approvalStatus,
      available,
      current,
      deadlineAt,
      exitRequested,
      handleOfferExpired,
      isCheckedIn,
      releaseBusy,
      requestExitThen,
      resetAlertSession,
    ],
  );

  const onDecline = useCallback(
    (orderId: string) => {
      if (actionLocked || exitRequested) return;
      const card = current;
      if (!card || card.id !== orderId) return;
      if (isPopupOnlyOrder(card)) return;
      if (!available.some((order) => order.id === orderId)) return;

      setActionLocked(true);
      void stopIncomingOrderAlert();
      decline(orderId);

      setQueue((prev) => {
        const next = prev.filter((id) => id !== orderId);
        queueRef.current = next;
        return next;
      });

      requestExitThen(() => {
        setActionLocked(false);
        advanceQueue();
      });
    },
    [
      actionLocked,
      advanceQueue,
      available,
      current,
      decline,
      exitRequested,
      requestExitThen,
    ],
  );

  const onDismiss = useCallback(() => {
    if (actionLocked || exitRequested) return;
    void stopIncomingOrderAlert();
    // Close only — does not decline/expire; order remains in New Orders if still available.
    requestExitThen(() => {
      setCurrent(null);
      currentRef.current = null;
      advanceQueue();
    });
  }, [actionLocked, advanceQueue, exitRequested, requestExitThen]);

  const onViewAll = useCallback(() => {
    void stopIncomingOrderAlert();
    requestExitThen(() => {
      resetAlertSession();
      router.push('/orders/new');
    });
  }, [requestExitThen, resetAlertSession]);

  const value = useMemo(
    () => ({ triggerTestIncomingOrder }),
    [triggerTestIncomingOrder],
  );

  const canAcceptShared =
    isCheckedIn &&
    approvalStatus === 'approved' &&
    activeDelivery == null &&
    busyOrderId == null &&
    current != null &&
    !isPopupOnlyOrder(current) &&
    !exitRequested &&
    deadlineAt > 0;

  return (
    <IncomingOrderAlertContext.Provider value={value}>
      {children}
      <IncomingOrderPopup
        visible={sheetVisible && current != null}
        order={current}
        presentationKey={presentationKey}
        deadlineAt={deadlineAt}
        busy={busyOrderId != null || actionLocked}
        canAccept={canAcceptShared}
        disableActionsForPopupOnly
        exitRequested={exitRequested}
        onAccept={onAccept}
        onDecline={onDecline}
        onDismiss={onDismiss}
        onViewAll={onViewAll}
        onExitComplete={onExitComplete}
      />
    </IncomingOrderAlertContext.Provider>
  );
}

export function useIncomingOrderAlert() {
  const ctx = useContext(IncomingOrderAlertContext);
  if (!ctx) {
    throw new Error('useIncomingOrderAlert must be used within IncomingOrderAlertProvider');
  }
  return ctx;
}
