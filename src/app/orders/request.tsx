import { Redirect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';

import { NewOrderRequestView } from '@/components/orders/NewOrderRequestView';
import { colors } from '@/constants/theme';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoOrders } from '@/context/DemoOrdersContext';
import { useIncomingOrderAlert } from '@/context/IncomingOrderAlertContext';
import { NEW_ORDER_REQUEST_FALLBACK_HREF } from '@/orders/newOrderRequest';
import { resolveRouteOrderId } from '@/orders/runningOrderNav';

/**
 * Dedicated New Order Request screen — swipe Accept / Reject.
 * No order-private details before acceptance.
 *
 * Important: do NOT Redirect while context is still attaching after navigation.
 * That race caused Maximum update depth exceeded (push ↔ Redirect loop).
 */
export default function NewOrderRequestScreen() {
  const { isCheckedIn } = useDemoDuty();
  const { available } = useDemoOrders();
  const params = useLocalSearchParams<{ orderId?: string | string[] }>();
  const routeOrderId = resolveRouteOrderId(params.orderId);
  const {
    activeRequestOrderId,
    requestPresentationKey,
    requestBusy,
    canAcceptRequest,
    canRejectRequest,
    confirmAcceptRequest,
    confirmRejectRequest,
    dismissRequestWithoutAction,
  } = useIncomingOrderAlert();

  const orderId = routeOrderId ?? activeRequestOrderId;
  const stale =
    routeOrderId != null &&
    activeRequestOrderId != null &&
    routeOrderId !== activeRequestOrderId;
  const awaitingSession =
    routeOrderId != null && activeRequestOrderId == null && !requestBusy;
  const stillPending =
    orderId != null && available.some((order) => order.id === orderId);
  const deepLinkDead =
    awaitingSession && routeOrderId != null && !stillPending;

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (requestBusy) return true;
      dismissRequestWithoutAction();
      return true;
    });
    return () => sub.remove();
  }, [dismissRequestWithoutAction, requestBusy]);

  const onAccept = useCallback((): boolean | Promise<boolean> => {
    if (!orderId || stale || awaitingSession) return false;
    return confirmAcceptRequest(orderId);
  }, [awaitingSession, confirmAcceptRequest, orderId, stale]);

  const onReject = useCallback((): boolean | Promise<boolean> => {
    if (!orderId || stale || awaitingSession) return false;
    return confirmRejectRequest(orderId);
  }, [awaitingSession, confirmRejectRequest, orderId, stale]);

  if (!isCheckedIn) {
    return <Redirect href="/duty/check-in" />;
  }

  if (!orderId || deepLinkDead || (stale && !requestBusy)) {
    return <Redirect href={NEW_ORDER_REQUEST_FALLBACK_HREF} />;
  }

  return (
    <View style={styles.root}>
      <StatusBar style="dark" />
      <NewOrderRequestView
        resetKey={`${orderId}:${requestPresentationKey}`}
        busy={requestBusy || awaitingSession}
        canAccept={canAcceptRequest && !awaitingSession}
        canReject={canRejectRequest && !awaitingSession}
        onAccept={onAccept}
        onReject={onReject}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.cream,
  },
});
