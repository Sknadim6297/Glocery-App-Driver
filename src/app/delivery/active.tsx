import { router } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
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

import { CompleteDeliveryModal } from '@/components/driver/CompleteDeliveryModal';
import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { PickupConfirmModal } from '@/components/driver/PickupConfirmModal';
import { ReportDeliveryIssueModal } from '@/components/driver/ReportDeliveryIssueModal';
import { StoreHandoverModal } from '@/components/driver/StoreHandoverModal';
import {
  DRIVER_PROGRESS_STAGES,
  DELIVERY_STAGE_LABELS,
  getDeliveryStepIndex,
  getStageCtaLabel,
  getStageHeadline,
  resolveCustomerDialTarget,
  resolveStoreDialTarget,
  type DemoActiveDelivery,
  type DeliveryIssueReason,
  type DeliveryStage,
} from '@/constants/dashboardDemo';
import { colors, control, fonts, radii, space, typeScale } from '@/constants/theme';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoOrders } from '@/context/DemoOrdersContext';
import { useDemoSession } from '@/context/DemoSessionContext';
import { useDriverDrawer } from '@/context/DriverDrawerContext';
import {
  canStartReturn,
  getIssuePolicy,
  getReturnCtaLabel,
  getReturnProgressIndex,
  isRetryEligible,
  issueReasonLabel,
  RETURN_STAGE_LABELS,
  RETURN_STAGES,
} from '@/orders/failedDelivery';

/**
 * Active Delivery — local last-mile workflow (frontend only).
 * Stage transitions and history use DemoOrdersContext. No live GPS or backend.
 */
export default function ActiveDeliveryScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const compact = width < 360;
  const { isOpen, closeDrawer } = useDriverDrawer();
  const { isCheckedIn } = useDemoDuty();
  const { session } = useDemoSession();
  const {
    activeDelivery,
    transitionLock,
    busyOrderId,
    advanceStage,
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
  const driverPhone = session.signedIn ? session.phone : undefined;

  const [confirmPickup, setConfirmPickup] = useState(false);
  const [confirmComplete, setConfirmComplete] = useState(false);
  const [confirmIssue, setConfirmIssue] = useState(false);
  const [confirmHandover, setConfirmHandover] = useState(false);
  const [completeResetKey, setCompleteResetKey] = useState(0);
  const [actionHint, setActionHint] = useState<string | null>(null);

  const locked = transitionLock || busyOrderId != null;
  const returnFlow = activeDelivery?.returnFlow ?? null;
  const issueRequiresImmediateReturn =
    Boolean(activeDelivery?.issue) &&
    !returnFlow &&
    getIssuePolicy(activeDelivery!.issue!.reason).returnRequired;
  const primaryCtaLabel = returnFlow
    ? getReturnCtaLabel(returnFlow.stage)
    : issueRequiresImmediateReturn
      ? 'Return to Store'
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
      if (router.canGoBack()) {
        router.back();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [isOpen, closeDrawer, confirmPickup, confirmComplete, confirmIssue, confirmHandover]);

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

    if (activeDelivery.stage === 'arrived_pickup') {
      setConfirmPickup(true);
      return;
    }

    if (activeDelivery.stage === 'en_route') {
      setCompleteResetKey((key) => key + 1);
      setConfirmComplete(true);
      return;
    }

    if (activeDelivery.stage === 'delivered') {
      setActionHint('Delivery already completed.');
      return;
    }

    const result = advanceStage();
    if (!result.ok) {
      setActionHint('Unable to update delivery status right now.');
      return;
    }
    releaseBusy();
    setActionHint(null);
  }, [activeDelivery, locked, advanceStage, advanceReturn, startReturn, releaseBusy]);

  const onConfirmPickup = useCallback(() => {
    setConfirmPickup(false);
    if (!activeDelivery || locked || activeDelivery.stage !== 'arrived_pickup') return;
    const result = advanceStage();
    if (!result.ok) {
      setActionHint('Unable to confirm pickup right now.');
      return;
    }
    releaseBusy();
    setActionHint(null);
  }, [activeDelivery, locked, advanceStage, releaseBusy]);

  const onConfirmComplete = useCallback(
    (payload: {
      cashCollectedConfirmed: boolean;
      deliveryOtpVerified: boolean;
      deliveryOtpOrderId: string;
    }) => {
      if (!activeDelivery || locked) return;
      if (activeDelivery.id !== payload.deliveryOtpOrderId) {
        setActionHint('Active order changed. Close and verify again.');
        setConfirmComplete(false);
        return;
      }
      if (activeDelivery.stage !== 'en_route') {
        setActionHint('Delivery is not ready to complete.');
        setConfirmComplete(false);
        return;
      }

      const result = completeDelivery(undefined, {
        cashCollectedConfirmed: payload.cashCollectedConfirmed,
        deliveryOtpVerified: payload.deliveryOtpVerified,
        deliveryOtpOrderId: payload.deliveryOtpOrderId,
      });
      if (!result.ok) {
        if (result.reason === 'cod_missing') {
          setActionHint('COD collection amount is missing. Cannot complete this delivery.');
        } else if (result.reason === 'cod_not_confirmed') {
          setActionHint('Confirm cash collected before completing a COD delivery.');
        } else if (result.reason === 'otp_required' || result.reason === 'otp_order_mismatch') {
          setActionHint('Delivery code verification is required for this order.');
        } else if (result.reason === 'return_required' || result.reason === 'return_in_progress') {
          setActionHint('Complete the return to store workflow for this order.');
          setConfirmComplete(false);
        } else if (result.reason === 'empty') {
          setActionHint('No active delivery to complete.');
          setConfirmComplete(false);
        } else {
          setActionHint('Unable to complete delivery right now.');
        }
        return;
      }
      setConfirmComplete(false);
      releaseBusy();
      setActionHint(`Delivery complete · #${result.historyEntry.id} added to history`);
    },
    [activeDelivery, locked, completeDelivery, releaseBusy],
  );

  const onReportIssue = useCallback(
    (payload: { reason: DeliveryIssueReason; notes: string }) => {
      if (!activeDelivery || locked) return;
      const result = reportIssue({
        orderId: activeDelivery.id,
        reason: payload.reason,
        notes: payload.notes,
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
    setActionHint('Retry started. Verify delivery with OTP when completing.');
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

  const onConfirmHandover = useCallback(() => {
    if (!activeDelivery || locked) return;
    const result = completeReturn(activeDelivery.id, true);
    setConfirmHandover(false);
    if (!result.ok) {
      setActionHint(
        result.reason === 'handover_required'
          ? 'Store handover confirmation is required.'
          : 'Unable to complete return right now.',
      );
      return;
    }
    releaseBusy();
    setActionHint(`Returned to store · #${result.historyEntry.id} added to history`);
  }, [activeDelivery, locked, completeReturn, releaseBusy]);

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

  const openCustomerDialer = useCallback(async () => {
    if (!activeDelivery) return;
    const target = resolveCustomerDialTarget(activeDelivery.customerPhone, driverPhone);
    if (!target.ok) {
      setActionHint(
        target.reason === 'driver_number'
          ? 'Customer number is unavailable for this order.'
          : 'Customer number is unavailable.',
      );
      return;
    }
    try {
      const canOpen = await Linking.canOpenURL(target.telUrl);
      if (!canOpen) {
        setActionHint('Could not open the phone dialer.');
        return;
      }
      await Linking.openURL(target.telUrl);
      recordContactAttempt(activeDelivery.id);
      setActionHint(null);
    } catch {
      setActionHint('Could not open the phone dialer.');
    }
  }, [activeDelivery, driverPhone, recordContactAttempt]);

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
              paddingBottom: (activeDelivery && primaryCtaLabel ? 88 : space.xl) + footerPad,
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
              onCallCustomer={openCustomerDialer}
              onReportIssue={() => setConfirmIssue(true)}
              onRetry={onRetryDelivery}
              onStartReturn={onStartReturn}
              onEscalate={onEscalate}
            />
          ) : (
            <EmptyActiveState checkedIn={isCheckedIn} />
          )}
        </ScrollView>

        {activeDelivery && primaryCtaLabel ? (
          <View
            style={[styles.stickyBar, { paddingBottom: footerPad }]}
            testID="active-sticky-actions">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={primaryCtaLabel}
              disabled={locked}
              onPress={onPrimaryAction}
              style={({ pressed }) => [
                styles.primaryBtn,
                locked && styles.btnDisabled,
                pressed && !locked && styles.pressed,
              ]}
              testID="active-stage-cta">
              <Text style={styles.primaryBtnText}>{primaryCtaLabel}</Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      <PickupConfirmModal
        visible={confirmPickup}
        storeName={activeDelivery?.pickup ?? 'the store'}
        onCancel={() => setConfirmPickup(false)}
        onConfirm={onConfirmPickup}
      />

      <CompleteDeliveryModal
        visible={confirmComplete}
        orderId={activeDelivery?.id ?? ''}
        dropoff={activeDelivery?.dropoff ?? ''}
        payment={activeDelivery?.payment ?? 'Prepaid'}
        collectAmount={activeDelivery?.collectAmount}
        customerName={activeDelivery?.customerName}
        resetKey={completeResetKey}
        onCancel={() => setConfirmComplete(false)}
        onConfirm={onConfirmComplete}
      />

      <ReportDeliveryIssueModal
        visible={confirmIssue}
        orderId={activeDelivery?.id ?? ''}
        dropoff={activeDelivery?.dropoff ?? ''}
        customerName={activeDelivery?.customerName}
        onCancel={() => setConfirmIssue(false)}
        onConfirm={onReportIssue}
      />

      <StoreHandoverModal
        visible={confirmHandover}
        orderId={activeDelivery?.id ?? ''}
        storeName={activeDelivery?.pickup ?? 'the store'}
        issueReason={
          activeDelivery?.issue ? issueReasonLabel(activeDelivery.issue.reason) : 'Issue'
        }
        onCancel={() => setConfirmHandover(false)}
        onConfirm={onConfirmHandover}
      />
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
    (delivery.stage === 'en_route' || delivery.stage === 'picked_up');
  const headline = returnFlow
    ? RETURN_STAGE_LABELS[returnFlow.stage]
    : issue
      ? 'Delivery issue reported'
      : getStageHeadline(delivery.stage);

  return (
    <>
      <View style={styles.summary} testID={`active-order-${delivery.id}`}>
        <View style={styles.summaryTop}>
          <Text style={styles.orderRef}>ORDER #{delivery.id}</Text>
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

      <View style={styles.panel} testID="active-delivery-details">
        <View style={styles.progressHeader}>
          <Text style={styles.panelTitle}>Delivery Details</Text>
          <StatusBadge stage={delivery.stage} />
        </View>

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
            accessibilityLabel="Directions to delivery address"
            onPress={() => onDirections(delivery.dropoff)}
            style={({ pressed }) => [styles.directionsBtn, pressed && styles.pressed]}
            testID="active-directions-dropoff">
            <NavGlyph />
            <Text style={styles.directionsBtnText}>Directions</Text>
          </Pressable>
        </View>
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
            accessibilityLabel="Report Issue"
            disabled={locked}
            onPress={onReportIssue}
            style={({ pressed }) => [
              styles.reportIssueBtn,
              locked && styles.btnDisabled,
              pressed && !locked && styles.pressed,
            ]}
            testID="active-report-issue">
            <Text style={styles.reportIssueBtnText}>Report Issue</Text>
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
        <Text style={styles.locationTitle} numberOfLines={1}>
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

function EmptyActiveState({ checkedIn }: { checkedIn: boolean }) {
  return (
    <View style={styles.empty} testID="active-delivery-empty">
      <Text style={styles.emptyTitle}>No active delivery</Text>
      <Text style={styles.emptyBody}>Your assigned deliveries will appear here.</Text>
      {checkedIn ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="View New Orders"
          onPress={() => router.push('/orders/new')}
          style={({ pressed }) => [styles.primaryBtn, styles.emptyBtn, pressed && styles.pressed]}
          testID="active-empty-new-orders">
          <Text style={styles.primaryBtnText}>View New Orders</Text>
        </Pressable>
      ) : null}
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
  summaryTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  orderRef: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
    letterSpacing: 0.4,
  },
  badge: {
    paddingHorizontal: space.sm,
    paddingVertical: 4,
    borderRadius: radii.pill,
    backgroundColor: '#F3E0C2',
  },
  badgeText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: '#8A5A12',
  },
  badgeReturn: {
    paddingHorizontal: space.sm,
    paddingVertical: 4,
    borderRadius: radii.pill,
    backgroundColor: '#FCECEE',
  },
  badgeReturnText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.danger,
  },
  headline: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.title.size,
    lineHeight: typeScale.title.line,
    color: colors.text,
  },
  panel: {
    backgroundColor: colors.white,
    borderRadius: radii.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    gap: space.md,
  },
  panelTitle: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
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
    height: 4,
    borderRadius: 2,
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
    paddingTop: space.sm,
    backgroundColor: colors.canvas,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  primaryBtn: {
    minHeight: 48,
    borderRadius: radii.xs,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.ink,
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
    fontFamily: fonts.extrabold,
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
