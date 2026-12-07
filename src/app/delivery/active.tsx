import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  BackHandler,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CustomerCallReasonModal } from '@/components/driver/CustomerCallReasonModal';
import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { PickupConfirmModal } from '@/components/driver/PickupConfirmModal';
import { ReportDeliveryIssueModal } from '@/components/driver/ReportDeliveryIssueModal';
import { StoreHandoverModal } from '@/components/driver/StoreHandoverModal';
import { OrderProductList } from '@/components/orders/OrderProductList';
import { ActionButton } from '@/components/ui/ActionButton';
import { SlideToConfirm } from '@/components/ui/SlideToConfirm';
import {
  DRIVER_PROGRESS_STAGES,
  DELIVERY_STAGE_LABELS,
  getDeliveryStepIndex,
  getArrivedCustomerCtaLabel,
  getStageCtaLabel,
  getStageHeadline,
  resolveCustomerDialTarget,
  resolveStoreDialTarget,
  type CustomerCallReason,
  type DemoActiveDelivery,
  type DeliveryIssueReason,
  type DeliveryStage,
} from '@/constants/dashboardDemo';
import { colors, control, fonts, radii, shadow, space, typeScale } from '@/constants/theme';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoOrders } from '@/context/DemoOrdersContext';
import type { DriverOrderDetailPatch } from '@/api/auth/mapDriverOrderDetail';
import { useDemoSession } from '@/context/DemoSessionContext';
import { useDriverDrawer } from '@/context/DriverDrawerContext';
import { isLiveApiDataMode } from '@/api/mode';
import { customerCallReasonLabel } from '@/orders/customerCall';
import {
  canStartReturn,
  getIssuePolicy,
  getReturnCtaLabel,
  getReturnProgressIndex,
  isRetryEligible,
  isReturnRequired,
  issueReasonLabel,
  RETURN_STAGE_LABELS,
  RETURN_STAGES,
} from '@/orders/failedDelivery';
import {
  canOpenCustomerDirections,
  canOpenFinalDeliveryReview,
  canRevealCustomerDeliveryDetails,
  getArrivedPickupCtaLabel,
  isPickupVerifiedPreview,
  listActiveOrderItems,
  resolveCustomerOrderAmountLabel,
  resolveDeliveryPickupBoxNumber,
  resolvePickupNote,
} from '@/orders/mockDeliveryServices';
import {
  deliveryFinalReviewHref,
  deliveryPaymentHref,
  deliveryPickupScanHref,
  deliveryPieceReviewHref,
  deliveryProofHref,
  RUNNING_ORDERS_HREF,
} from '@/orders/runningOrderNav';
import { useScopedRunningDelivery } from '@/orders/useScopedRunningDelivery';

/**
 * Active Delivery — local last-mile workflow (frontend only).
 * Stage transitions and history use DemoOrdersContext. No live GPS or backend.
 * Scoped by ?orderId= when provided — stale ids never mutate another order.
 */
export default function ActiveDeliveryScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const compact = width < 360;
  const { isOpen, closeDrawer } = useDriverDrawer();
  const { isCheckedIn } = useDemoDuty();
  const { session } = useDemoSession();
  const {
    transitionLock,
    busyOrderId,
    runningCount,
    advanceStage,
    ensurePieceReviewDraft,
    reportIssue,
    retryDelivery,
    startReturn,
    advanceReturn,
    completeReturn,
    escalateIssue,
    recordContactAttempt,
    releaseBusy,
    orderDetailsById,
    refreshOrderDetail,
  } = useDemoOrders();
  const { delivery: activeDelivery, staleExplicitId } = useScopedRunningDelivery();
  const driverPhone = session.signedIn ? session.phone : undefined;
  const liveApiMode = isLiveApiDataMode();
  const activeDeliveryId = activeDelivery?.id;
  const orderDetailState = activeDeliveryId ? orderDetailsById[activeDeliveryId] : undefined;
  const orderDetailStatus = orderDetailState?.status;
  const liveOrderDetails = orderDetailState?.details;

  useEffect(() => {
    if (
      liveApiMode &&
      activeDeliveryId &&
      (!orderDetailStatus || orderDetailStatus === 'idle')
    ) {
      void refreshOrderDetail(activeDeliveryId);
    }
  }, [liveApiMode, activeDeliveryId, orderDetailStatus, refreshOrderDetail]);

  const [confirmPickup, setConfirmPickup] = useState(false);
  const [confirmIssue, setConfirmIssue] = useState(false);
  const [confirmCall, setConfirmCall] = useState(false);
  const [callDialBusy, setCallDialBusy] = useState(false);
  const [confirmHandover, setConfirmHandover] = useState(false);
  const [actionHint, setActionHint] = useState<string | null>(null);

  const locked = transitionLock || busyOrderId != null;
  const returnFlow = activeDelivery?.returnFlow ?? null;
  const issueRequiresImmediateReturn =
    Boolean(activeDelivery?.issue) &&
    !returnFlow &&
    isReturnRequired(activeDelivery!.issue!, activeDelivery!.retryCount ?? 0);
  const primaryCtaLabel = returnFlow
    ? getReturnCtaLabel(returnFlow.stage)
    : issueRequiresImmediateReturn
      ? 'Return to Store'
      : activeDelivery?.stage === 'arrived_pickup' || activeDelivery?.stage === 'accepted'
        ? getArrivedPickupCtaLabel(activeDelivery)
        : activeDelivery?.stage === 'arrived_customer'
          ? getArrivedCustomerCtaLabel(activeDelivery)
          : activeDelivery
            ? getStageCtaLabel(activeDelivery.stage)
            : null;

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isOpen) {
        closeDrawer();
        return true;
      }
      if (confirmPickup) {
        setConfirmPickup(false);
        return true;
      }
      if (confirmIssue) {
        setConfirmIssue(false);
        return true;
      }
      if (confirmHandover) {
        setConfirmHandover(false);
        return true;
      }
      if (router.canGoBack()) {
        router.back();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [isOpen, closeDrawer, confirmPickup, confirmIssue, confirmHandover]);

  const onPrimaryAction = useCallback(() => {
    void (async () => {
    if (!activeDelivery || locked) return;

    if (activeDelivery.returnFlow) {
      const stage = activeDelivery.returnFlow.stage;
      if (stage === 'arrived_at_store' || stage === 'handover_pending') {
        setConfirmHandover(true);
        return;
      }
      const result = await Promise.resolve(advanceReturn(activeDelivery.id));
      if (!result.ok) {
        setActionHint(
          result.reason === 'api_failed'
            ? result.message ?? 'Server rejected the return update.'
            : 'Unable to update return status right now.',
        );
        return;
      }
      releaseBusy();
      setActionHint(null);
      return;
    }

    if (
      activeDelivery.issue &&
      getIssuePolicy(activeDelivery.issue.reason).returnRequired
    ) {
      const started = await Promise.resolve(startReturn(activeDelivery.id));
      if (!started.ok) {
        setActionHint(
          started.reason === 'api_failed'
            ? started.message ?? 'Server rejected return start.'
            : 'Unable to start return to store right now.',
        );
        return;
      }
      releaseBusy();
      setActionHint('Return initiated. Follow the return steps to the store.');
      return;
    }

    if (activeDelivery.stage === 'arrived_pickup' || activeDelivery.stage === 'accepted') {
      if (!isPickupVerifiedPreview(activeDelivery)) {
        router.push(deliveryPickupScanHref(activeDelivery.id));
        return;
      }
      setConfirmPickup(true);
      return;
    }

    if (activeDelivery.stage === 'arrived_customer') {
      if (
        liveApiMode &&
        !activeDelivery.pieceReviewConfirmed &&
        (!(liveOrderDetails?.payment ?? activeDelivery.payment) ||
          !(liveOrderDetails?.dropoff ?? activeDelivery.dropoff) ||
          !liveOrderDetails ||
          !liveOrderDetails.items?.length ||
          liveOrderDetails.items.some((item) => item.name == null || item.qty == null))
      ) {
        setActionHint(
          'Payment type and complete item quantities must be available from order details before item review.',
        );
        return;
      }
      if (canOpenFinalDeliveryReview(activeDelivery)) {
        router.push(deliveryFinalReviewHref(activeDelivery.id));
        return;
      }
      if (activeDelivery.customerPaymentConfirmed) {
        router.push(deliveryProofHref(activeDelivery.id));
        return;
      }
      if (activeDelivery.pieceReviewConfirmed) {
        router.push(deliveryPaymentHref(activeDelivery.id));
        return;
      }
      const seeded = ensurePieceReviewDraft(activeDelivery.id);
      if (!seeded.ok) {
        setActionHint('Unable to open item review for this order.');
        return;
      }
      releaseBusy();
      router.push(deliveryPieceReviewHref(activeDelivery.id));
      return;
    }

    if (activeDelivery.stage === 'delivered') {
      setActionHint('Delivery already completed.');
      return;
    }

    const result = await Promise.resolve(advanceStage(activeDelivery.id));
    if (!result.ok) {
      setActionHint(
        result.reason === 'wrong_order'
          ? 'This order is no longer running.'
          : result.reason === 'api_failed'
            ? 'Server rejected the stage update.'
            : 'Unable to update delivery status right now.',
      );
      return;
    }
    releaseBusy();
    if (result.stage === 'arrived_customer') {
      setActionHint('Arrived at the customer location.');
      return;
    }
    setActionHint(null);
    })();
  }, [
    activeDelivery,
    locked,
    advanceStage,
    advanceReturn,
    startReturn,
    ensurePieceReviewDraft,
    releaseBusy,
    liveApiMode,
    liveOrderDetails,
  ]);

  const onConfirmPickup = useCallback(async (): Promise<boolean> => {
    if (
      !activeDelivery ||
      locked ||
      (activeDelivery.stage !== 'arrived_pickup' && activeDelivery.stage !== 'accepted')
    ) {
      return false;
    }
    if (!isPickupVerifiedPreview(activeDelivery)) {
      setActionHint('Scan the order pickup QR before confirming pickup.');
      setConfirmPickup(false);
      router.push(deliveryPickupScanHref(activeDelivery.id));
      return false;
    }
    const result = await Promise.resolve(advanceStage(activeDelivery.id));
    if (!result.ok) {
      if (result.reason === 'pickup_unverified') {
        setActionHint('Scan the order pickup QR before confirming pickup.');
        setConfirmPickup(false);
        router.push(deliveryPickupScanHref(activeDelivery.id));
        return false;
      }
      setActionHint(
        result.reason === 'wrong_order'
          ? 'This order is no longer running.'
          : result.reason === 'api_failed'
            ? 'Server rejected pickup confirmation.'
            : 'Unable to confirm pickup right now.',
      );
      return false;
    }
    setConfirmPickup(false);
    releaseBusy();
    setActionHint(null);
    return true;
  }, [activeDelivery, locked, advanceStage, releaseBusy]);

  const onReportIssue = useCallback(
    (payload: {
      reason: DeliveryIssueReason;
      notes: string;
      codCashRecorded?: boolean;
    }) => {
      void (async () => {
        if (!activeDelivery || locked) return;
        const result = await Promise.resolve(
          reportIssue({
            orderId: activeDelivery.id,
            reason: payload.reason,
            notes: payload.notes,
            codCashRecorded: payload.codCashRecorded,
          }),
        );
        setConfirmIssue(false);
        if (!result.ok) {
          if (result.reason === 'duplicate') {
            setActionHint('An issue is already recorded for this order.');
          } else if (result.reason === 'notes_required') {
            setActionHint(result.message ?? 'Add notes for this issue type.');
          } else if (result.reason === 'api_failed') {
            setActionHint(result.message ?? 'Server rejected the issue report.');
          } else {
            setActionHint('Unable to report issue right now.');
          }
          return;
        }
        releaseBusy();
        setActionHint('Issue recorded. Follow the next steps shown below.');
      })();
    },
    [activeDelivery, locked, reportIssue, releaseBusy],
  );

  const onRetryDelivery = useCallback(() => {
    if (!activeDelivery || locked) return;
    const result = retryDelivery(activeDelivery.id);
    if (!result.ok) {
      setActionHint(
        result.reason === 'max_retries'
          ? 'Retry limit reached. Return this order to the store.'
          : 'Retry is not available for this issue.',
      );
      return;
    }
    setActionHint('Retry started. Continue delivery from en route.');
  }, [activeDelivery, locked, retryDelivery]);

  const onStartReturn = useCallback(() => {
    void (async () => {
      if (!activeDelivery || locked) return;
      const result = await Promise.resolve(startReturn(activeDelivery.id));
      if (!result.ok) {
        setActionHint(
          result.reason === 'api_failed'
            ? result.message ?? 'Server rejected return start.'
            : 'Unable to start return to store right now.',
        );
        return;
      }
      releaseBusy();
      setActionHint('Return initiated. Follow the return steps to the store.');
    })();
  }, [activeDelivery, locked, startReturn, releaseBusy]);

  const onEscalate = useCallback(() => {
    if (!activeDelivery || locked) return;
    const result = escalateIssue(activeDelivery.id);
    if (!result.ok) {
      setActionHint('Unable to escalate right now.');
      return;
    }
    router.push('/support');
  }, [activeDelivery, locked, escalateIssue]);

  const onConfirmHandover = useCallback(async (): Promise<boolean> => {
    if (!activeDelivery || locked) return false;
    const result = await Promise.resolve(completeReturn(activeDelivery.id, true));
    if (!result.ok) {
      setActionHint(
        result.reason === 'handover_required'
          ? 'Store handover confirmation is required.'
          : result.reason === 'api_failed'
            ? result.message ?? 'Server rejected return completion.'
            : 'Unable to complete return right now.',
      );
      return false;
    }
    setConfirmHandover(false);
    releaseBusy();
    setActionHint(`Returned to store · #${result.historyEntry.id} added to history`);
    return true;
  }, [activeDelivery, locked, completeReturn, releaseBusy]);

  const stickyUsesSlide =
    primaryCtaLabel === 'Start Delivery' || primaryCtaLabel === 'Reached Customer';

  const onStickySlideConfirm = useCallback(async (): Promise<boolean> => {
    if (!activeDelivery || locked) return false;
    if (activeDelivery.stage !== 'picked_up' && activeDelivery.stage !== 'en_route') {
      return false;
    }
    const result = await Promise.resolve(advanceStage(activeDelivery.id));
    if (!result.ok) {
      setActionHint(
        result.reason === 'wrong_order'
          ? 'This order is no longer running.'
          : result.reason === 'api_failed'
            ? 'Server rejected the stage update.'
            : 'Unable to update delivery status right now.',
      );
      return false;
    }
    releaseBusy();
    if (result.stage === 'arrived_customer') {
      setActionHint('Arrived at the customer location.');
    } else {
      setActionHint(null);
    }
    return true;
  }, [activeDelivery, locked, advanceStage, releaseBusy]);

  const openDirections = useCallback(
    async (
      destination: string,
      coords?: { latitude?: number; longitude?: number } | null,
    ) => {
      const lat = coords?.latitude;
      const lng = coords?.longitude;
      const dest =
        typeof lat === 'number' &&
        Number.isFinite(lat) &&
        typeof lng === 'number' &&
        Number.isFinite(lng)
          ? `${lat},${lng}`
          : destination.trim();
      if (!dest) {
        setActionHint('No destination address available.');
        return;
      }
      const url = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`;
      try {
        const canOpen = await Linking.canOpenURL(url);
        if (!canOpen) {
          setActionHint('Could not open maps for this destination.');
          return;
        }
        await Linking.openURL(url);
        setActionHint(null);
      } catch {
        setActionHint('Could not open maps for this destination.');
      }
    },
    [],
  );

  const openCustomerCallReason = useCallback(() => {
    if (!activeDelivery) return;
    if (!canRevealCustomerDeliveryDetails(activeDelivery)) {
      setActionHint('Customer contact unlocks after you accept the order.');
      return;
    }
    const phone = liveApiMode
      ? orderDetailsById[activeDelivery.id]?.details?.customerPhone ?? activeDelivery.customerPhone
      : activeDelivery.customerPhone;
    const target = resolveCustomerDialTarget(phone, driverPhone);
    if (!target.ok) {
      setActionHint(
        target.reason === 'driver_number'
          ? 'Customer number is unavailable for this order.'
          : 'Customer number is unavailable.',
      );
      return;
    }
    setConfirmCall(true);
  }, [activeDelivery, driverPhone, liveApiMode, orderDetailsById]);

  const onConfirmCustomerCall = useCallback(
    async (payload: { reason: CustomerCallReason; notes: string }) => {
      if (!activeDelivery || callDialBusy) return;
      const orderId = activeDelivery.id;
      if (!canRevealCustomerDeliveryDetails(activeDelivery)) {
        setConfirmCall(false);
        setActionHint('Customer contact unlocks after you accept the order.');
        return;
      }
      const phone = liveApiMode
        ? orderDetailsById[activeDelivery.id]?.details?.customerPhone ?? activeDelivery.customerPhone
        : activeDelivery.customerPhone;
      const target = resolveCustomerDialTarget(phone, driverPhone);
      if (!target.ok) {
        setConfirmCall(false);
        setActionHint(
          target.reason === 'driver_number'
            ? 'Customer number is unavailable for this order.'
            : 'Customer number is unavailable.',
        );
        return;
      }

      setCallDialBusy(true);
      try {
        const canOpen = await Linking.canOpenURL(target.telUrl);
        if (!canOpen) {
          setActionHint('Could not open the phone dialer.');
          return;
        }
        await Linking.openURL(target.telUrl);
        const recorded = recordContactAttempt({
          orderId,
          reason: payload.reason,
          notes: payload.notes,
        });
        if (!recorded.ok) {
          if (recorded.reason === 'duplicate') {
            setActionHint('Call already recorded. Wait a moment before trying again.');
          } else if (recorded.reason === 'max_attempts') {
            setActionHint('Contact attempt limit reached for this order.');
          } else if (recorded.reason === 'notes_required') {
            setActionHint(recorded.message ?? 'Add an explanation for Other.');
          } else if (recorded.reason === 'wrong_order' || recorded.reason === 'empty') {
            setActionHint('This order is no longer running.');
          } else {
            setActionHint('Could not record call reason for this order.');
          }
          return;
        }
        setConfirmCall(false);
        setActionHint(
          `Dialer opened · ${customerCallReasonLabel(payload.reason)} (not marked answered)`,
        );
      } catch {
        setActionHint('Could not open the phone dialer.');
      } finally {
        setCallDialBusy(false);
      }
    },
    [activeDelivery, callDialBusy, driverPhone, recordContactAttempt, liveApiMode, orderDetailsById],
  );

  const openStoreDialer = useCallback(async () => {
    if (!activeDelivery) return;
    const storePhone = liveApiMode
      ? orderDetailsById[activeDelivery.id]?.details?.storePhone ?? activeDelivery.storePhone
      : activeDelivery.storePhone;
    const target = resolveStoreDialTarget(storePhone);
    if (!target.ok) {
      setActionHint('Store number is unavailable.');
      return;
    }
    try {
      const canOpen = await Linking.canOpenURL(target.telUrl);
      if (!canOpen) {
        setActionHint('Could not open the phone dialer.');
        return;
      }
      await Linking.openURL(target.telUrl);
      setActionHint(null);
    } catch {
      setActionHint('Could not open the phone dialer.');
    }
  }, [activeDelivery, liveApiMode, orderDetailsById]);

  const footerPad = Math.max(insets.bottom, space.sm);

  return (
    <DriverScreenLayout
      title="Active Delivery"
      headerRight={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Help and Support"
          onPress={() => router.push('/support')}
          style={({ pressed }) => [styles.headerSupport, pressed && styles.pressed]}
          testID="active-header-support">
          <SupportGlyph />
        </Pressable>
      }>
      <View style={styles.shell} testID="active-delivery-screen">
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.content,
            compact && styles.contentCompact,
            {
              paddingBottom:
                (activeDelivery && primaryCtaLabel
                  ? stickyUsesSlide
                    ? 120
                    : 88
                  : space.xl) + footerPad,
            },
          ]}>
          {actionHint ? (
            <View style={styles.hintBanner} testID="active-action-hint">
              <Text style={styles.hintBannerText}>{actionHint}</Text>
            </View>
          ) : null}
          {liveApiMode && activeDelivery && orderDetailState?.status === 'loading' ? (
            <View style={styles.panel} testID="active-order-details-loading">
              <Text style={styles.panelTitle}>Loading order details…</Text>
            </View>
          ) : null}
          {liveApiMode && activeDelivery && orderDetailState?.status === 'error' ? (
            <View style={styles.panel} testID="active-order-details-error">
              <Text style={styles.panelTitle}>Order details unavailable</Text>
              <Text style={styles.hintBannerText}>
                {orderDetailState.error ?? 'Unable to load order details.'}
              </Text>
              <ActionButton
                label="Retry order details"
                variant="secondary"
                onPress={() => void refreshOrderDetail(activeDelivery.id)}
                testID="active-order-details-retry"
              />
            </View>
          ) : null}

          {activeDelivery ? (
            <ActiveDeliveryBody
              delivery={activeDelivery}
              liveApiMode={liveApiMode}
              liveOrderDetails={liveOrderDetails}
              driverPhone={driverPhone}
              locked={locked}
              onDirections={openDirections}
              onCallStore={openStoreDialer}
              onCallCustomer={openCustomerCallReason}
              onReportIssue={() => setConfirmIssue(true)}
              onRetry={onRetryDelivery}
              onStartReturn={onStartReturn}
              onEscalate={onEscalate}
              onScanPickup={() => router.push(deliveryPickupScanHref(activeDelivery.id))}
            />
          ) : (
            <EmptyActiveState
              checkedIn={isCheckedIn}
              staleExplicitId={staleExplicitId}
              runningCount={runningCount}
            />
          )}
        </ScrollView>

        {activeDelivery && primaryCtaLabel ? (
          <View
            style={[styles.stickyBar, { paddingBottom: footerPad }]}
            testID="active-sticky-actions">
            {stickyUsesSlide ? (
              <SlideToConfirm
                key={`${activeDelivery.id}:${primaryCtaLabel}`}
                label={`Slide to ${primaryCtaLabel}`}
                resetKey={`${activeDelivery.id}:${primaryCtaLabel}`}
                disabled={locked}
                loading={locked}
                onConfirm={onStickySlideConfirm}
                testID="active-stage-slide"
              />
            ) : (
              <ActionButton
                label={primaryCtaLabel}
                variant="primary"
                disabled={locked}
                onPress={onPrimaryAction}
                accessibilityLabel={primaryCtaLabel}
                testID="active-stage-cta"
                style={styles.stickyCta}
              />
            )}
          </View>
        ) : null}
      </View>

      <PickupConfirmModal
        visible={confirmPickup}
        orderId={activeDelivery?.id ?? ''}
        storeName={
          liveApiMode
            ? liveOrderDetails?.pickup ?? activeDelivery?.pickup ?? 'Unavailable'
            : activeDelivery?.pickup ?? 'the store'
        }
        pickupVerified={
          activeDelivery ? isPickupVerifiedPreview(activeDelivery) : false
        }
        busy={locked}
        onCancel={() => setConfirmPickup(false)}
        onConfirm={onConfirmPickup}
      />

      <ReportDeliveryIssueModal
        visible={confirmIssue}
        payment={
          liveApiMode
            ? liveOrderDetails?.payment ?? activeDelivery?.payment
            : activeDelivery?.payment
        }
        collectAmount={
          liveApiMode
            ? liveOrderDetails?.collectAmount ?? activeDelivery?.collectAmount
            : activeDelivery?.collectAmount
        }
        title="Undelivered"
        onCancel={() => setConfirmIssue(false)}
        onConfirm={onReportIssue}
      />

      <CustomerCallReasonModal
        key={confirmCall ? `call-${activeDelivery?.id ?? 'none'}` : 'call-closed'}
        visible={confirmCall && activeDelivery != null}
        orderId={activeDelivery?.id ?? ''}
        customerName={
          liveApiMode
            ? liveOrderDetails?.customerName ?? activeDelivery?.customerName ?? 'Unavailable'
            : activeDelivery?.customerName
        }
        busy={callDialBusy}
        onCancel={() => {
          if (callDialBusy) return;
          setConfirmCall(false);
        }}
        onConfirm={(payload) => {
          void onConfirmCustomerCall(payload);
        }}
      />

      <StoreHandoverModal
        visible={confirmHandover}
        orderId={activeDelivery?.id ?? ''}
        storeName={
          liveApiMode
            ? liveOrderDetails?.pickup ?? activeDelivery?.pickup ?? 'Unavailable'
            : activeDelivery?.pickup ?? 'the store'
        }
        issueReason={
          activeDelivery?.issue ? issueReasonLabel(activeDelivery.issue.reason) : 'Issue'
        }
        busy={locked}
        onCancel={() => setConfirmHandover(false)}
        onConfirm={onConfirmHandover}
      />
    </DriverScreenLayout>
  );
}

function ActiveDeliveryBody({
  delivery,
  liveApiMode,
  liveOrderDetails,
  driverPhone,
  locked,
  onDirections,
  onCallStore,
  onCallCustomer,
  onReportIssue,
  onRetry,
  onStartReturn,
  onEscalate,
  onScanPickup,
}: {
  delivery: DemoActiveDelivery;
  liveApiMode: boolean;
  liveOrderDetails?: DriverOrderDetailPatch;
  driverPhone?: string;
  locked: boolean;
  onDirections: (
    destination: string,
    coords?: { latitude?: number; longitude?: number } | null,
  ) => void;
  onCallStore: () => void;
  onCallCustomer: () => void;
  onReportIssue: () => void;
  onRetry: () => void;
  onStartReturn: () => void;
  onEscalate: () => void;
  onScanPickup: () => void;
}) {
  const step = getDeliveryStepIndex(delivery.stage);
  const totalSteps = DRIVER_PROGRESS_STAGES.length;
  const displayPickup = liveApiMode
    ? liveOrderDetails?.pickup ?? delivery.pickup ?? 'Unavailable'
    : delivery.pickup ?? 'Unavailable';
  const displayPickupAddress = liveApiMode
    ? liveOrderDetails?.pickupAddress ?? delivery.pickupAddress ?? 'Unavailable'
    : delivery.pickupAddress ?? 'Unavailable';
  const displayDropoff = liveApiMode
    ? liveOrderDetails?.dropoff ?? delivery.dropoff ?? 'Unavailable'
    : delivery.dropoff ?? 'Unavailable';
  const displayCustomerName = liveApiMode
    ? liveOrderDetails?.customerName ?? delivery.customerName ?? 'Unavailable'
    : delivery.customerName?.trim() || 'Customer';
  const displayCustomerPhone = liveApiMode
    ? liveOrderDetails?.customerPhone ?? delivery.customerPhone
    : delivery.customerPhone;
  const displayStorePhone = liveApiMode
    ? liveOrderDetails?.storePhone ?? delivery.storePhone
    : delivery.storePhone;
  const displayPayment = liveApiMode
    ? liveOrderDetails?.payment ?? delivery.payment ?? 'Unavailable'
    : delivery.payment ?? 'Unavailable';
  const displayPaymentStatus = liveApiMode
    ? liveOrderDetails?.paymentStatus ?? delivery.paymentStatus ?? 'Unavailable'
    : delivery.paymentStatus;
  const displayItemCount = liveApiMode
    ? liveOrderDetails?.itemCount == null
      ? delivery.itemCount == null
        ? 'Unavailable'
        : String(delivery.itemCount)
      : String(liveOrderDetails.itemCount)
    : String(delivery.itemCount);
  const displayOrderAmount = liveApiMode
    ? liveOrderDetails?.orderTotal ??
      liveOrderDetails?.collectAmount ??
      delivery.orderTotal ??
      delivery.collectAmount ??
      null
    : resolveCustomerOrderAmountLabel(delivery);
  const displayOrderAmountTitle = liveApiMode
    ? liveOrderDetails?.orderTotal
      ? 'Order total'
      : liveOrderDetails?.collectAmount
        ? 'Amount to collect'
        : 'Order total'
    : 'Order amount';
  const displayItems = liveApiMode ? liveOrderDetails?.items ?? [] : listActiveOrderItems(delivery);
  const displayLandmark = liveApiMode ? liveOrderDetails?.landmark : delivery.landmark;
  const displayInstructions = liveApiMode
    ? liveOrderDetails?.deliveryInstructions
    : delivery.deliveryInstructions;
  const displayPickupLatitude = liveApiMode
    ? liveOrderDetails?.dropoffLatitude
    : delivery.dropoffLatitude;
  const displayPickupLongitude = liveApiMode
    ? liveOrderDetails?.dropoffLongitude
    : delivery.dropoffLongitude;
  const showCod =
    displayPayment === 'COD' && Boolean(displayOrderAmount);
  const storeDial = resolveStoreDialTarget(displayStorePhone);
  const customerDial = resolveCustomerDialTarget(displayCustomerPhone, driverPhone);
  const customerName = displayCustomerName;
  const issue = delivery.issue ?? null;
  const returnFlow = delivery.returnFlow ?? null;
  const retryCount = delivery.retryCount ?? 0;
  const canRetry = issue ? isRetryEligible(issue, retryCount) : false;
  const canReturn = issue ? canStartReturn(issue, retryCount) && !returnFlow : false;
  const showReportIssue =
    !issue &&
    !returnFlow &&
    (delivery.stage === 'en_route' ||
      delivery.stage === 'picked_up' ||
      delivery.stage === 'arrived_customer');
  const headline = returnFlow
    ? RETURN_STAGE_LABELS[returnFlow.stage]
    : issue
      ? 'Delivery issue reported'
      : getStageHeadline(delivery.stage);
  const showArrivalConfirm = !issue && !returnFlow && delivery.stage === 'arrived_customer';
  const pickupVerified = isPickupVerifiedPreview(delivery);
  const boxNumber = resolveDeliveryPickupBoxNumber(delivery);
  const customerDetailsUnlocked = canRevealCustomerDeliveryDetails(delivery);
  const customerDirectionsEnabled =
    canOpenCustomerDirections(delivery) &&
    (!liveApiMode || Boolean(liveOrderDetails?.dropoff));
  const pickupNote = resolvePickupNote(delivery.id);
  // Show store pickup panel only while verification is still needed.
  // After verify (and after Confirm Pickup), the full section is removed.
  const showPickupGate =
    !returnFlow &&
    !issue &&
    !pickupVerified &&
    (delivery.stage === 'arrived_pickup' || delivery.stage === 'accepted') &&
    Boolean(boxNumber || delivery.pickupQrPayload);

  return (
    <>
      <View style={styles.summary} testID={`active-order-${delivery.id}`}>
        <View style={styles.summaryTop}>
          <Text style={styles.orderRef}>Order #{delivery.id}</Text>
          {returnFlow ? (
            <View style={styles.badgeReturn} testID="active-return-badge">
              <Text style={styles.badgeReturnText}>Returning</Text>
            </View>
          ) : (
            <StatusBadge stage={delivery.stage} />
          )}
        </View>
        <Text style={styles.headline}>{headline}</Text>
      </View>

      {showArrivalConfirm ? (
        <View style={styles.arrivalBanner} testID="active-arrival-confirm">
          <Text style={styles.arrivalTitle}>Reached customer</Text>
          <Text style={styles.arrivalBody}>
            You are at the delivery location for {customerName}. Order details stay on this screen.
            {delivery.billSnapshot?.status === 'all_rejected'
              ? ' All items were rejected — use Undelivered / Return. Successful delivery is blocked.'
              : delivery.billSnapshot?.hasRejections &&
                  delivery.billSnapshot.status === 'unresolved' &&
                  displayPayment === 'COD'
                ? ' Item adjustments need pricing — amount pending calculation. COD completion is blocked until resolved.'
                : delivery.proofPhotoConfirmed || delivery.previewProofUploaded
                  ? ' Next step is Final Delivery Review, then Slide to Delivered.'
                  : delivery.customerPaymentConfirmed
                    ? ' Next step is product photo proof.'
                    : delivery.pieceReviewConfirmed
                      ? ' Next step is Confirm Payment.'
                      : ' Next step is item review at the door.'}
          </Text>
        </View>
      ) : null}

      <View style={styles.panel}>
        <View style={styles.progressHeader}>
          <Text style={styles.panelTitle}>Delivery progress</Text>
          <Text style={styles.progressStep} testID="active-progress-step">
            Step {Math.min(step, totalSteps)} of {totalSteps}
          </Text>
        </View>
        <ProgressSegments stage={delivery.stage} />
      </View>

      {showPickupGate ? (
        <View style={styles.pickupCard} testID="active-pickup-gate">
          <View style={styles.pickupHeader}>
            <Text style={styles.pickupTitle}>Store pickup</Text>
            <Text style={styles.pickupBadge} testID="active-pickup-status">
              Required
            </Text>
          </View>
          <View style={styles.pickupRow}>
            <View style={styles.pickupBoxWrap}>
              <Text style={styles.pickupBoxLabel}>Box</Text>
              <Text style={styles.pickupBoxNumber} testID="active-pickup-box-number">
                {boxNumber || '————'}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Scan QR or enter pickup code"
              disabled={locked}
              onPress={onScanPickup}
              style={({ pressed }) => [
                styles.pickupScanBtn,
                locked && styles.btnDisabled,
                pressed && !locked && styles.pressed,
              ]}
              testID="active-scan-pickup">
              <MaterialCommunityIcons name="qrcode-scan" size={16} color={colors.ink} />
              <Text style={styles.pickupScanText}>Scan</Text>
            </Pressable>
          </View>
          <Text style={styles.pickupHint} testID="active-pickup-instructions">
            Find this box, then scan QR or enter the 4-digit code.
          </Text>
          {pickupNote ? (
            <Text style={styles.pickupHint} testID="active-pickup-note">
              {pickupNote}
            </Text>
          ) : null}
        </View>
      ) : null}

      <OrderProductList
        items={displayItems}
        paymentLabel={displayPayment}
        paymentStatusLabel={displayPaymentStatus}
        orderAmountLabel={displayOrderAmount ?? (liveApiMode ? 'Unavailable' : null)}
        orderAmountTitle={displayOrderAmountTitle}
        liveMode={liveApiMode}
      />

      <View style={styles.panel} testID="active-pickup-store-details">
        <Text style={styles.panelTitle}>Pickup store</Text>
        <InfoCell label="Store" value={displayPickup} />
        <InfoCell label="Address" value={displayPickupAddress} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            liveApiMode && displayPickupAddress === 'Unavailable'
              ? 'Pickup directions unavailable'
              : 'Directions to pickup store'
          }
          accessibilityState={{
            disabled: liveApiMode && displayPickupAddress === 'Unavailable',
          }}
          disabled={liveApiMode && displayPickupAddress === 'Unavailable'}
          onPress={() =>
            onDirections(
              liveApiMode
                ? (liveOrderDetails?.pickupAddress ?? '')
                : delivery.pickupAddress || delivery.pickup || '',
            )
          }
          style={({ pressed }) => [styles.directionsBtn, pressed && styles.pressed]}
          testID="active-directions-pickup">
          <NavGlyph />
          <Text style={styles.directionsBtnText}>Directions to store</Text>
        </Pressable>
      </View>

      <View style={styles.panel} testID="active-delivery-details">
        <View style={styles.progressHeader}>
          <Text style={styles.panelTitle}>Delivery Details</Text>
          <StatusBadge stage={delivery.stage} />
        </View>

        {customerDetailsUnlocked ? (
          <>
            <Text style={styles.deliverToLabel}>DELIVER TO</Text>
            <View style={styles.customerRow}>
              <View style={styles.customerCopy}>
                <Text style={styles.customerName} numberOfLines={1} testID="active-customer-name">
                  {customerName}
                </Text>
                {displayCustomerPhone ? (
                  <Text style={styles.customerAddress} numberOfLines={1} testID="active-customer-phone">
                    {displayCustomerPhone}
                  </Text>
                ) : liveApiMode ? (
                  <Text style={styles.customerAddress} testID="active-customer-phone">
                    Phone unavailable
                  </Text>
                ) : null}
                <Text
                  style={styles.customerAddress}
                  numberOfLines={3}
                  testID="active-customer-address">
                  {displayDropoff}
                </Text>
                {displayLandmark ? (
                  <Text style={styles.customerAddress} numberOfLines={2} testID="active-landmark">
                    Landmark · {displayLandmark}
                  </Text>
                ) : null}
                {displayInstructions ? (
                  <Text
                    style={styles.customerAddress}
                    numberOfLines={3}
                    testID="active-delivery-instructions">
                    Note · {displayInstructions}
                  </Text>
                ) : null}
              </View>
              <View style={styles.customerIconActions}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    customerDial.ok ? 'Call customer' : 'Customer number unavailable'
                  }
                  accessibilityState={{ disabled: !customerDial.ok }}
                  disabled={!customerDial.ok}
                  onPress={onCallCustomer}
                  style={({ pressed }) => [
                    styles.customerIconBtn,
                    styles.customerIconBtnPrimary,
                    !customerDial.ok && styles.customerIconBtnDisabled,
                    pressed && customerDial.ok && styles.pressed,
                  ]}
                  testID="active-call-customer">
                  <MaterialCommunityIcons
                    name="phone"
                    size={18}
                    color={customerDial.ok ? colors.ink : colors.textSecondary}
                  />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    customerDirectionsEnabled
                      ? 'Directions to delivery address'
                      : liveApiMode
                        ? 'Customer address unavailable'
                        : 'Customer directions unlock after you accept'
                  }
                  accessibilityState={{ disabled: !customerDirectionsEnabled }}
                  disabled={
                    !customerDirectionsEnabled ||
                    (liveApiMode && displayDropoff === 'Unavailable')
                  }
                  onPress={() =>
                    onDirections(displayDropoff, {
                      latitude: displayPickupLatitude,
                      longitude: displayPickupLongitude,
                    })
                  }
                  style={({ pressed }) => [
                    styles.customerIconBtn,
                    !customerDirectionsEnabled && styles.customerIconBtnDisabled,
                    pressed && customerDirectionsEnabled && styles.pressed,
                  ]}
                  testID="active-directions-dropoff">
                  <MaterialCommunityIcons
                    name="navigation-variant"
                    size={18}
                    color={customerDirectionsEnabled ? colors.ink : colors.textSecondary}
                  />
                </Pressable>
              </View>
            </View>
            {delivery.contactHistory && delivery.contactHistory.length > 0 ? (
              <View style={styles.callHistory} testID="active-call-history">
                <Text style={styles.callHistoryTitle}>
                  Call attempts: {delivery.contactAttempts ?? delivery.contactHistory.length}
                </Text>
                {delivery.contactHistory.slice(-3).map((attempt, index) => (
                  <Text
                    key={`${attempt.attemptedAt}-${attempt.reason}-${index}`}
                    style={styles.callHistoryRow}
                    testID={`active-call-history-row-${index}`}>
                    {customerCallReasonLabel(attempt.reason)}
                    {attempt.notes ? ` · ${attempt.notes}` : ''}
                  </Text>
                ))}
              </View>
            ) : null}
          </>
        ) : (
          <View style={styles.customerLocked} testID="active-customer-locked">
            <Text style={styles.customerLockedTitle}>Customer details locked</Text>
            <Text style={styles.customerLockedBody}>
              Address, phone, and directions appear here after you accept the order.
            </Text>
          </View>
        )}
      </View>

      <View style={styles.compactCard} testID="active-order-meta">
        <View style={styles.metaChips}>
          <View style={styles.metaChip} testID="active-meta-items">
            <Text style={styles.metaChipValue}>{displayItemCount}</Text>
            <Text style={styles.metaChipLabel}>items</Text>
          </View>
          <View style={styles.metaChip} testID="active-meta-pay">
            <Text style={styles.metaChipValue}>{displayPayment}</Text>
            <Text style={styles.metaChipLabel}>payment</Text>
          </View>
          {displayPaymentStatus ? (
            <View style={styles.metaChip} testID="active-meta-pay-status">
              <Text style={styles.metaChipValue} numberOfLines={1}>
                {displayPaymentStatus}
              </Text>
              <Text style={styles.metaChipLabel}>status</Text>
            </View>
          ) : null}
          {showCod || displayOrderAmount ? (
            <View style={[styles.metaChip, styles.metaChipCollect]} testID="active-meta-collect">
              <Text style={[styles.metaChipValue, styles.metaChipValueCollect]}>
                {displayOrderAmount}
              </Text>
              <Text style={styles.metaChipLabel}>
                {liveApiMode
                  ? liveOrderDetails?.orderTotal
                    ? 'total'
                    : liveOrderDetails?.collectAmount
                      ? 'collect'
                      : 'amount'
                  : displayPayment === 'COD'
                    ? 'collect'
                    : 'total'}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.quickRow}>
          {storeDial.ok ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Call Store"
              onPress={onCallStore}
              style={({ pressed }) => [styles.quickChip, pressed && styles.pressed]}
              testID="active-call-store-action">
              <MaterialCommunityIcons name="cellphone" size={15} color={colors.ink} />
              <Text style={styles.quickChipText}>Store</Text>
            </Pressable>
          ) : liveApiMode ? (
            <Text style={styles.quickChipText} testID="active-call-store-unavailable">
              Store phone unavailable
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Support"
            onPress={() => router.push('/support')}
            style={({ pressed }) => [styles.quickChip, pressed && styles.pressed]}
            testID="active-support">
            <MaterialCommunityIcons name="headset" size={15} color={colors.ink} />
            <Text style={styles.quickChipText}>Support</Text>
          </Pressable>
          {showReportIssue ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Undelivered"
              disabled={locked}
              onPress={onReportIssue}
              style={({ pressed }) => [
                styles.quickChipDanger,
                locked && styles.btnDisabled,
                pressed && !locked && styles.pressed,
              ]}
              testID="active-undelivered">
              <MaterialCommunityIcons name="close-circle-outline" size={15} color={colors.danger} />
              <Text style={styles.quickChipDangerText}>Undelivered</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {issue ? (
        <View style={styles.panel} testID="active-issue-panel">
          <Text style={styles.panelTitle}>Reported issue</Text>
          <Text style={styles.issueReason}>{issueReasonLabel(issue.reason)}</Text>
          <Text style={styles.issueNext}>{getIssuePolicy(issue.reason).nextSteps}</Text>
          {issue.notes ? (
            <Text style={styles.issueNotes} testID="active-issue-notes">
              Notes: {issue.notes}
            </Text>
          ) : null}
          {delivery.contactAttempts ? (
            <Text style={styles.issueMeta}>
              Contact attempts: {delivery.contactAttempts}
            </Text>
          ) : null}
          {retryCount > 0 ? (
            <Text style={styles.issueMeta}>Retries used: {retryCount}</Text>
          ) : null}
          {delivery.codReconciliationNeeded ? (
            <Text style={styles.issueWarn} testID="active-cod-reconcile">
              COD cash was recorded earlier — flagged for reconciliation. Not treated as settled.
            </Text>
          ) : null}
          {!returnFlow ? (
            <View style={styles.issueActions}>
              {canRetry ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={locked}
                  onPress={onRetry}
                  style={({ pressed }) => [
                    styles.secondaryBtn,
                    locked && styles.btnDisabled,
                    pressed && !locked && styles.pressed,
                  ]}
                  testID="active-retry-delivery">
                  <Text style={styles.secondaryBtnText}>Retry Delivery</Text>
                </Pressable>
              ) : null}
              {canReturn ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={locked}
                  onPress={onStartReturn}
                  style={({ pressed }) => [
                    styles.secondaryBtn,
                    styles.secondaryBtnEmphasis,
                    locked && styles.btnDisabled,
                    pressed && !locked && styles.pressed,
                  ]}
                  testID="active-start-return">
                  <Text style={styles.secondaryBtnText}>Return to Store</Text>
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                disabled={locked}
                onPress={onEscalate}
                style={({ pressed }) => [
                  styles.secondaryBtnGhost,
                  locked && styles.btnDisabled,
                  pressed && !locked && styles.pressed,
                ]}
                testID="active-escalate-support">
                <Text style={styles.secondaryBtnGhostText}>Contact Support</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      ) : null}

      {returnFlow ? (
        <View style={styles.panel} testID="active-return-panel">
          <View style={styles.progressHeader}>
            <Text style={styles.panelTitle}>Return to store</Text>
            <Text style={styles.progressStep} testID="active-return-step">
              Step {getReturnProgressIndex(returnFlow.stage)} of {RETURN_STAGES.length}
            </Text>
          </View>
          <Text style={styles.issueReason}>{RETURN_STAGE_LABELS[returnFlow.stage]}</Text>
          <View style={styles.segments} testID="active-return-progress">
            {RETURN_STAGES.map((stage, index) => {
              const filled = index < getReturnProgressIndex(returnFlow.stage);
              return (
                <View
                  key={stage}
                  style={[styles.segment, filled && styles.segmentFilled]}
                  testID={`active-return-segment-${index}`}
                />
              );
            })}
          </View>
          <View style={styles.infoGrid}>
            <InfoCell label="Order" value={`#${delivery.id}`} />
            <InfoCell label="Store" value={displayPickup} />
            <InfoCell label="Store address" value={displayPickupAddress} />
            <InfoCell label="Return reason" value={issueReasonLabel(returnFlow.reason)} />
            <InfoCell
              label="Package"
              value={
                liveApiMode
                  ? liveOrderDetails?.itemsSummary ?? delivery.itemsSummary ?? 'Unavailable'
                  : delivery.itemsSummary ?? 'Unavailable'
              }
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Directions to store"
            disabled={liveApiMode && displayPickupAddress === 'Unavailable'}
            onPress={() =>
              onDirections(
                liveApiMode
                  ? (liveOrderDetails?.pickupAddress ?? '')
                  : delivery.pickupAddress || delivery.pickup || '',
              )
            }
            style={({ pressed }) => [styles.directionsBtn, pressed && styles.pressed]}
            testID="active-return-directions">
            <NavGlyph />
            <Text style={styles.directionsBtnText}>Directions to store</Text>
          </Pressable>
        </View>
      ) : null}

    </>
  );
}

function StatusBadge({ stage }: { stage: DeliveryStage }) {
  return (
    <View style={styles.badge} testID="active-status-badge">
      <Text style={styles.badgeText}>{DELIVERY_STAGE_LABELS[stage]}</Text>
    </View>
  );
}

function ProgressSegments({ stage }: { stage: DeliveryStage }) {
  const current = Math.min(
    getDeliveryStepIndex(stage),
    DRIVER_PROGRESS_STAGES.length,
  );
  return (
    <View style={styles.segments} testID="active-progress-segments">
      {DRIVER_PROGRESS_STAGES.map((s, index) => {
        const filled = index < current;
        return (
          <View
            key={s}
            style={[styles.segment, filled && styles.segmentFilled]}
            testID={`active-segment-${index}`}
          />
        );
      })}
    </View>
  );
}

function InfoCell({
  label,
  value,
  emphasize = false,
}: {
  label: string;
  value: string;
  emphasize?: boolean;
}) {
  return (
    <View style={styles.infoCell}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={[styles.infoValue, emphasize && styles.infoValueEmphasize]}>{value}</Text>
    </View>
  );
}

function EmptyActiveState({
  checkedIn,
  staleExplicitId,
  runningCount,
}: {
  checkedIn: boolean;
  staleExplicitId: boolean;
  runningCount: number;
}) {
  return (
    <View style={styles.empty} testID="active-delivery-empty">
      <Text style={styles.emptyTitle}>
        {staleExplicitId ? 'Order not running' : 'No active delivery'}
      </Text>
      <Text style={styles.emptyBody}>
        {staleExplicitId
          ? 'This order is no longer in your running list. Choose another running order.'
          : 'Your assigned deliveries will appear here.'}
      </Text>
      {runningCount > 0 ? (
        <ActionButton
          label="View Running Orders"
          variant="primary"
          onPress={() => router.push(RUNNING_ORDERS_HREF)}
          testID="active-empty-running-orders"
          style={styles.emptyBtn}
        />
      ) : checkedIn ? (
        <ActionButton
          label="Back to Store / Waiting for Orders"
          variant="primary"
          onPress={() => router.push('/orders/new')}
          testID="active-empty-new-orders"
          style={styles.emptyBtn}
        />
      ) : null}
      <ActionButton
        label="View Delivery History"
        variant="secondary"
        onPress={() => router.push('/orders/history')}
        testID="active-empty-history"
        style={styles.emptyBtn}
      />
    </View>
  );
}

function SupportGlyph() {
  return (
    <View style={styles.glyph}>
      <MaterialCommunityIcons
        name="headset"
        size={18}
        color={colors.text}
        accessibilityElementsHidden
      />
    </View>
  );
}

function NavGlyph() {
  return (
    <View style={styles.glyph}>
      <MaterialCommunityIcons
        name="navigation-variant"
        size={18}
        color={colors.text}
        accessibilityElementsHidden
      />
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    flex: 1,
  },
  content: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    gap: space.md,
  },
  contentCompact: {
    paddingHorizontal: space.md,
  },
  headerSupport: {
    width: control.touch,
    height: control.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hintBanner: {
    backgroundColor: colors.softBackground,
    borderRadius: radii.xs,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  hintBannerText: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  summary: {
    gap: space.xs,
  },
  arrivalBanner: {
    backgroundColor: colors.onlineWash,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: '#B7E4D0',
    paddingHorizontal: space.md,
    paddingVertical: space.md,
    gap: space.xs,
  },
  arrivalTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.onlineTitle,
  },
  arrivalBody: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.onlineTitle,
  },
  summaryTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  orderRef: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  badge: {
    paddingHorizontal: space.sm,
    paddingVertical: 4,
    borderRadius: radii.xs,
    backgroundColor: colors.softBackground,
  },
  badgeText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.pending,
  },
  badgeReturn: {
    paddingHorizontal: space.sm,
    paddingVertical: 4,
    borderRadius: radii.xs,
    backgroundColor: '#FCECEE',
  },
  badgeReturnText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.danger,
  },
  headline: {
    fontFamily: fonts.bold,
    fontSize: typeScale.display.size,
    lineHeight: typeScale.display.line,
    color: colors.text,
  },
  panel: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingHorizontal: space.lg,
    paddingVertical: space.lg,
    gap: space.md,
  },
  panelTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
  },
  pickupCard: {
    backgroundColor: colors.white,
    borderRadius: radii.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    gap: space.sm,
  },
  pickupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  pickupTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.ink,
  },
  pickupBadge: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.pending,
    backgroundColor: colors.softBackground,
    overflow: 'hidden',
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  pickupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  pickupBoxWrap: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: space.sm,
  },
  pickupBoxLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  pickupBoxNumber: {
    fontFamily: fonts.bold,
    fontSize: typeScale.title.size,
    lineHeight: typeScale.title.line,
    letterSpacing: 2,
    color: colors.ink,
  },
  pickupScanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: control.touch,
    paddingHorizontal: space.md,
    borderRadius: radii.sm,
    backgroundColor: colors.primary,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.primaryDark,
  },
  pickupScanText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.ink,
  },
  pickupHint: {
    fontFamily: fonts.regular,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
  },
  customerLocked: {
    gap: space.xs,
    backgroundColor: colors.softBackground,
    borderRadius: radii.sm,
    padding: space.md,
  },
  customerLockedTitle: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  customerLockedBody: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  progressHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  progressStep: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  segments: {
    flexDirection: 'row',
    gap: 6,
  },
  segment: {
    flex: 1,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.borderSubtle,
  },
  segmentFilled: {
    backgroundColor: colors.primary,
  },
  deliverToLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
    letterSpacing: 0.5,
  },
  customerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
  },
  customerCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  customerName: {
    fontFamily: fonts.bold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.text,
  },
  customerAddress: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
  },
  customerIconActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingTop: 2,
  },
  customerIconBtn: {
    width: control.touch,
    height: control.touch,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.softBackground,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
  },
  customerIconBtnPrimary: {
    backgroundColor: colors.primary,
    borderColor: colors.primaryDark,
  },
  customerIconBtnDisabled: {
    backgroundColor: colors.softBackground,
    borderColor: colors.borderSubtle,
    opacity: 0.55,
  },
  callHistory: {
    marginTop: space.sm,
    gap: 4,
    backgroundColor: colors.softBackground,
    borderRadius: radii.xs,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  callHistoryTitle: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  callHistoryRow: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.text,
  },
  directionsBtn: {
    minHeight: 44,
    borderRadius: radii.xs,
    backgroundColor: colors.softBackground,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
  },
  directionsBtnText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.ink,
  },
  compactCard: {
    backgroundColor: colors.white,
    borderRadius: radii.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
    gap: space.md,
  },
  metaChips: {
    flexDirection: 'row',
    gap: space.sm,
  },
  metaChip: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: space.sm,
    paddingHorizontal: space.xs,
    borderRadius: radii.xs,
    backgroundColor: colors.softBackground,
  },
  metaChipCollect: {
    backgroundColor: colors.onlineWash,
  },
  metaChipValue: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.ink,
  },
  metaChipValueCollect: {
    color: colors.success,
  },
  metaChipLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
    textTransform: 'lowercase',
  },
  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  quickChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 32,
    paddingHorizontal: space.md,
    borderRadius: radii.pill,
    backgroundColor: colors.softBackground,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
  },
  quickChipText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.ink,
  },
  quickChipDanger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 32,
    paddingHorizontal: space.md,
    borderRadius: radii.pill,
    backgroundColor: '#FCECEE',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#F0C9CE',
  },
  quickChipDangerText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.danger,
  },
  infoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.md,
  },
  infoCell: {
    width: '46%',
    flexGrow: 1,
    gap: 2,
  },
  infoLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
  },
  infoValue: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
  },
  infoValueEmphasize: {
    color: colors.pending,
    fontFamily: fonts.bold,
  },
  issueReason: {
    fontFamily: fonts.bold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.text,
  },
  issueNext: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
  },
  issueNotes: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.text,
  },
  issueMeta: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  issueWarn: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.warning,
  },
  issueActions: {
    gap: space.sm,
  },
  secondaryBtn: {
    minHeight: 48,
    borderRadius: radii.xs,
    backgroundColor: colors.softBackground,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.md,
  },
  secondaryBtnEmphasis: {
    backgroundColor: colors.primary,
    borderColor: colors.primaryDark,
  },
  secondaryBtnText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.ink,
  },
  secondaryBtnGhost: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnGhostText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    color: colors.primaryInk,
  },
  stickyBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    backgroundColor: colors.white,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    ...shadow.soft,
  },
  stickyCta: {
    minHeight: 54,
    alignSelf: 'stretch',
  },
  btnDisabled: {
    opacity: 0.5,
  },
  empty: {
    marginTop: space.xxl,
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
  },
  emptyTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.text,
    textAlign: 'center',
  },
  emptyBody: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  emptyBtn: {
    marginTop: space.md,
    alignSelf: 'stretch',
  },
  successBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 18, 32, 0.48)',
    justifyContent: 'flex-end',
    paddingHorizontal: space.lg,
    paddingBottom: space.xl,
  },
  successSheet: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    backgroundColor: colors.cream,
    borderRadius: radii.sheet,
    padding: space.lg,
    gap: space.md,
    ...shadow.fab,
  },
  successTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.title.size,
    lineHeight: typeScale.title.line,
    color: colors.text,
  },
  successBody: {
    fontFamily: fonts.medium,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
  },
  successNote: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.primaryInk,
  },
  successBtn: {
    alignSelf: 'stretch',
  },
  pressed: {
    opacity: 0.85,
  },
  glyph: {
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
