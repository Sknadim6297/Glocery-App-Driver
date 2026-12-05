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

import { isDriverOnboardingBypassEnabled } from '@/api/mode';
import { addSessionTeardownListener } from '@/api/session/sessionTeardown';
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
import { NewOrderRequestModal } from '@/components/orders/NewOrderRequestModal';
import { deliveryActiveHref } from '@/orders/runningOrderNav';
import { playIncomingOrderAlert, stopIncomingOrderAlert } from '@/utils/orderAlertSound';

type IncomingOrderAlertContextValue = {
  /** Re-open / restart the New Order Request screen for testing (checked-in only). */
  triggerTestIncomingOrder: () => void;
  /** Re-present the first available pending order (no details). */
  openNextPendingRequest: () => boolean;
  /**
   * Push / remote assignment hint — refresh assignments then open request screen.
   * Never invents an order when the id is absent from the live/local queue.
   */
  handleRemoteIncomingOrder: (orderId?: string | null) => Promise<boolean>;
  activeRequestOrderId: string | null;
  requestPresentationKey: number;
  requestBusy: boolean;
  canAcceptRequest: boolean;
  canRejectRequest: boolean;
  /** Live accept/reject failure message for the request screen. */
  requestActionError: string | null;
  /** Full-swipe Accept — returns false to snap the slider back. */
  confirmAcceptRequest: (orderId: string) => boolean | Promise<boolean>;
  /** Full-swipe Reject — returns false to snap the slider back. */
  confirmRejectRequest: (orderId: string) => boolean | Promise<boolean>;
  /** Hardware back / dismiss without accepting or declining. */
  dismissRequestWithoutAction: () => void;
};

const IncomingOrderAlertContext = createContext<IncomingOrderAlertContextValue | null>(null);

function sameIdList(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * One-at-a-time FIFO incoming-order alerts.
 * Presentation is a centered modal over Waiting for Orders — no full-screen route,
 * no order details before Accept.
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
    refresh,
  } = useDemoOrders();
  const dutyGateOk =
    isCheckedIn &&
    (approvalStatus === 'approved' || isDriverOnboardingBypassEnabled());

  const [queue, setQueue] = useState<string[]>([]);
  const [current, setCurrent] = useState<IncomingAlertOrder | null>(null);
  const [deadlineAt, setDeadlineAt] = useState(0);
  const [presentationKey, setPresentationKey] = useState(0);
  const [actionLocked, setActionLocked] = useState(false);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [requestActionError, setRequestActionError] = useState<string | null>(null);

  const knownIdsRef = useRef<Set<string>>(new Set());
  const wasCheckedInRef = useRef(false);
  const navigatingRef = useRef(false);
  const queueRef = useRef<string[]>([]);
  const currentRef = useRef<IncomingAlertOrder | null>(null);
  const availableRef = useRef(available);
  /** After push refresh: specific order id, or `'next'` for first pending. */
  const pendingRemoteRef = useRef<string | 'next' | null>(null);
  const lastRoutedIdRef = useRef<string | null>(null);
  const exitInFlightRef = useRef(false);

  useEffect(() => {
    availableRef.current = available;
  }, [available]);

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
    pendingRemoteRef.current = null;
    knownIdsRef.current = new Set();
    wasCheckedInRef.current = false;
    void stopIncomingOrderAlert();
  }, []);

  useEffect(() => addSessionTeardownListener(() => {
    resetAlertSession();
  }), [resetAlertSession]);

  const lookupSharedOrder = useCallback(
    (orderId: string): IncomingAlertOrder | null => {
      const match = available.find((order) => order.id === orderId);
      if (!match) return null;
      return { ...match, popupOnly: false };
    },
    [available],
  );

  const presentOrder = useCallback(
    (order: IncomingAlertOrder, _navMode: 'push' | 'replace' = 'push') => {
      // Already presenting this order — do not open a duplicate popup.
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
      lastRoutedIdRef.current = order.id;
      setCurrent(presented);
      currentRef.current = presented;
      setDeadlineAt(nextDeadline);
      setPresentationKey((value) => value + 1);
      setActionLocked(false);
      setRequestActionError(null);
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
    setRequestActionError(null);
    lastRoutedIdRef.current = null;
    // Stay on Waiting for Orders — modal closes in place.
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
      isApproved: dutyGateOk,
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
  }, [available, isCheckedIn, dutyGateOk, resetAlertSession]);

  useEffect(() => {
    if (!dutyGateOk) return;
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
    dutyGateOk,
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
    if (!dutyGateOk) return false;
    if (sheetVisible && current) return true;
    const next = available.find((order) => !isPopupOnlyOrder({ ...order, popupOnly: false }));
    if (!next) return false;
    presentOrder({ ...next, popupOnly: false }, sheetVisible ? 'replace' : 'push');
    return true;
  }, [available, current, dutyGateOk, presentOrder, sheetVisible]);

  const handleRemoteIncomingOrder = useCallback(
    async (orderId?: string | null): Promise<boolean> => {
      if (!dutyGateOk) return false;
      const targetId = typeof orderId === 'string' && orderId.trim() ? orderId.trim() : null;
      pendingRemoteRef.current = targetId ?? 'next';
      await Promise.resolve(refresh(true));
      return true;
    },
    [dutyGateOk, refresh],
  );

  useEffect(() => {
    if (!dutyGateOk) {
      pendingRemoteRef.current = null;
    }
  }, [dutyGateOk]);

  // Present after assignments refresh commits (avoids stale available snapshot).
  useEffect(() => {
    const pending = pendingRemoteRef.current;
    if (!pending || !dutyGateOk) return;

    if (pending !== 'next') {
      const match = available.find((order) => order.id === pending);
      if (match && !isPopupOnlyOrder({ ...match, popupOnly: false })) {
        pendingRemoteRef.current = null;
        presentOrder({ ...match, popupOnly: false }, sheetVisible ? 'replace' : 'push');
        return;
      }
      // Keep pending until a later refresh includes the id — never fabricate.
      return;
    }

    pendingRemoteRef.current = null;
    if (sheetVisible && currentRef.current) return;
    const next = available.find((order) => !isPopupOnlyOrder({ ...order, popupOnly: false }));
    if (!next) return;
    presentOrder({ ...next, popupOnly: false }, sheetVisible ? 'replace' : 'push');
  }, [available, dutyGateOk, presentOrder, sheetVisible]);

  const triggerTestIncomingOrder = useCallback(() => {
    if (!dutyGateOk) return;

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
  }, [available, dutyGateOk, sheetVisible, presentOrder]);

  const confirmAcceptRequest = useCallback(
    async (orderId: string): Promise<boolean> => {
      if (actionLocked) return false;
      if (!dutyGateOk) return false;

      const card = current;
      if (!card || card.id !== orderId) return false;
      if (isPopupOnlyOrder(card)) return false;
      if (deadlineAt > 0 && Date.now() >= deadlineAt) {
        handleOfferExpired(card);
        return false;
      }
      if (!available.some((order) => order.id === orderId)) return false;

      setActionLocked(true);
      setRequestActionError(null);
      void stopIncomingOrderAlert();

      const result = await Promise.resolve(accept(orderId, true));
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
        if (result.reason === 'api_failed') {
          setRequestActionError(
            result.message ?? 'Could not accept this assignment. Pull to refresh and try again.',
          );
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
      available,
      current,
      deadlineAt,
      dutyGateOk,
      handleOfferExpired,
      releaseBusy,
      resetAlertSession,
    ],
  );

  const confirmRejectRequest = useCallback(
    async (orderId: string): Promise<boolean> => {
      if (actionLocked) return false;
      const card = current;
      if (!card || card.id !== orderId) return false;
      if (isPopupOnlyOrder(card)) return false;
      if (!available.some((order) => order.id === orderId)) return false;

      setActionLocked(true);
      setRequestActionError(null);
      void stopIncomingOrderAlert();

      const result = await Promise.resolve(decline(orderId));
      if (!result.ok) {
        setActionLocked(false);
        if (result.reason === 'api_failed') {
          setRequestActionError(
            result.message ?? 'Could not reject this assignment. Try again or contact support.',
          );
        }
        return false;
      }

      setQueue((prev) => {
        const next = prev.filter((id) => id !== orderId);
        queueRef.current = next;
        return next;
      });

      void Promise.resolve(refresh(true));

      runAfterExit(() => {
        setActionLocked(false);
        advanceQueue();
      });
      return true;
    },
    [actionLocked, advanceQueue, available, current, decline, refresh, runAfterExit],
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
    dutyGateOk &&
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
      handleRemoteIncomingOrder,
      activeRequestOrderId: current?.id ?? null,
      requestPresentationKey: presentationKey,
      requestBusy: busyOrderId != null || actionLocked,
      canAcceptRequest: canAcceptShared,
      canRejectRequest: canRejectShared,
      requestActionError,
      confirmAcceptRequest,
      confirmRejectRequest,
      dismissRequestWithoutAction,
    }),
    [
      triggerTestIncomingOrder,
      openNextPendingRequest,
      handleRemoteIncomingOrder,
      current?.id,
      presentationKey,
      busyOrderId,
      actionLocked,
      canAcceptShared,
      canRejectShared,
      requestActionError,
      confirmAcceptRequest,
      confirmRejectRequest,
      dismissRequestWithoutAction,
    ],
  );

  const activeOrderId = current?.id ?? null;

  return (
    <IncomingOrderAlertContext.Provider value={value}>
      {children}
      <NewOrderRequestModal
        visible={sheetVisible && activeOrderId != null}
        resetKey={`${activeOrderId ?? 'none'}:${presentationKey}`}
        busy={busyOrderId != null || actionLocked}
        canAccept={canAcceptShared}
        canReject={canRejectShared}
        statusMessage={requestActionError}
        onAccept={() => {
          if (!activeOrderId) return false;
          return confirmAcceptRequest(activeOrderId);
        }}
        onReject={() => {
          if (!activeOrderId) return false;
          return confirmRejectRequest(activeOrderId);
        }}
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
