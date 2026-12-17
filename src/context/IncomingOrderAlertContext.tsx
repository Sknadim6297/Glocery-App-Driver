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

import { isLiveDriverAuthEnabled } from '@/api/mode';
import { getIncomingAssignmentKey } from '@/api/auth/mapDriverAssignments';
import { addSessionTeardownListener } from '@/api/session/sessionTeardown';
import type { DemoOrderRequest } from '@/constants/dashboardDemo';
import { INCOMING_ORDER_ALERT_MS } from '@/constants/incomingOrderAlert';
import { useAppSettings } from '@/context/AppSettingsContext';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoOrders } from '@/context/DemoOrdersContext';
import {
  enqueueIncomingIds,
} from '@/orders/incomingOrderAlertLogic';
import { NewOrderRequestModal } from '@/components/orders/NewOrderRequestModal';
import type { ParsedIncomingOrderPush } from '@/notifications/pushNotificationLogic';
import { deliveryActiveHref } from '@/orders/runningOrderNav';
import type { AssignmentReference } from '@/orders/demoOrderState';
import { playIncomingOrderAlert, stopIncomingOrderAlert } from '@/utils/orderAlertSound';

type IncomingOrderAlertContextValue = {
  /** Re-present the first available pending order (no details). */
  openNextPendingRequest: () => boolean;
  /**
   * Push / remote assignment hint — refresh assignments then open request screen.
   * Never invents an order when the id is absent from the backend assignment feed.
   */
  handleRemoteIncomingOrder: (target?: RemoteIncomingTarget | null) => Promise<boolean>;
  activeRequestOrderId: string | null;
  requestPresentationKey: number;
  requestBusy: boolean;
  canAcceptRequest: boolean;
  canRejectRequest: boolean;
  /** Live accept/reject failure message for the request screen. */
  requestActionError: string | null;
  /** Full-swipe Accept — returns false to snap the slider back. */
  confirmAcceptRequest: (orderId: string, assignment?: AssignmentReference) => boolean | Promise<boolean>;
  /** Full-swipe Reject — returns false to snap the slider back. */
  confirmRejectRequest: (orderId: string, assignment?: AssignmentReference) => boolean | Promise<boolean>;
  /** Hardware back / dismiss without accepting or declining. */
  dismissRequestWithoutAction: () => void;
};

type RemoteIncomingTarget = Pick<
  ParsedIncomingOrderPush,
  'orderId' | 'assignmentId' | 'assignmentVersion'
>;

function matchesRemoteTarget(order: DemoOrderRequest, target: RemoteIncomingTarget): boolean {
  if (target.orderId && order.id !== target.orderId) return false;
  if (target.assignmentId) return order.assignmentId === target.assignmentId;
  if (target.assignmentVersion) return order.assignmentVersion === target.assignmentVersion;
  return Boolean(target.orderId);
}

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
    approvalStatus === 'approved' && isLiveDriverAuthEnabled();

  const [queue, setQueue] = useState<string[]>([]);
  const [current, setCurrent] = useState<DemoOrderRequest | null>(null);
  const [deadlineAt, setDeadlineAt] = useState(0);
  const [presentationKey, setPresentationKey] = useState(0);
  const [actionLocked, setActionLocked] = useState(false);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [requestActionError, setRequestActionError] = useState<string | null>(null);

  const presentedAssignmentsRef = useRef(new Set<string>());
  const navigatingRef = useRef(false);
  const queueRef = useRef<string[]>([]);
  const currentRef = useRef<DemoOrderRequest | null>(null);
  const availableRef = useRef(available);
  /** After push refresh: specific order id, or `'next'` for first pending. */
  const pendingRemoteRef = useRef<RemoteIncomingTarget | 'next' | null>(null);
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
    void stopIncomingOrderAlert();
  }, []);

  useEffect(() => addSessionTeardownListener(() => {
    presentedAssignmentsRef.current.clear();
    resetAlertSession();
  }), [resetAlertSession]);

  const lookupSharedOrder = useCallback(
    (orderId: string): DemoOrderRequest | null => {
      const match = available.find((order) => getIncomingAssignmentKey(order) === orderId);
      if (!match) return null;
      return match;
    },
    [available],
  );

  const presentOrder = useCallback(
    (order: DemoOrderRequest, source: 'automatic' | 'manual' = 'automatic') => {
      const key = getIncomingAssignmentKey(order);
      if (source === 'automatic' && presentedAssignmentsRef.current.has(key)) return;
      // Already presenting this order — do not open a duplicate popup.
      if (
        sheetVisible &&
        currentRef.current != null &&
        getIncomingAssignmentKey(currentRef.current) === getIncomingAssignmentKey(order) &&
        lastRoutedIdRef.current === getIncomingAssignmentKey(order)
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
      presentedAssignmentsRef.current.add(key);
      lastRoutedIdRef.current = key;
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

    const nextQueue = dutyGateOk && notifications.newOrders ? [...queueRef.current] : [];
    while (nextQueue.length > 0) {
      const nextId = nextQueue.shift()!;
      const shared = lookupSharedOrder(nextId);
      if (!shared || presentedAssignmentsRef.current.has(nextId)) continue;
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
    setActionLocked(false);
    setRequestActionError(null);
    lastRoutedIdRef.current = null;
    // Stay on Waiting for Orders — modal closes in place.
  }, [dutyGateOk, lookupSharedOrder, notifications.newOrders, presentOrder]);

  const runAfterExit = useCallback((afterExit: () => void) => {
    if (exitInFlightRef.current) return;
    exitInFlightRef.current = true;
    afterExit();
    exitInFlightRef.current = false;
  }, []);

  const handleOfferExpired = useCallback(
    (order: DemoOrderRequest) => {
      if (actionLocked) return;
      // Never auto-reject store-assigned / Assigned New Order Requests.
      if (order.storeAssigned || order.status === 'Assigned') return;
      setActionLocked(true);
      void stopIncomingOrderAlert();

      expire(order.id);

      setQueue((prev) => {
        const key = getIncomingAssignmentKey(order);
        const next = prev.filter((id) => id !== key);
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
      if (
        !latest ||
        getIncomingAssignmentKey(latest) !== getIncomingAssignmentKey(current)
      ) return;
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
    if (!dutyGateOk) {
      const timer = setTimeout(resetAlertSession, 0);
      return () => clearTimeout(timer);
    }

    const pending = pendingRemoteRef.current;
    const eligible = available.filter((order) =>
      !presentedAssignmentsRef.current.has(getIncomingAssignmentKey(order)),
    );
    const requested = pending === 'next' ? eligible[0] : pending
      ? eligible.find((order) => matchesRemoteTarget(order, pending))
      : undefined;
    if (requested || pending === 'next' ||
        (pending && available.some((order) => matchesRemoteTarget(order, pending)))) {
      pendingRemoteRef.current = null;
    }

    const eligibleKeys = eligible.map(getIncomingAssignmentKey);
    const keys = new Set(eligibleKeys);
    const retained = queue.filter((key) => keys.has(key));
    const priority = requested && getIncomingAssignmentKey(requested);
    const next = enqueueIncomingIds(
      priority ? [priority] : [],
      [...retained, ...eligibleKeys],
    );
    if (!sameIdList(queue, next)) {
      queueRef.current = next;
      setQueue(next);
    }

    if (!notifications.newOrders || sheetVisible || current != null || !next.length) return;
    const order = eligible.find((offer) => getIncomingAssignmentKey(offer) === next[0]);
    if (order) presentOrder(order);
  }, [available, current, dutyGateOk, notifications.newOrders, presentOrder, queue, resetAlertSession, sheetVisible]);

  useEffect(() => {
    if (!current || actionLocked) return;
    if (
      available.some(
        (order) => getIncomingAssignmentKey(order) === getIncomingAssignmentKey(current),
      )
    ) return;
    const timer = setTimeout(() => {
      runAfterExit(() => {
        advanceQueue();
      });
    }, 0);
    return () => clearTimeout(timer);
  }, [actionLocked, available, current, runAfterExit, advanceQueue]);

  useEffect(() => {
    return () => {
      void stopIncomingOrderAlert();
    };
  }, []);

  const openNextPendingRequest = useCallback((): boolean => {
    if (!dutyGateOk) return false;
    if (sheetVisible && current) return true;
    const next = available[0];
    if (!next) return false;
    presentOrder(next, 'manual');
    return true;
  }, [available, current, dutyGateOk, presentOrder, sheetVisible]);

  const handleRemoteIncomingOrder = useCallback(
    async (target?: RemoteIncomingTarget | null): Promise<boolean> => {
      if (!dutyGateOk) return false;
      const hasTarget = Boolean(
        target?.orderId || target?.assignmentId || target?.assignmentVersion,
      );
      pendingRemoteRef.current = hasTarget ? target! : 'next';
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

  const confirmAcceptRequest = useCallback(
    async (orderId: string, assignment?: AssignmentReference): Promise<boolean> => {
      if (actionLocked) return false;
      if (!dutyGateOk) return false;

      const card = current;
      if (!card || card.id !== orderId) return false;
      if (deadlineAt > 0 && Date.now() >= deadlineAt) {
        handleOfferExpired(card);
        return false;
      }
      if (
        !available.some(
          (order) => getIncomingAssignmentKey(order) === getIncomingAssignmentKey(card),
        )
      ) return false;

      setActionLocked(true);
      setRequestActionError(null);
      void stopIncomingOrderAlert();

      const result = await Promise.resolve(accept(orderId, true, {
        ...assignment,
        offerKey: getIncomingAssignmentKey(card),
      }));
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
    async (orderId: string, assignment?: AssignmentReference): Promise<boolean> => {
      if (actionLocked || !dutyGateOk) return false;
      const card = current;
      if (!card || card.id !== orderId) return false;
      if (
        !available.some(
          (order) => getIncomingAssignmentKey(order) === getIncomingAssignmentKey(card),
        )
      ) return false;

      setActionLocked(true);
      setRequestActionError(null);
      void stopIncomingOrderAlert();

      const result = await Promise.resolve(decline(orderId, {
        ...assignment,
        offerKey: getIncomingAssignmentKey(card),
      }));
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
        const key = getIncomingAssignmentKey(card);
        const next = prev.filter((id) => id !== key);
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
    [actionLocked, advanceQueue, available, current, decline, dutyGateOk, refresh, runAfterExit],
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
    !actionLocked;

  const canRejectShared =
    dutyGateOk &&
    current != null &&
    !actionLocked &&
    busyOrderId == null;


  const value = useMemo(
    () => ({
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
        visible={dutyGateOk && sheetVisible && activeOrderId != null}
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
