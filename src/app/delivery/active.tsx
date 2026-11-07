import { router } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  BackHandler,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CompleteDeliveryModal } from '@/components/driver/CompleteDeliveryModal';
import { ConfirmPaymentModal } from '@/components/driver/ConfirmPaymentModal';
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
  type CustomerPaymentMode,
  type DemoActiveDelivery,
  type DeliveryIssueReason,
  type DeliveryStage,
} from '@/constants/dashboardDemo';
import { colors, control, fonts, radii, shadow, space, typeScale } from '@/constants/theme';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoOrders } from '@/context/DemoOrdersContext';
import { useDemoSession } from '@/context/DemoSessionContext';
import { useDriverDrawer } from '@/context/DriverDrawerContext';
import { resolveCollectDisplayLabel } from '@/orders/billPricing';
import { customerCallReasonLabel } from '@/orders/customerCall';
import {
  evaluateDeliveryCompletionReadiness,
  primaryCompletionBlockerMessage,
} from '@/orders/deliveryCompletion';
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
  canOpenCompleteDelivery,
  canOpenCustomerDirections,
  canRevealCustomerDeliveryDetails,
  getArrivedPickupCtaLabel,
  isPickupVerifiedPreview,
  listActiveOrderItems,
  resolveCustomerOrderAmountLabel,
  resolveDeliveryPickupBoxNumber,
  resolveDeliveryPickupTableLabel,
  resolvePickupNote,
} from '@/orders/mockDeliveryServices';
import {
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
    confirmCustomerPayment,
    completeDelivery,
    reportIssue,
    retryDelivery,
    startReturn,
    advanceReturn,
    completeReturn,
    escalateIssue,
    recordContactAttempt,
    releaseBusy,
  } = useDemoOrders();
  const { delivery: activeDelivery, staleExplicitId } = useScopedRunningDelivery();
  const driverPhone = session.signedIn ? session.phone : undefined;

  const [confirmPickup, setConfirmPickup] = useState(false);
  const [confirmPayment, setConfirmPayment] = useState(false);
  const [paymentResetKey, setPaymentResetKey] = useState(0);
  const [confirmComplete, setConfirmComplete] = useState(false);
  const [confirmIssue, setConfirmIssue] = useState(false);
  const [confirmCall, setConfirmCall] = useState(false);
  const [callDialBusy, setCallDialBusy] = useState(false);
  const [confirmHandover, setConfirmHandover] = useState(false);
  const [completeResetKey] = useState(0);
  const [actionHint, setActionHint] = useState<string | null>(null);
  const [deliverySuccess, setDeliverySuccess] = useState<{
    orderId: string;
    remainingRunning: number;
  } | null>(null);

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
      if (confirmPayment) {
        setConfirmPayment(false);
        return true;
      }
      if (confirmComplete) {
        setConfirmComplete(false);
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
      if (deliverySuccess) {
        setDeliverySuccess(null);
        return true;
      }
      if (router.canGoBack()) {
        router.back();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [
    isOpen,
    closeDrawer,
    confirmPickup,
    confirmPayment,
    confirmComplete,
    confirmIssue,
    confirmHandover,
    deliverySuccess,
  ]);

  const onPrimaryAction = useCallback(() => {
    if (!activeDelivery || locked) return;

    if (activeDelivery.returnFlow) {
      const stage = activeDelivery.returnFlow.stage;
      if (stage === 'arrived_at_store' || stage === 'handover_pending') {
        setConfirmHandover(true);
        return;
      }
      const result = advanceReturn(activeDelivery.id);
      if (!result.ok) {
        setActionHint('Unable to update return status right now.');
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
      const started = startReturn(activeDelivery.id);
      if (!started.ok) {
        setActionHint('Unable to start return to store right now.');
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
      if (activeDelivery.proofPhotoConfirmed || activeDelivery.previewProofUploaded) {
        const readiness = evaluateDeliveryCompletionReadiness(activeDelivery, {
          busy: locked,
        });
        if (!readiness.ok) {
          setActionHint(
            primaryCompletionBlockerMessage(readiness) ??
              'Finish required steps before marking delivered.',
          );
          return;
        }
        if (!canOpenCompleteDelivery(activeDelivery)) {
          setActionHint('Finish required steps before marking delivered.');
          return;
        }
        setConfirmComplete(true);
        return;
      }
      if (activeDelivery.customerPaymentConfirmed) {
        router.push(deliveryProofHref(activeDelivery.id));
        return;
      }
      if (activeDelivery.pieceReviewConfirmed) {
        setPaymentResetKey((value) => value + 1);
        setConfirmPayment(true);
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

    const result = advanceStage(activeDelivery.id);
    if (!result.ok) {
      setActionHint(
        result.reason === 'wrong_order'
          ? 'This order is no longer running.'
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
  }, [
    activeDelivery,
    locked,
    advanceStage,
    advanceReturn,
    startReturn,
    ensurePieceReviewDraft,
    releaseBusy,
  ]);

  const onConfirmPickup = useCallback(() => {
    setConfirmPickup(false);
    if (
      !activeDelivery ||
      locked ||
      (activeDelivery.stage !== 'arrived_pickup' && activeDelivery.stage !== 'accepted')
    ) {
      return;
    }
    if (!isPickupVerifiedPreview(activeDelivery)) {
      setActionHint('Scan the order pickup QR before confirming pickup.');
      router.push(deliveryPickupScanHref(activeDelivery.id));
      return;
    }
    const result = advanceStage(activeDelivery.id);
    if (!result.ok) {
      if (result.reason === 'pickup_unverified') {
        setActionHint('Scan the order pickup QR before confirming pickup.');
        router.push(deliveryPickupScanHref(activeDelivery.id));
        return;
      }
      setActionHint(
        result.reason === 'wrong_order'
          ? 'This order is no longer running.'
          : 'Unable to confirm pickup right now.',
      );
      return;
    }
    releaseBusy();
    setActionHint(null);
  }, [activeDelivery, locked, advanceStage, releaseBusy]);

  const onConfirmPayment = useCallback(
    (payload: {
      paymentMode: CustomerPaymentMode;
      cashCollectedConfirmed: boolean;
      demoScanPayConfirmed: boolean;
    }): boolean => {
      if (!activeDelivery || locked) return false;
      if (!activeDelivery.pieceReviewConfirmed) {
        setActionHint('Confirm item review before payment.');
        setConfirmPayment(false);
        return false;
      }

      const result = confirmCustomerPayment(activeDelivery.id, payload);
      if (!result.ok) {
        if (result.reason === 'pricing_unresolved') {
          setActionHint(
            'Amount pending calculation — cannot confirm an unverified COD total.',
          );
        } else if (result.reason === 'cod_missing') {
          setActionHint('COD collection amount is missing. Cannot confirm payment.');
        } else if (result.reason === 'cod_not_confirmed') {
          setActionHint('Confirm cash collected before continuing.');
        } else if (result.reason === 'demo_payment_not_confirmed') {
          setActionHint('Simulate Demo Payment success — QR alone is not paid.');
        } else if (result.reason === 'all_items_rejected' || result.reason === 'no_accepted_items') {
          setActionHint(
            'All items were rejected. Use Undelivered / Return — successful delivery is blocked.',
          );
        } else if (result.reason === 'already_confirmed') {
          setConfirmPayment(false);
          setActionHint('Payment already confirmed. Take product photos next.');
          return true;
        } else {
          setActionHint('Unable to confirm payment right now.');
        }
        return false;
      }

      setConfirmPayment(false);
      releaseBusy();
      setActionHint('Payment confirmed. Take product photos next.');
      router.push(deliveryProofHref(activeDelivery.id));
      return true;
    },
    [activeDelivery, locked, confirmCustomerPayment, releaseBusy],
  );

  const onConfirmComplete = useCallback((): boolean => {
      if (!activeDelivery || locked) return false;
      if (activeDelivery.stage !== 'arrived_customer') {
        setActionHint('Reach the customer and finish payment + photos before completing.');
        setConfirmComplete(false);
        return false;
      }
      if (!activeDelivery.customerPaymentConfirmed || !activeDelivery.customerPaymentRecord) {
        setActionHint('Confirm customer payment before completing delivery.');
        setConfirmComplete(false);
        setConfirmPayment(true);
        return false;
      }

      const record = activeDelivery.customerPaymentRecord;
      const result = completeDelivery(undefined, {
        orderId: activeDelivery.id,
        paymentMode: record.mode,
        cashCollectedConfirmed: record.writesCodLedger && record.mode === 'cash',
        demoScanPayConfirmed:
          record.mode === 'demo_scan_pay' && record.demoScanPayStatus === 'simulated_success',
      });
      if (!result.ok) {
        if (result.reason === 'cod_missing') {
          setActionHint('COD collection amount is missing. Cannot complete this delivery.');
        } else if (result.reason === 'cod_not_confirmed') {
          setActionHint('Confirm cash collected before completing a COD delivery.');
        } else if (result.reason === 'demo_payment_not_confirmed') {
          setActionHint('Simulate Demo Payment success before completing — QR alone is not paid.');
        } else if (result.reason === 'payment_mode_required') {
          setActionHint('Select a valid payment mode for this order.');
        } else if (result.reason === 'payment_required') {
          setActionHint('Confirm customer payment before completing delivery.');
        } else if (result.reason === 'piece_review_required') {
          setActionHint('Confirm piece review before completing delivery.');
        } else if (result.reason === 'proof_required') {
          setActionHint('Confirm proof of delivery photos before completing.');
        } else if (result.reason === 'pickup_unverified') {
          setActionHint('Scan the pickup QR before completing delivery.');
        } else if (result.reason === 'already_completed') {
          setActionHint('This delivery was already completed.');
          setConfirmComplete(false);
        } else if (result.reason === 'return_required' || result.reason === 'return_in_progress') {
          setActionHint('Complete the return to store workflow for this order.');
          setConfirmComplete(false);
        } else if (result.reason === 'empty') {
          setActionHint('No active delivery to complete.');
          setConfirmComplete(false);
        } else if (result.reason === 'not_en_route') {
          setActionHint('Delivery is not ready to complete yet.');
          setConfirmComplete(false);
        } else if (result.reason === 'all_items_rejected') {
          setActionHint(
            'All items were rejected. Use Undelivered / Return — successful delivery is blocked.',
          );
          setConfirmComplete(false);
        } else if (result.reason === 'pricing_unresolved') {
          setActionHint(
            'Amount pending calculation — cannot confirm an unverified COD total. Use Undelivered if needed.',
          );
          setConfirmComplete(false);
        } else if (result.reason === 'wrong_order') {
          setActionHint('This order is no longer running.');
          setConfirmComplete(false);
        } else {
          setActionHint('Unable to complete delivery right now.');
        }
        return false;
      }
      setConfirmComplete(false);
      releaseBusy();
      const remaining = Math.max(0, runningCount - 1);
      setDeliverySuccess({
        orderId: result.historyEntry.id,
        remainingRunning: remaining,
      });
      setActionHint(`Delivered · #${result.historyEntry.id}`);
      return true;
    },
    [activeDelivery, locked, completeDelivery, releaseBusy, runningCount],
  );

  const onReportIssue = useCallback(
    (payload: {
      reason: DeliveryIssueReason;
      notes: string;
      codCashRecorded?: boolean;
    }) => {
      if (!activeDelivery || locked) return;
      const result = reportIssue({
        orderId: activeDelivery.id,
        reason: payload.reason,
        notes: payload.notes,
        codCashRecorded: payload.codCashRecorded,
      });
      setConfirmIssue(false);
      if (!result.ok) {
        if (result.reason === 'duplicate') {
          setActionHint('An issue is already recorded for this order.');
        } else if (result.reason === 'notes_required') {
          setActionHint(result.message ?? 'Add notes for this issue type.');
        } else {
          setActionHint('Unable to report issue right now.');
        }
        return;
      }
      setActionHint('Issue recorded. Follow the next steps shown below.');
    },
    [activeDelivery, locked, reportIssue],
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
    if (!activeDelivery || locked) return;
    const result = startReturn(activeDelivery.id);
    if (!result.ok) {
      setActionHint('Unable to start return to store right now.');
      return;
    }
    releaseBusy();
    setActionHint('Return initiated. Follow the return steps to the store.');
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

  const onConfirmHandover = useCallback((): boolean => {
    if (!activeDelivery || locked) return false;
    const result = completeReturn(activeDelivery.id, true);
    if (!result.ok) {
      setActionHint(
        result.reason === 'handover_required'
          ? 'Store handover confirmation is required.'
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

  const onStickySlideConfirm = useCallback((): boolean => {
    if (!activeDelivery || locked) return false;
    if (activeDelivery.stage !== 'picked_up' && activeDelivery.stage !== 'en_route') {
      return false;
    }
    const result = advanceStage(activeDelivery.id);
    if (!result.ok) {
      setActionHint(
        result.reason === 'wrong_order'
          ? 'This order is no longer running.'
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

  const openDirections = useCallback(async (destination: string) => {
    const trimmed = destination.trim();
    if (!trimmed) {
      setActionHint('No destination address available.');
      return;
    }
    const url = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(trimmed)}`;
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
  }, []);

  const openCustomerCallReason = useCallback(() => {
    if (!activeDelivery) return;
    if (!canRevealCustomerDeliveryDetails(activeDelivery)) {
      setActionHint('Customer contact unlocks after you confirm pickup.');
      return;
    }
    const target = resolveCustomerDialTarget(activeDelivery.customerPhone, driverPhone);
    if (!target.ok) {
      setActionHint(
        target.reason === 'driver_number'
          ? 'Customer number is unavailable for this order.'
          : 'Customer number is unavailable.',
      );
      return;
    }
    setConfirmCall(true);
  }, [activeDelivery, driverPhone]);

  const onConfirmCustomerCall = useCallback(
    async (payload: { reason: CustomerCallReason; notes: string }) => {
      if (!activeDelivery || callDialBusy) return;
      const orderId = activeDelivery.id;
      if (!canRevealCustomerDeliveryDetails(activeDelivery)) {
        setConfirmCall(false);
        setActionHint('Customer contact unlocks after you confirm pickup.');
        return;
      }
      const target = resolveCustomerDialTarget(activeDelivery.customerPhone, driverPhone);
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
    [activeDelivery, callDialBusy, driverPhone, recordContactAttempt],
  );

  const openStoreDialer = useCallback(async () => {
    if (!activeDelivery) return;
    const target = resolveStoreDialTarget(activeDelivery.storePhone);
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
  }, [activeDelivery]);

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

          {activeDelivery ? (
            <ActiveDeliveryBody
              delivery={activeDelivery}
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
        storeName={activeDelivery?.pickup ?? 'the store'}
        pickupVerified={
          activeDelivery ? isPickupVerifiedPreview(activeDelivery) : false
        }
        busy={locked}
        onCancel={() => setConfirmPickup(false)}
        onConfirm={onConfirmPickup}
      />

      <ConfirmPaymentModal
        visible={confirmPayment && activeDelivery != null}
        orderId={activeDelivery?.id ?? ''}
        payment={activeDelivery?.payment ?? 'Prepaid'}
        collectAmount={
          activeDelivery
            ? resolveCollectDisplayLabel(
                activeDelivery.billSnapshot,
                activeDelivery.collectAmount,
              ).label ?? undefined
            : undefined
        }
        amountPending={
          activeDelivery
            ? resolveCollectDisplayLabel(
                activeDelivery.billSnapshot,
                activeDelivery.collectAmount,
              ).pending && Boolean(activeDelivery.billSnapshot?.hasRejections)
            : false
        }
        originalCollectAmount={
          activeDelivery?.billSnapshot?.originalCollectAmount ??
          activeDelivery?.collectAmount
        }
        prepaidReconciliationNeeded={Boolean(
          activeDelivery?.billSnapshot?.prepaidReconciliationNeeded,
        )}
        resetKey={paymentResetKey}
        busy={locked}
        onCancel={() => setConfirmPayment(false)}
        onConfirm={onConfirmPayment}
      />

      <CompleteDeliveryModal
        visible={confirmComplete && activeDelivery != null}
        orderId={activeDelivery?.id ?? ''}
        payment={activeDelivery?.payment ?? 'Prepaid'}
        confirmedPaymentMode={activeDelivery?.customerPaymentRecord?.mode}
        collectAmount={
          activeDelivery
            ? resolveCollectDisplayLabel(
                activeDelivery.billSnapshot,
                activeDelivery.collectAmount,
              ).label ?? undefined
            : undefined
        }
        prepaidReconciliationNeeded={Boolean(
          activeDelivery?.billSnapshot?.prepaidReconciliationNeeded,
        )}
        resetKey={completeResetKey}
        busy={locked}
        onCancel={() => setConfirmComplete(false)}
        onConfirm={onConfirmComplete}
      />

      <ReportDeliveryIssueModal
        visible={confirmIssue}
        orderId={activeDelivery?.id ?? ''}
        dropoff={activeDelivery?.dropoff ?? ''}
        customerName={activeDelivery?.customerName}
        payment={activeDelivery?.payment}
        collectAmount={activeDelivery?.collectAmount}
        title="Undelivered"
        selectBody="Select why delivery could not be completed. Reporting does not remove the order — retry or return next."
        onCancel={() => setConfirmIssue(false)}
        onConfirm={onReportIssue}
      />

      <CustomerCallReasonModal
        key={confirmCall ? `call-${activeDelivery?.id ?? 'none'}` : 'call-closed'}
        visible={confirmCall && activeDelivery != null}
        orderId={activeDelivery?.id ?? ''}
        customerName={activeDelivery?.customerName}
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
        storeName={activeDelivery?.pickup ?? 'the store'}
        issueReason={
          activeDelivery?.issue ? issueReasonLabel(activeDelivery.issue.reason) : 'Issue'
        }
        busy={locked}
        onCancel={() => setConfirmHandover(false)}
        onConfirm={onConfirmHandover}
      />

      <Modal
        visible={deliverySuccess != null}
        transparent
        animationType="fade"
        onRequestClose={() => setDeliverySuccess(null)}
        statusBarTranslucent>
        {deliverySuccess ? (
          <View style={styles.successBackdrop} testID="delivery-success-sheet">
            <View style={styles.successSheet} accessibilityRole="alert">
              <Text style={styles.successTitle}>Delivered</Text>
              <Text style={styles.successBody}>
                #{deliverySuccess.orderId} marked delivered. History and earnings updated for this
                order only. You remain on duty.
              </Text>
              {deliverySuccess.remainingRunning > 0 ? (
                <Text style={styles.successNote} testID="delivery-success-remaining">
                  {deliverySuccess.remainingRunning} other running order
                  {deliverySuccess.remainingRunning === 1 ? '' : 's'} still active — select from
                  Running Orders to continue.
                </Text>
              ) : null}
              <ActionButton
                label="Back to Store / Waiting for Orders"
                variant="primary"
                onPress={() => {
                  setDeliverySuccess(null);
                  router.replace('/orders/new');
                }}
                testID="delivery-success-waiting"
                style={styles.successBtn}
              />
              <ActionButton
                label="View Running Orders"
                variant="secondary"
                onPress={() => {
                  setDeliverySuccess(null);
                  router.replace(RUNNING_ORDERS_HREF);
                }}
                testID="delivery-success-running"
                style={styles.successBtn}
              />
              <ActionButton
                label="View Delivery History"
                variant="secondary"
                onPress={() => {
                  setDeliverySuccess(null);
                  router.replace('/orders/history');
                }}
                testID="delivery-success-history"
                style={styles.successBtn}
              />
            </View>
          </View>
        ) : null}
      </Modal>
    </DriverScreenLayout>
  );
}

function ActiveDeliveryBody({
  delivery,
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
  driverPhone?: string;
  locked: boolean;
  onDirections: (destination: string) => void;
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
  const showCod =
    delivery.payment === 'COD' && Boolean(delivery.collectAmount);
  const storeDial = resolveStoreDialTarget(delivery.storePhone);
  const customerDial = resolveCustomerDialTarget(delivery.customerPhone, driverPhone);
  const customerName = delivery.customerName?.trim() || 'Customer';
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
  const tableLabel = resolveDeliveryPickupTableLabel(delivery);
  const customerDetailsUnlocked = canRevealCustomerDeliveryDetails(delivery);
  const customerDirectionsEnabled = canOpenCustomerDirections(delivery);
  const packedItems = listActiveOrderItems(delivery);
  const orderAmountLabel = resolveCustomerOrderAmountLabel(delivery);
  const pickupNote = resolvePickupNote(delivery.id);
  const showPickupGate =
    !returnFlow &&
    !issue &&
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
                  delivery.payment === 'COD'
                ? ' Item adjustments need pricing — amount pending calculation. COD completion is blocked until resolved.'
                : delivery.proofPhotoConfirmed
                  ? ' Next step is Slide to Delivered.'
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
        <View style={styles.hairline} />

        <LocationBlock
          kind="pickup"
          title={delivery.pickup}
          subtitle="Pickup location"
          address={delivery.pickupAddress}
          onDirections={() => onDirections(delivery.pickupAddress || delivery.pickup)}
          onCall={storeDial.ok ? onCallStore : undefined}
          callTestID="active-call-store"
          directionsTestID="active-directions-pickup"
        />
      </View>

      {showPickupGate ? (
        <View style={styles.panel} testID="active-pickup-gate">
          <View style={styles.progressHeader}>
            <Text style={styles.panelTitle}>Store pickup</Text>
            <Text
              style={[styles.progressStep, pickupVerified && styles.bagGateStatusDone]}
              testID="active-pickup-status">
              {pickupVerified ? 'Verified' : 'Required'}
            </Text>
          </View>
          <Text style={styles.bagGateHint} testID="active-pickup-table">
            {tableLabel} · Order #{delivery.id}
          </Text>
          <Text style={styles.boxNumberHero} testID="active-pickup-box-number">
            {boxNumber || '————'}
          </Text>
          <Text style={styles.bagGateHint} testID="active-pickup-instructions">
            {pickupVerified
              ? 'Pickup verified. Confirm pickup when you have the packed order.'
              : 'Locate this box, then scan the pickup QR or enter the 4-digit pickup code.'}
          </Text>
          {pickupNote ? (
            <Text style={styles.bagGateHint} testID="active-pickup-note">
              {pickupNote}
            </Text>
          ) : null}
          {!pickupVerified ? (
            <ActionButton
              label="Scan QR / Enter Code"
              variant="secondary"
              disabled={locked}
              onPress={onScanPickup}
              testID="active-scan-pickup"
              style={styles.bagGateCta}
            />
          ) : null}
        </View>
      ) : null}

      <OrderProductList
        items={packedItems}
        paymentLabel={delivery.payment}
        orderAmountLabel={orderAmountLabel}
      />

      <View style={styles.panel} testID="active-delivery-details">
        <View style={styles.progressHeader}>
          <Text style={styles.panelTitle}>Delivery Details</Text>
          <StatusBadge stage={delivery.stage} />
        </View>

        {customerDetailsUnlocked ? (
          <>
            <View style={styles.deliverToHeader}>
              <Text style={styles.deliverToLabel}>DELIVER TO</Text>
              <PinGlyph />
            </View>
            <Text style={styles.customerName} numberOfLines={1} testID="active-customer-name">
              {customerName}
            </Text>
            <Text style={styles.customerAddress} numberOfLines={3} testID="active-customer-address">
              {delivery.dropoff}
            </Text>

            <View style={styles.customerActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  customerDial.ok ? 'Call customer' : 'Customer number unavailable'
                }
                accessibilityState={{ disabled: !customerDial.ok }}
                disabled={!customerDial.ok}
                onPress={onCallCustomer}
                style={({ pressed }) => [
                  styles.callCustomerBtn,
                  !customerDial.ok && styles.callCustomerBtnDisabled,
                  pressed && customerDial.ok && styles.pressed,
                ]}
                testID="active-call-customer">
                <PhoneGlyph />
                <Text
                  style={[
                    styles.callCustomerBtnText,
                    !customerDial.ok && styles.callCustomerBtnTextDisabled,
                  ]}>
                  {customerDial.ok ? 'Call Customer' : 'Number unavailable'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  customerDirectionsEnabled
                    ? 'Directions to delivery address'
                    : 'Customer directions unlock after confirm pickup'
                }
                accessibilityState={{ disabled: !customerDirectionsEnabled }}
                disabled={!customerDirectionsEnabled}
                onPress={() => onDirections(delivery.dropoff)}
                style={({ pressed }) => [
                  styles.directionsBtn,
                  !customerDirectionsEnabled && styles.callCustomerBtnDisabled,
                  pressed && customerDirectionsEnabled && styles.pressed,
                ]}
                testID="active-directions-dropoff">
                <NavGlyph />
                <Text
                  style={[
                    styles.directionsBtnText,
                    !customerDirectionsEnabled && styles.callCustomerBtnTextDisabled,
                  ]}>
                  Directions
                </Text>
              </Pressable>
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
              Address, phone, and directions unlock after you confirm pickup at the store.
            </Text>
          </View>
        )}
      </View>

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>Order information</Text>
        <View style={styles.infoGrid}>
          <InfoCell label="Items" value={`${delivery.itemCount} items`} />
          <InfoCell label="Payment" value={delivery.payment} />
          {showCod ? (
            <InfoCell label="Collect (COD)" value={delivery.collectAmount!} emphasize />
          ) : null}
          {delivery.payout ? (
            <InfoCell label="Driver earnings" value={delivery.payout} />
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
            <InfoCell label="Store" value={delivery.pickup} />
            <InfoCell label="Store address" value={delivery.pickupAddress} />
            <InfoCell label="Return reason" value={issueReasonLabel(returnFlow.reason)} />
            <InfoCell label="Package" value={delivery.itemsSummary} />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Directions to store"
            onPress={() => onDirections(delivery.pickupAddress || delivery.pickup)}
            style={({ pressed }) => [styles.directionsBtn, pressed && styles.pressed]}
            testID="active-return-directions">
            <NavGlyph />
            <Text style={styles.directionsBtnText}>Directions to store</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.panel}>
        <Text style={styles.panelTitle}>Quick actions</Text>
        <View style={styles.actionsRow}>
          {storeDial.ok ? (
            <ActionTile
              label="Call Store"
              testID="active-call-store-action"
              onPress={onCallStore}
              icon={<PhoneGlyph />}
            />
          ) : null}
          <ActionTile
            label="Support"
            testID="active-support"
            onPress={() => router.push('/support')}
            icon={<SupportGlyph />}
          />
        </View>
        {showReportIssue ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Undelivered"
            disabled={locked}
            onPress={onReportIssue}
            style={({ pressed }) => [
              styles.reportIssueBtn,
              locked && styles.btnDisabled,
              pressed && !locked && styles.pressed,
            ]}
            testID="active-undelivered">
            <Text style={styles.reportIssueBtnText}>Undelivered</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.footerMeta}>
        <Text style={styles.footerMetaText}>Payment: {delivery.payment}</Text>
        <Text style={styles.footerMetaText}>{delivery.itemCount} items</Text>
      </View>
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

function LocationBlock({
  kind,
  title,
  subtitle,
  address,
  onDirections,
  onCall,
  callTestID,
  directionsTestID,
}: {
  kind: 'pickup' | 'dropoff';
  title: string;
  subtitle?: string;
  address: string;
  onDirections: () => void;
  onCall?: () => void;
  callTestID: string;
  directionsTestID: string;
}) {
  return (
    <View style={styles.locationBlock} testID={`active-location-${kind}`}>
      <View style={styles.locationIcon}>
        {kind === 'pickup' ? <StoreGlyph /> : <PinGlyph />}
      </View>
      <View style={styles.locationCopy}>
        <Text
          style={styles.locationTitle}
          numberOfLines={1}
          testID={kind === 'pickup' ? 'active-store-name' : 'active-dropoff-title'}>
          {title}
        </Text>
        {subtitle ? <Text style={styles.locationSub}>{subtitle}</Text> : null}
        <Text style={styles.locationAddress} numberOfLines={2}>
          {address}
        </Text>
        {onCall ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={kind === 'pickup' ? 'Call store' : 'Call customer'}
            onPress={onCall}
            style={({ pressed }) => [styles.inlineCall, pressed && styles.pressed]}
            testID={callTestID}>
            <Text style={styles.inlineCallText}>
              {kind === 'pickup' ? 'Call store' : 'Call customer'}
            </Text>
          </Pressable>
        ) : null}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Directions to ${title}`}
        onPress={onDirections}
        style={({ pressed }) => [styles.dirIconBtn, pressed && styles.pressed]}
        testID={directionsTestID}>
        <NavGlyph />
      </Pressable>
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

function ActionTile({
  label,
  onPress,
  testID,
  icon,
}: {
  label: string;
  onPress: () => void;
  testID: string;
  icon: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.actionTile, pressed && styles.pressed]}
      testID={testID}>
      <View style={styles.actionIcon}>{icon}</View>
      <Text style={styles.actionLabel} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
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

function PhoneGlyph() {
  return (
    <View style={styles.glyph}>
      <MaterialCommunityIcons
        name="cellphone"
        size={18}
        color={colors.text}
        accessibilityElementsHidden
      />
    </View>
  );
}

function StoreGlyph() {
  return (
    <View style={styles.locGlyph}>
      <MaterialCommunityIcons
        name="storefront-outline"
        size={18}
        color={colors.text}
        accessibilityElementsHidden
      />
    </View>
  );
}

function PinGlyph() {
  return (
    <View style={styles.locGlyph}>
      <MaterialCommunityIcons
        name="map-marker-outline"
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
    backgroundColor: colors.softYellow,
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
    color: colors.primaryInk,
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
    backgroundColor: colors.softYellow,
  },
  badgeText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.primaryInk,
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
    fontSize: 28,
    lineHeight: 34,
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
  bagGateHint: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  boxNumberHero: {
    fontFamily: fonts.extrabold,
    fontSize: 36,
    lineHeight: 44,
    letterSpacing: 6,
    color: colors.text,
    textAlign: 'center',
    marginVertical: space.xs,
  },
  bagGateStatusDone: {
    color: colors.success,
  },
  bagGateCta: {
    marginTop: space.sm,
    alignSelf: 'stretch',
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
  hairline: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.borderSubtle,
  },
  locationBlock: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
  },
  locationIcon: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: colors.softBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationCopy: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  locationTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
  },
  locationSub: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
  },
  locationAddress: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  inlineCall: {
    alignSelf: 'flex-start',
    marginTop: 4,
    minHeight: 44,
    justifyContent: 'center',
  },
  inlineCallText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.primaryInk,
  },
  dirIconBtn: {
    width: control.touch,
    height: control.touch,
    marginTop: -4,
    marginRight: -8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deliverToHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  deliverToLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
    letterSpacing: 0.5,
  },
  customerName: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.text,
  },
  customerAddress: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
    marginTop: -space.xs,
  },
  customerActions: {
    flexDirection: 'row',
    gap: space.sm,
    marginTop: space.xs,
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
  callCustomerBtn: {
    flex: 1.15,
    minHeight: 48,
    borderRadius: radii.xs,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
  },
  callCustomerBtnDisabled: {
    backgroundColor: colors.softBackground,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  callCustomerBtnText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.ink,
  },
  callCustomerBtnTextDisabled: {
    color: colors.textSecondary,
    fontFamily: fonts.semibold,
  },
  directionsBtn: {
    flex: 1,
    minHeight: 48,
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
    color: colors.primaryInk,
    fontFamily: fonts.extrabold,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  actionTile: {
    minWidth: 72,
    flexGrow: 1,
    flexBasis: '22%',
    minHeight: 72,
    borderRadius: radii.xs,
    backgroundColor: colors.softBackground,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: space.xs,
  },
  actionIcon: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLabel: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.text,
    textAlign: 'center',
  },
  issueReason: {
    fontFamily: fonts.extrabold,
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
    backgroundColor: colors.softYellow,
    borderColor: colors.border,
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
  reportIssueBtn: {
    minHeight: 48,
    borderRadius: radii.xs,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reportIssueBtnText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  footerMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: space.xs,
    paddingBottom: space.sm,
  },
  footerMetaText: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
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
    fontFamily: fonts.extrabold,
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
  locGlyph: {
    width: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
