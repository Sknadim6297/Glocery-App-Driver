import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Redirect, router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  BackHandler,
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CustomerCallReasonModal } from '@/components/driver/CustomerCallReasonModal';
import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { ProductThumb } from '@/components/orders/ProductThumb';
import { PaymentBillBreakdownCard } from '@/components/orders/PaymentBillBreakdownCard';
import { ActionButton } from '@/components/ui/ActionButton';
import { SlideToConfirm } from '@/components/ui/SlideToConfirm';
import {
  DELIVERY_STAGE_LABELS,
  resolveCustomerDialTarget,
  type CustomerCallReason,
  type DemoActiveDelivery,
} from '@/constants/dashboardDemo';
import { colors, control, fonts, radii, shadow, space, typeScale } from '@/constants/theme';
import { useDemoOrders } from '@/context/DemoOrdersContext';
import { useDemoSession } from '@/context/DemoSessionContext';
import { useDriverDrawer } from '@/context/DriverDrawerContext';
import { formatPaise } from '@/finance/money';
import { buildPaymentBillBreakdown } from '@/orders/billPricing';
import { customerCallReasonLabel } from '@/orders/customerCall';
import {
  evaluateDeliveryCompletionReadiness,
  primaryCompletionBlockerMessage,
} from '@/orders/deliveryCompletion';
import { itemRejectionReasonLabel } from '@/orders/itemRejection';
import {
  canOpenFinalDeliveryReview,
  canRevealCustomerDeliveryDetails,
  isPickupVerifiedPreview,
  listProofPhotos,
} from '@/orders/mockDeliveryServices';
import {
  deliveryActiveHref,
  deliveryBackToStoreHref,
  deliveryPaymentHref,
  deliveryProofHref,
} from '@/orders/runningOrderNav';
import { useScopedRunningDelivery } from '@/orders/useScopedRunningDelivery';

function goBackToActive(orderId?: string | null) {
  if (router.canGoBack()) router.back();
  else if (orderId) router.replace(deliveryActiveHref(orderId));
  else router.replace('/delivery/active');
}

function formatDeliveredAt(date = new Date()): string {
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const suffix = hours >= 12 ? 'PM' : 'AM';
  const hour12 = hours % 12 || 12;
  return `${hour12}:${minutes} ${suffix}`;
}

function paymentMethodLabel(delivery: DemoActiveDelivery): string {
  const mode = delivery.customerPaymentRecord?.mode;
  if (mode === 'cash') return 'Cash';
  if (mode === 'demo_scan_pay') return 'Demo Scan & Pay';
  if (mode === 'prepaid' || delivery.payment === 'Prepaid') return 'Prepaid';
  return delivery.payment === 'COD' ? 'COD' : 'Prepaid';
}

function collectedLabel(delivery: DemoActiveDelivery): string {
  const record = delivery.customerPaymentRecord;
  if (!record) return '—';
  if (record.mode === 'prepaid') {
    return record.amountPaise != null
      ? `Previously paid · ${formatPaise(record.amountPaise)}`
      : `Previously paid · ${record.amountLabel}`;
  }
  if (record.amountPaise != null) return formatPaise(record.amountPaise);
  return record.amountLabel;
}

/**
 * Final Delivery Review — payment + photo proof + delivery OTP, then Slide to Delivered.
 * Reuses the existing completeDelivery reducer. Delivery OTP is mandatory before complete.
 */
export default function FinalDeliveryReviewScreen() {
  const insets = useSafeAreaInsets();
  const { isOpen, closeDrawer } = useDriverDrawer();
  const { session } = useDemoSession();
  const driverPhone = session.signedIn ? session.phone : undefined;
  const {
    busyOrderId,
    transitionLock,
    completeDelivery,
    recordContactAttempt,
    releaseBusy,
    runningCount,
    verifyDeliveryOtp,
  } = useDemoOrders();
  const {
    delivery: activeDelivery,
    orderId,
    explicitOrderId,
    staleExplicitId,
  } = useScopedRunningDelivery();

  const [hint, setHint] = useState<string | null>(null);
  const [confirmCall, setConfirmCall] = useState(false);
  const [callDialBusy, setCallDialBusy] = useState(false);
  const [slideEpoch, setSlideEpoch] = useState(0);
  const [otpInput, setOtpInput] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);

  const locked = transitionLock || busyOrderId != null || otpBusy;
  const canOpenHere =
    activeDelivery != null && canOpenFinalDeliveryReview(activeDelivery);
  const readiness =
    activeDelivery != null
      ? evaluateDeliveryCompletionReadiness(activeDelivery, { busy: locked })
      : { ok: false as const, blockers: [] };
  const slideEnabled = readiness.ok && !locked;
  const otpVerified = activeDelivery?.deliveryOtpVerified === true;

  const onVerifyOtp = useCallback(() => {
    void (async () => {
      if (!activeDelivery || locked || otpVerified) return;
      setOtpBusy(true);
      setHint(null);
      try {
        const result = await Promise.resolve(
          verifyDeliveryOtp(activeDelivery.id, otpInput),
        );
        if (!result.ok) {
          setHint(
            result.message ??
              (result.reason === 'api_failed'
                ? 'Server rejected the delivery OTP.'
                : 'Could not verify delivery OTP.'),
          );
          return;
        }
        releaseBusy();
        setOtpInput('');
      } finally {
        setOtpBusy(false);
      }
    })();
  }, [
    activeDelivery,
    locked,
    otpVerified,
    otpInput,
    verifyDeliveryOtp,
    releaseBusy,
  ]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isOpen) {
        closeDrawer();
        return true;
      }
      if (confirmCall) {
        setConfirmCall(false);
        return true;
      }
      goBackToActive(orderId);
      return true;
    });
    return () => sub.remove();
  }, [isOpen, closeDrawer, confirmCall, orderId]);

  const onSlideConfirm = useCallback(async (): Promise<boolean> => {
    if (!activeDelivery || locked) {
      setSlideEpoch((value) => value + 1);
      return false;
    }
    const gate = evaluateDeliveryCompletionReadiness(activeDelivery, { busy: locked });
    if (!gate.ok) {
      setHint(primaryCompletionBlockerMessage(gate) ?? 'Delivery cannot be completed yet.');
      setSlideEpoch((value) => value + 1);
      return false;
    }
    if (!activeDelivery.customerPaymentConfirmed || !activeDelivery.customerPaymentRecord) {
      setHint('Confirm customer payment before completing delivery.');
      setSlideEpoch((value) => value + 1);
      return false;
    }

    const record = activeDelivery.customerPaymentRecord;
    const result = await Promise.resolve(
      completeDelivery(undefined, {
        orderId: activeDelivery.id,
        paymentMode: record.mode,
        cashCollectedConfirmed: record.writesCodLedger && record.mode === 'cash',
        demoScanPayConfirmed:
          record.mode === 'demo_scan_pay' && record.demoScanPayStatus === 'simulated_success',
      }),
    );

    if (!result.ok) {
      const message =
        result.reason === 'proof_required'
          ? 'Confirm proof of delivery photos before completing.'
          : result.reason === 'payment_required'
            ? 'Confirm customer payment before completing delivery.'
            : result.reason === 'delivery_otp_required'
              ? 'Verify the customer delivery OTP before completing.'
              : result.reason === 'already_completed'
                ? 'This delivery was already completed.'
                : result.reason === 'pricing_unresolved'
                  ? 'Amount pending calculation — cannot confirm an unverified COD total.'
                  : result.reason === 'all_items_rejected'
                    ? 'All items were rejected. Use Undelivered / Return.'
                    : result.reason === 'cod_not_confirmed'
                      ? 'Confirm cash collected before completing a COD delivery.'
                      : result.reason === 'demo_payment_not_confirmed'
                        ? 'Simulate Demo Payment success before completing — QR alone is not paid.'
                        : result.reason === 'api_failed'
                          ? result.message ?? 'Server rejected delivery completion.'
                          : result.reason === 'wrong_order'
                            ? 'This order is no longer running.'
                            : 'Unable to complete delivery right now.';
      setHint(message);
      setSlideEpoch((value) => value + 1);
      return false;
    }

    releaseBusy();
    const remaining = Math.max(0, runningCount - 1);
    setHint(null);
    router.replace(
      deliveryBackToStoreHref({
        orderId: result.historyEntry.id,
        dropoff: activeDelivery.dropoff,
        customerName: activeDelivery.customerName,
        deliveredAt: formatDeliveredAt(),
        remainingRunning: remaining,
      }),
    );
    return true;
  }, [activeDelivery, locked, completeDelivery, releaseBusy, runningCount]);

  const openCustomerCall = useCallback(() => {
    if (!activeDelivery) return;
    if (!canRevealCustomerDeliveryDetails(activeDelivery)) {
      setHint('Customer contact unlocks after you accept the order.');
      return;
    }
    const target = resolveCustomerDialTarget(activeDelivery.customerPhone, driverPhone);
    if (!target.ok) {
      setHint(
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
      const targetOrderId = activeDelivery.id;
      if (!canRevealCustomerDeliveryDetails(activeDelivery)) {
        setConfirmCall(false);
        setHint('Customer contact unlocks after you accept the order.');
        return;
      }
      const target = resolveCustomerDialTarget(activeDelivery.customerPhone, driverPhone);
      if (!target.ok) {
        setConfirmCall(false);
        setHint('Customer number is unavailable.');
        return;
      }
      setCallDialBusy(true);
      try {
        const canOpen = await Linking.canOpenURL(target.telUrl);
        if (!canOpen) {
          setHint('Could not open the phone dialer.');
          return;
        }
        await Linking.openURL(target.telUrl);
        const recorded = recordContactAttempt({
          orderId: targetOrderId,
          reason: payload.reason,
          notes: payload.notes,
        });
        if (!recorded.ok) {
          setHint(
            recorded.reason === 'duplicate'
              ? 'Call already recorded. Wait a moment before trying again.'
              : recorded.reason === 'notes_required'
                ? (recorded.message ?? 'Add an explanation for Other.')
                : 'Could not record call reason for this order.',
          );
          return;
        }
        setConfirmCall(false);
        setHint(`Dialer opened · ${customerCallReasonLabel(payload.reason)}`);
      } catch {
        setHint('Could not open the phone dialer.');
      } finally {
        setCallDialBusy(false);
      }
    },
    [activeDelivery, callDialBusy, driverPhone, recordContactAttempt],
  );

  if (staleExplicitId || !activeDelivery) {
    const staleHref = explicitOrderId ?? orderId;
    return <Redirect href={staleHref ? deliveryActiveHref(staleHref) : '/delivery/active'} />;
  }

  if (!activeDelivery.customerPaymentConfirmed) {
    return <Redirect href={deliveryPaymentHref(activeDelivery.id)} />;
  }

  if (!activeDelivery.proofPhotoConfirmed && !activeDelivery.previewProofUploaded) {
    return <Redirect href={deliveryProofHref(activeDelivery.id)} />;
  }

  if (!canOpenHere) {
    return <Redirect href={deliveryActiveHref(activeDelivery.id)} />;
  }

  const customerUnlocked = canRevealCustomerDeliveryDetails(activeDelivery);
  const photos = listProofPhotos(activeDelivery);
  const items = activeDelivery.items ?? [];
  const breakdown = buildPaymentBillBreakdown(
    activeDelivery.billSnapshot,
    activeDelivery.pricingExtras,
    { paymentSatisfied: activeDelivery.customerPaymentConfirmed === true },
  );
  const footerPad = Math.max(insets.bottom, space.md) + space.sm;
  const readyStatus = readiness.ok ? 'Ready to Deliver' : 'Blocked';
  const pickupStatus = isPickupVerifiedPreview(activeDelivery) ? 'Verified' : 'Not verified';
  const paymentStatus = activeDelivery.customerPaymentConfirmed ? 'Confirmed' : 'Pending';
  const proofStatus = activeDelivery.proofPhotoConfirmed
    ? `Confirmed · ${photos.length} photo${photos.length === 1 ? '' : 's'}`
    : photos.length > 0
      ? `${photos.length} photo${photos.length === 1 ? '' : 's'}`
      : 'Missing';

  return (
    <DriverScreenLayout
      title="Final Delivery Review"
      subtitle={`Order #${activeDelivery.id}`}
      headerRight={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to active delivery"
          onPress={() => goBackToActive(activeDelivery.id)}
          style={({ pressed }) => [styles.headerBack, pressed && styles.pressed]}
          testID="final-review-header-back">
          <MaterialCommunityIcons name="arrow-left" size={22} color={colors.ink} />
        </Pressable>
      }>
      <View style={styles.root} testID="final-delivery-review-screen">
        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingBottom: footerPad + 108 }]}
          showsVerticalScrollIndicator={false}>
          <View style={styles.hero} testID="final-review-hero">
            <Text style={styles.heroOrder}>Order #{activeDelivery.id}</Text>
            <View
              style={[styles.statusPill, readiness.ok ? styles.statusReady : styles.statusBlocked]}
              testID="final-review-status">
              <Text
                style={[
                  styles.statusPillText,
                  readiness.ok ? styles.statusReadyText : styles.statusBlockedText,
                ]}>
                {readyStatus}
              </Text>
            </View>
          </View>

          {hint ? (
            <View style={styles.hint} testID="final-review-hint">
              <Text style={styles.hintText}>{hint}</Text>
            </View>
          ) : null}

          {!readiness.ok ? (
            <View style={styles.blocker} testID="final-review-blocker">
              <Text style={styles.blockerText}>
                {primaryCompletionBlockerMessage(readiness) ??
                  'Finish required steps before Slide to Delivered.'}
              </Text>
            </View>
          ) : null}

          <View style={styles.card} testID="final-review-customer">
            <Text style={styles.cardTitle}>Customer & store</Text>
            {customerUnlocked ? (
              <>
                <Text style={styles.customerName} testID="final-review-customer-name">
                  {activeDelivery.customerName?.trim() || 'Customer'}
                </Text>
                <Text style={styles.bodyMuted} testID="final-review-address">
                  {activeDelivery.dropoff?.trim() || 'Address unavailable'}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Call customer"
                  onPress={openCustomerCall}
                  style={({ pressed }) => [styles.callChip, pressed && styles.pressed]}
                  testID="final-review-call-customer">
                  <MaterialCommunityIcons name="phone-outline" size={18} color={colors.ink} />
                  <Text style={styles.callChipText}>Call customer</Text>
                </Pressable>
              </>
            ) : (
              <Text style={styles.bodyMuted} testID="final-review-customer-locked">
                Customer details unlock after Confirm Pickup.
              </Text>
            )}
            <View style={styles.divider} />
            <Text style={styles.metaLabel}>Store / pickup hub</Text>
            <Text style={styles.metaValue} testID="final-review-store">
              {activeDelivery.pickup}
            </Text>
          </View>

          <View style={styles.card} testID="final-review-order-meta">
            <Text style={styles.cardTitle}>Order details</Text>
            <MetaRow label="Order ID" value={`#${activeDelivery.id}`} testID="final-review-order-id" />
            <MetaRow
              label="Order type"
              value={activeDelivery.payment === 'COD' ? 'COD' : 'Prepaid'}
              testID="final-review-order-type"
            />
            <MetaRow
              label="Delivery stage"
              value={DELIVERY_STAGE_LABELS[activeDelivery.stage] ?? activeDelivery.stage}
              testID="final-review-stage"
            />
            <MetaRow label="Pickup verification" value={pickupStatus} testID="final-review-pickup" />
            <MetaRow label="Payment" value={paymentStatus} testID="final-review-payment-status" />
            <MetaRow label="Product photos" value={proofStatus} testID="final-review-proof-status" />
          </View>

          <View style={styles.card} testID="final-review-items">
            <Text style={styles.cardTitle}>Items to deliver</Text>
            {items.length === 0 ? (
              <Text style={styles.bodyMuted}>No packed items on this order.</Text>
            ) : (
              items.map((item) => {
                const ordered = item.qty;
                const accepted = Math.max(0, Math.trunc(item.consentedQty ?? ordered));
                const rejected = Math.max(0, ordered - accepted);
                const rejection = activeDelivery.pieceRejectionDraft?.[item.id];
                return (
                  <View key={item.id} style={styles.itemRow} testID={`final-review-item-${item.id}`}>
                    <ProductThumb
                      imageUrl={item.imageUrl}
                      size={48}
                      label={item.name}
                      testID={`final-review-item-thumb-${item.id}`}
                    />
                    <View style={styles.itemCopy}>
                      <Text style={styles.itemName} numberOfLines={2}>
                        {item.name}
                      </Text>
                      <Text style={styles.itemQty}>
                        Deliver {accepted} · Ordered {ordered}
                        {rejected > 0 ? ` · Rejected ${rejected}` : ''}
                      </Text>
                      {rejected > 0 && rejection ? (
                        <Text style={styles.itemReject} testID={`final-review-reject-${item.id}`}>
                          {itemRejectionReasonLabel(rejection.reason)}
                          {rejection.notes?.trim() ? ` · ${rejection.notes.trim()}` : ''}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                );
              })
            )}
          </View>

          <View testID="final-review-payment">
            <PaymentBillBreakdownCard
              breakdown={breakdown}
              amountToPayLabel="Due Amount"
              testID="final-review-bill"
            />
            <View style={styles.paymentExtra} testID="final-review-payment-extra">
              <MetaRow
                label="Payment method"
                value={paymentMethodLabel(activeDelivery)}
                testID="final-review-payment-method"
              />
              <MetaRow
                label={
                  activeDelivery.customerPaymentRecord?.mode === 'prepaid'
                    ? 'Previously paid'
                    : 'Total collected'
                }
                value={collectedLabel(activeDelivery)}
                testID="final-review-collected"
              />
              {activeDelivery.customerPaymentRecord?.mode === 'demo_scan_pay' ? (
                <Text style={styles.demoNote} testID="final-review-demo-note">
                  Demo Scan & Pay is a simulated settlement — not a real bank transfer.
                </Text>
              ) : null}
              {activeDelivery.billSnapshot?.prepaidReconciliationNeeded ? (
                <Text style={styles.reconcileNote} testID="final-review-prepaid-reconcile">
                  Prepaid adjustment — pending refund / reconciliation with support.
                </Text>
              ) : null}
            </View>
          </View>

          <View style={styles.card} testID="final-review-photos">
            <Text style={styles.cardTitle}>Product photo proof</Text>
            <Text style={styles.bodyMuted} testID="final-review-photo-count">
              {proofStatus}
            </Text>
            <View style={styles.photoRow}>
              {photos.map((photo, index) => (
                <View key={photo.id} style={styles.photoWrap} testID={`final-review-photo-${photo.id}`}>
                  <Image source={{ uri: photo.uri }} style={styles.photoImage} />
                  <Text style={styles.photoIndex}>{index + 1}</Text>
                </View>
              ))}
            </View>
            <ActionButton
              label="View / edit photos"
              variant="secondary"
              onPress={() => router.push(deliveryProofHref(activeDelivery.id))}
              testID="final-review-open-photos"
            />
          </View>

          <View style={styles.card} testID="final-review-otp">
            <Text style={styles.cardTitle}>Delivery OTP</Text>
            <Text style={styles.bodyMuted} testID="final-review-otp-status">
              {otpVerified
                ? 'Customer OTP verified. You can complete delivery.'
                : 'Enter the customer OTP before sliding to Delivered.'}
            </Text>
            {!otpVerified ? (
              <View style={styles.otpRow}>
                <TextInput
                  value={otpInput}
                  onChangeText={(value) => setOtpInput(value.replace(/[^\d]/g, '').slice(0, 8))}
                  keyboardType="number-pad"
                  maxLength={8}
                  placeholder="4–8 digit OTP"
                  placeholderTextColor={colors.textSecondary}
                  editable={!locked}
                  style={styles.otpInput}
                  testID="final-review-otp-input"
                  accessibilityLabel="Delivery OTP"
                />
                <ActionButton
                  label={otpBusy ? 'Verifying…' : 'Verify OTP'}
                  onPress={onVerifyOtp}
                  disabled={locked || otpInput.replace(/\s/g, '').length < 4}
                  testID="final-review-otp-verify"
                />
              </View>
            ) : null}
          </View>
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: footerPad }]} testID="final-review-footer">
          <SlideToConfirm
            key={`${activeDelivery.id}:delivered:${slideEpoch}`}
            label="Slide to Delivered"
            resetKey={`${activeDelivery.id}:delivered:${slideEpoch}`}
            disabled={!slideEnabled}
            loading={locked}
            onConfirm={onSlideConfirm}
            statusMessage={
              slideEnabled
                ? 'Completes this order only after delivery OTP verification.'
                : (primaryCompletionBlockerMessage(readiness) ??
                  'Finish required steps before completing.')
            }
            statusTone={slideEnabled ? 'neutral' : 'danger'}
            testID="final-review-slide"
          />
        </View>
      </View>

      <CustomerCallReasonModal
        key={confirmCall ? `call-${activeDelivery.id}` : 'call-closed'}
        visible={confirmCall}
        orderId={activeDelivery.id}
        customerName={activeDelivery.customerName}
        busy={callDialBusy}
        onCancel={() => {
          if (callDialBusy) return;
          setConfirmCall(false);
        }}
        onConfirm={(payload) => {
          void onConfirmCustomerCall(payload);
        }}
      />

    </DriverScreenLayout>
  );
}

function MetaRow({
  label,
  value,
  testID,
}: {
  label: string;
  value: string;
  testID?: string;
}) {
  return (
    <View style={styles.metaRow} testID={testID}>
      <Text style={styles.metaLabel}>{label}</Text>
      <Text style={styles.metaValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  headerBack: {
    width: control.icon,
    height: control.icon,
    borderRadius: radii.xs,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.softBackground,
  },
  root: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  scroll: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    gap: space.md,
  },
  hero: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: space.lg,
    gap: space.sm,
    ...shadow.card,
  },
  heroOrder: {
    fontFamily: fonts.bold,
    fontSize: typeScale.title.size,
    lineHeight: typeScale.title.line,
    color: colors.ink,
  },
  statusPill: {
    alignSelf: 'flex-start',
    borderRadius: radii.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  statusReady: {
    backgroundColor: colors.onlineWash,
  },
  statusBlocked: {
    backgroundColor: '#FCE8EA',
  },
  statusPillText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
  },
  statusReadyText: {
    color: colors.onlineTitle,
  },
  statusBlockedText: {
    color: colors.danger,
  },
  hint: {
    backgroundColor: '#FCE8EA',
    borderRadius: radii.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  hintText: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.danger,
  },
  blocker: {
    backgroundColor: colors.softBackground,
    borderRadius: radii.sm,
    padding: space.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  blockerText: {
    fontFamily: fonts.medium,
    fontSize: typeScale.body.size,
    color: colors.textSecondary,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: space.lg,
    gap: space.sm,
    ...shadow.card,
  },
  cardTitle: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.ink,
    marginBottom: space.xs,
  },
  customerName: {
    fontFamily: fonts.bold,
    fontSize: typeScale.body.size,
    color: colors.ink,
  },
  bodyMuted: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
  },
  callChip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    backgroundColor: colors.primary,
    borderRadius: radii.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    marginTop: space.xs,
  },
  callChipText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.ink,
  },
  divider: {
    height: 1,
    backgroundColor: colors.borderSubtle,
    marginVertical: space.xs,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: space.md,
  },
  metaLabel: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    color: colors.textSecondary,
  },
  metaValue: {
    flexShrink: 1,
    fontFamily: fonts.semibold,
    fontSize: typeScale.body.size,
    color: colors.ink,
    textAlign: 'right',
  },
  itemRow: {
    flexDirection: 'row',
    gap: space.md,
    paddingVertical: space.xs,
  },
  itemCopy: {
    flex: 1,
    gap: 2,
  },
  itemName: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.body.size,
    color: colors.ink,
  },
  itemQty: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  itemReject: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.danger,
  },
  paymentExtra: {
    marginTop: space.sm,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: space.lg,
    gap: space.sm,
    ...shadow.card,
  },
  demoNote: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.primaryInk,
  },
  reconcileNote: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.warning,
  },
  otpRow: {
    marginTop: space.md,
    gap: space.sm,
  },
  otpInput: {
    minHeight: control.input,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.sm,
    paddingHorizontal: space.md,
    fontFamily: fonts.semibold,
    fontSize: typeScale.body.size,
    color: colors.ink,
    backgroundColor: colors.surface,
    letterSpacing: 2,
  },
  photoRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  photoWrap: {
    width: 72,
    height: 72,
    borderRadius: radii.xs,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: colors.primary,
  },
  photoImage: {
    width: '100%',
    height: '100%',
    backgroundColor: colors.softBackground,
  },
  photoIndex: {
    position: 'absolute' as const,
    left: 4,
    bottom: 2,
    fontFamily: fonts.bold,
    fontSize: 10,
    color: colors.white,
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    backgroundColor: colors.surface,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
  },
  pressed: {
    opacity: 0.88,
  },
});
