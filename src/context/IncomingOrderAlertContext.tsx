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

import { INCOMING_ORDER_ALERT_MS } from '@/constants/incomingOrderAlert';
import { useAppSettings } from '@/context/AppSettingsContext';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoOrders } from '@/context/DemoOrdersContext';
import {
  enqueueIncomingIds,
  isPopupOnlyOrder,
  resolveAutomaticIncomingEnqueue,
  resolveTestIncomingOrder,
  type IncomingAlertOrder,
} from '@/orders/incomingOrderAlertLogic';
import {
  NEW_ORDER_REQUEST_FALLBACK_HREF,
  newOrderRequestHref,
} from '@/orders/newOrderRequest';
import { deliveryActiveHref } from '@/orders/runningOrderNav';
import { playIncomingOrderAlert, stopIncomingOrderAlert } from '@/utils/orderAlertSound';

type IncomingOrderAlertContextValue = {
  /** Re-open / restart the New Order Request screen for testing (checked-in only). */
  triggerTestIncomingOrder: () => void;
  /** Re-present the first available pending order (no details). */
  openNextPendingRequest: () => boolean;
  activeRequestOrderId: string | null;
  requestPresentationKey: number;
  requestBusy: boolean;
  canAcceptRequest: boolean;
  canRejectRequest: boolean;
  /** Full-swipe Accept — returns false to snap the slider back. */
  confirmAcceptRequest: (orderId: string) => boolean;
  /** Full-swipe Reject — returns false to snap the slider back. */
  confirmRejectRequest: (orderId: string) => boolean;
  /** Hardware back / dismiss without accepting or declining. */
  dismissRequestWithoutAction: () => void;
};

const IncomingOrderAlertContext = createContext<IncomingOrderAlertContextValue | null>(null);

function leaveRequestScreen() {
  if (router.canGoBack()) {
    router.back();
    return;
  }
  router.replace(NEW_ORDER_REQUEST_FALLBACK_HREF);
}

function sameIdList(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * One-at-a-time FIFO incoming-order alerts.
 * Presentation is the dedicated /orders/request screen (not a detail popup).
 *
 * Navigation runs in an effect AFTER current/sheetVisible commit so the request
 * screen never Redirect-loops against a still-null activeRequestOrderId.
 */
export function IncomingOrderAlertProvider({ children }: { children: ReactNode }) {
  const { isCheckedIn, approvalStatus } = useDemoDuty();
  const { notifications } = useAppSettings();
  const {
    available,
    busyOrderId,
    accept,
    decline,
    expire,
    releaseBusy,
  } = useDemoOrders();

  const [queue, setQueue] = useState<string[]>([]);
  const [current, setCurrent] = useState<IncomingAlertOrder | null>(null);
  const [deadlineAt, setDeadlineAt] = useState(0);
  const [presentationKey, setPresentationKey] = useState(0);
  const [actionLocked, setActionLocked] = useState(false);
  const [sheetVisible, setSheetVisible] = useState(false);

  const knownIdsRef = useRef<Set<string>>(new Set());
  const wasCheckedInRef = useRef(false);
  const navigatingRef = useRef(false);
  const queueRef = useRef<string[]>([]);
  const currentRef = useRef<IncomingAlertOrder | null>(null);
  const navModeRef = useRef<'push' | 'replace'>('push');
  const lastRoutedIdRef = useRef<string | null>(null);
  const exitInFlightRef = useRef(false);

  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  useEffect(() => {
    currentRef.current = current;
  }, [current]);

  const resetAlertSession = useCallback(() => {
    setQueue([]);
    queueRef.current = [];
    setCurrent(null);
    currentRef.current = null;
    setDeadlineAt(0);
    setActionLocked(false);
    setSheetVisible(false);
    navigatingRef.current = false;
    lastRoutedIdRef.current = null;
    exitInFlightRef.current = false;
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

  const presentOrder = useCallback(
    (order: IncomingAlertOrder, navMode: 'push' | 'replace' = 'push') => {
      // Already presenting this order — do not push again (update-depth guard).
      if (
        sheetVisible &&
        currentRef.current?.id === order.id &&
        lastRoutedIdRef.current === order.id
      ) {
        return;
      }

      // Store-assigned / Assigned requests never auto-expire or auto-reject.
      const isStoreAssigned =
        order.storeAssigned === true || order.status === 'Assigned';
      const nextDeadline = isStoreAssigned
        ? 0
        : order.offerDeadlineAt != null && order.offerDeadlineAt > Date.now()
          ? order.offerDeadlineAt
          : Date.now() + INCOMING_ORDER_ALERT_MS;

      const presented = {
        ...order,
        storeAssigned: isStoreAssigned ? true : order.storeAssigned,
        offerDeadlineAt: nextDeadline > 0 ? nextDeadline : undefined,
      };
      navModeRef.current = navMode;
      // Force navigation effect to re-run for this id when replacing queue head.
      if (navMode === 'replace' || lastRoutedIdRef.current !== order.id) {
        lastRoutedIdRef.current = null;
      }
      setCurrent(presented);
      currentRef.current = presented;
      setDeadlineAt(nextDeadline);
      setPresentationKey((value) => value + 1);
      setActionLocked(false);
      setSheetVisible(true);
      exitInFlightRef.current = false;
      navigatingRef.current = false;

      void playIncomingOrderAlert({
        sound: notifications.soundEnabled,
        vibration: notifications.vibrationEnabled,
      });
    },
    [notifications.soundEnabled, notifications.vibrationEnabled, sheetVisible],
  );

  // Navigate only after current + sheetVisible have committed.
  useEffect(() => {
    if (!sheetVisible || !current) return;
    if (lastRoutedIdRef.current === current.id) return;
    lastRoutedIdRef.current = current.id;
    const href = newOrderRequestHref(current.id);
    if (navModeRef.current === 'replace') {
      router.replace(href);
    } else {
      router.push(href);
    }
  }, [sheetVisible, current]);

  const advanceQueue = useCallback(() => {
    void stopIncomingOrderAlert();

    const nextQueue = [...queueRef.current];
    while (nextQueue.length > 0) {
      const nextId = nextQueue.shift()!;
      const shared = lookupSharedOrder(nextId);
      if (!shared) continue;
      setQueue(nextQueue);
      queueRef.current = nextQueue;
      presentOrder(shared, 'replace');
      return;
    }

    setQueue([]);
    queueRef.current = [];
    setCurrent(null);
    currentRef.current = null;
    setDeadlineAt(0);
    setSheetVisible(false);
    setActionLocked(false);
    lastRoutedIdRef.current = null;
    leaveRequestScreen();
  }, [lookupSharedOrder, presentOrder]);

  const runAfterExit = useCallback((afterExit: () => void) => {
    if (exitInFlightRef.current) return;
    exitInFlightRef.current = true;
    afterExit();
    exitInFlightRef.current = false;
  }, []);

  const handleOfferExpired = useCallback(
    (order: IncomingAlertOrder) => {
      if (actionLocked) return;
      // Never auto-reject store-assigned / Assigned New Order Requests.
      if (order.storeAssigned || order.status === 'Assigned') return;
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

      runAfterExit(() => {
        setActionLocked(false);
        advanceQueue();
      });
    },
    [actionLocked, advanceQueue, expire, runAfterExit],
  );

  useEffect(() => {
    if (!sheetVisible || !current || deadlineAt <= 0) return;
    if (current.storeAssigned || current.status === 'Assigned') return;

    const remaining = Math.max(0, deadlineAt - Date.now());
    const timer = setTimeout(() => {
      const latest = currentRef.current;
      if (!latest || latest.id !== current.id) return;
      if (latest.storeAssigned || latest.status === 'Assigned') return;
      if (Date.now() < deadlineAt) return;
      handleOfferExpired(latest);
    }, remaining);

    return () => clearTimeout(timer);
  }, [sheetVisible, current, deadlineAt, handleOfferExpired]);

  useEffect(() => {
    const onAppState = (next: AppStateStatus) => {
      if (next !== 'active') return;
      const latest = currentRef.current;
      if (!latest || deadlineAt <= 0 || !sheetVisible) return;
      if (latest.storeAssigned || latest.status === 'Assigned') return;
      if (Date.now() >= deadlineAt) {
        handleOfferExpired(latest);
      }
    };
    const sub = AppState.addEventListener('change', onAppState);
    return () => sub.remove();
  }, [deadlineAt, handleOfferExpired, sheetVisible]);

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
      const timer = setTimeout(() => resetAlertSession(), 0);
      return () => clearTimeout(timer);
    }

    if (resolved.enqueueIds.length === 0) return;

    setQueue((prev) => {
      const next = enqueueIncomingIds(prev, resolved.enqueueIds);
      if (sameIdList(prev, next)) return prev;
      queueRef.current = next;
      return next;
    });
  }, [available, isCheckedIn, approvalStatus, resetAlertSession]);

  useEffect(() => {
    if (!isCheckedIn || approvalStatus !== 'approved') return;
    // Respect Settings → Notifications → New order alerts for automatic popups.
    if (!notifications.newOrders) return;
    if (sheetVisible || current != null) return;
    if (queue.length === 0) return;

    const nextId = queue[0]!;
    const shared = lookupSharedOrder(nextId);
    if (!shared) {
      setQueue((prev) => {
        const next = prev.slice(1);
        if (sameIdList(prev, next)) return prev;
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
    presentOrder(shared, 'push');
  }, [
    queue,
    sheetVisible,
    current,
    isCheckedIn,
    approvalStatus,
    notifications.newOrders,
    lookupSharedOrder,
    presentOrder,
  ]);

  useEffect(() => {
    if (!current || isPopupOnlyOrder(current)) return;
    if (available.some((order) => order.id === current.id)) return;
    const timer = setTimeout(() => {
      runAfterExit(() => {
        advanceQueue();
      });
    }, 0);
    return () => clearTimeout(timer);
  }, [available, current, runAfterExit, advanceQueue]);

  useEffect(() => {
    return () => {
      void stopIncomingOrderAlert();
    };
  }, []);

  const openNextPendingRequest = useCallback((): boolean => {
    if (!isCheckedIn || approvalStatus !== 'approved') return false;
    if (sheetVisible && current) return true;
    const next = available.find((order) => !isPopupOnlyOrder({ ...order, popupOnly: false }));
    if (!next) return false;
    presentOrder({ ...next, popupOnly: false }, sheetVisible ? 'replace' : 'push');
    return true;
  }, [available, approvalStatus, current, isCheckedIn, presentOrder, sheetVisible]);

  const triggerTestIncomingOrder = useCallback(() => {
    if (!isCheckedIn || approvalStatus !== 'approved') return;

    const testOrder = resolveTestIncomingOrder(available);

    if (isPopupOnlyOrder(testOrder)) {
      presentOrder(
        {
          ...testOrder,
          storeAssigned: true,
          offerDeadlineAt: undefined,
        },
        sheetVisible ? 'replace' : 'push',
      );
      return;
    }

    const refreshed = {
      ...testOrder,
      storeAssigned: true,
      offerDeadlineAt: undefined,
    };

    setQueue((prev) => {
      const next = prev.filter((id) => id !== testOrder.id);
      if (sameIdList(prev, next)) return prev;
      queueRef.current = next;
      return next;
    });
    knownIdsRef.current.add(testOrder.id);
    presentOrder(refreshed, sheetVisible ? 'replace' : 'push');
  }, [available, isCheckedIn, approvalStatus, sheetVisible, presentOrder]);

  const confirmAcceptRequest = useCallback(
    (orderId: string): boolean => {
      if (actionLocked) return false;
      if (!isCheckedIn || approvalStatus !== 'approved') return false;

      const card = current;
      if (!card || card.id !== orderId) return false;
      if (isPopupOnlyOrder(card)) return false;
      if (deadlineAt > 0 && Date.now() >= deadlineAt) {
        handleOfferExpired(card);
        return false;
      }
      if (!available.some((order) => order.id === orderId)) return false;

      setActionLocked(true);
      void stopIncomingOrderAlert();

      const result = accept(orderId, true);
      if (!result.ok) {
        setActionLocked(false);
        if (result.reason === 'expired') {
          handleOfferExpired(card);
          return false;
        }
        if (result.reason === 'already_accepted' || result.reason === 'active_exists') {
          navigatingRef.current = true;
          resetAlertSession();
          router.dismissTo(deliveryActiveHref(orderId));
          return true;
        }
        return false;
      }

      releaseBusy();
      navigatingRef.current = true;
      resetAlertSession();
      // dismissTo collapses prior Active screens when possible so multi-accept
      // does not leave stacked delivery routes fighting over selection.
      router.dismissTo(deliveryActiveHref(orderId));
      return true;
    },
    [
      accept,
      actionLocked,
      approvalStatus,
      available,
      current,
      deadlineAt,
      handleOfferExpired,
      isCheckedIn,
      releaseBusy,
      resetAlertSession,
    ],
  );

  const confirmRejectRequest = useCallback(
    (orderId: string): boolean => {
      if (actionLocked) return false;
      const card = current;
      if (!card || card.id !== orderId) return false;
      if (isPopupOnlyOrder(card)) return false;
      if (!available.some((order) => order.id === orderId)) return false;

      setActionLocked(true);
      void stopIncomingOrderAlert();
      decline(orderId);

      setQueue((prev) => {
        const next = prev.filter((id) => id !== orderId);
        queueRef.current = next;
        return next;
      });

      runAfterExit(() => {
        setActionLocked(false);
        advanceQueue();
      });
      return true;
    },
    [actionLocked, advanceQueue, available, current, decline, runAfterExit],
  );

  const dismissRequestWithoutAction = useCallback(() => {
    if (actionLocked) return;
    void stopIncomingOrderAlert();
    runAfterExit(() => {
      setCurrent(null);
      currentRef.current = null;
      setSheetVisible(false);
      lastRoutedIdRef.current = null;
      advanceQueue();
    });
  }, [actionLocked, advanceQueue, runAfterExit]);

  const canAcceptShared =
    isCheckedIn &&
    approvalStatus === 'approved' &&
    busyOrderId == null &&
    current != null &&
    !isPopupOnlyOrder(current) &&
    !actionLocked;

  const canRejectShared =
    current != null &&
    !isPopupOnlyOrder(current) &&
    !actionLocked &&
    busyOrderId == null;

  const value = useMemo(
    () => ({
      triggerTestIncomingOrder,
      openNextPendingRequest,
      activeRequestOrderId: current?.id ?? null,
      requestPresentationKey: presentationKey,
      requestBusy: busyOrderId != null || actionLocked,
      canAcceptRequest: canAcceptShared,
      canRejectRequest: canRejectShared,
      confirmAcceptRequest,
      confirmRejectRequest,
      dismissRequestWithoutAction,
    }),
    [
      triggerTestIncomingOrder,
      openNextPendingRequest,
      current?.id,
      presentationKey,
      busyOrderId,
      actionLocked,
      canAcceptShared,
      canRejectShared,
      confirmAcceptRequest,
      confirmRejectRequest,
      dismissRequestWithoutAction,
    ],
  );

  return (
    <IncomingOrderAlertContext.Provider value={value}>
      {children}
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
