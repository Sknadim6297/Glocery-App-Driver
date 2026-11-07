import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Redirect, router } from 'expo-router';
import { useEffect } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { ActionButton } from '@/components/ui/ActionButton';
import { colors, control, fonts, radii, shadow, space, typeScale } from '@/constants/theme';
import { useDriverDrawer } from '@/context/DriverDrawerContext';
import { formatPaise } from '@/finance/money';
import {
  deliveryActiveHref,
  deliveryPaymentHref,
  deliveryProofHref,
} from '@/orders/runningOrderNav';
import { useScopedRunningDelivery } from '@/orders/useScopedRunningDelivery';

function goBackToActive(orderId?: string | null) {
  if (router.canGoBack()) router.back();
  else if (orderId) router.replace(deliveryActiveHref(orderId));
  else router.replace('/delivery/active');
}

/**
 * Payment success / receipt summary after confirmed payment.
 * Continue opens Take Product Photos — does not mark Delivered.
 */
export default function DeliveryPaymentReceiptScreen() {
  const insets = useSafeAreaInsets();
  const { isOpen, closeDrawer } = useDriverDrawer();
  const {
    delivery: activeDelivery,
    orderId,
    explicitOrderId,
    staleExplicitId,
  } = useScopedRunningDelivery();

  const canViewReceipt =
    activeDelivery != null &&
    activeDelivery.stage === 'arrived_customer' &&
    activeDelivery.customerPaymentConfirmed === true &&
    activeDelivery.customerPaymentRecord != null;

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isOpen) {
        closeDrawer();
        return true;
      }
      goBackToActive(orderId);
      return true;
    });
    return () => sub.remove();
  }, [isOpen, closeDrawer, orderId]);

  const record = activeDelivery?.customerPaymentRecord;

  if (staleExplicitId || !activeDelivery) {
    const staleHref = explicitOrderId ?? orderId;
    return <Redirect href={staleHref ? deliveryActiveHref(staleHref) : '/delivery/active'} />;
  }

  if (!activeDelivery.customerPaymentConfirmed || !record) {
    return <Redirect href={deliveryPaymentHref(activeDelivery.id)} />;
  }

  if (!canViewReceipt) {
    return <Redirect href={deliveryActiveHref(activeDelivery.id)} />;
  }

  const footerPad = Math.max(insets.bottom, space.md) + space.sm;
  const collectedLabel = record.amountLabel;
  const collectedPaise = record.amountPaise;
  const receivedTitle =
    record.mode === 'cash'
      ? 'Cash'
      : record.mode === 'demo_scan_pay'
        ? 'Demo Scan & Pay'
        : 'Already Paid';

  return (
    <DriverScreenLayout
      title="Payment Success"
      subtitle={`Order #${activeDelivery.id}`}
      headerRight={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to active delivery"
          onPress={() => goBackToActive(activeDelivery.id)}
          style={({ pressed }) => [styles.headerBack, pressed && styles.pressed]}
          testID="payment-receipt-header-back">
          <MaterialCommunityIcons name="arrow-left" size={22} color={colors.ink} />
        </Pressable>
      }>
      <View style={styles.root} testID="delivery-payment-receipt-screen">
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.successHero} testID="payment-success-hero">
            <View style={styles.successIcon}>
              <MaterialCommunityIcons name="check-bold" size={36} color={colors.white} />
            </View>
            <Text style={styles.successTitle}>Payment Successful</Text>
            <Text style={styles.successOrder}>Order #{activeDelivery.id}</Text>
            <Text style={styles.successStatus}>Payment status: Successful</Text>
            {record.mode === 'demo_scan_pay' ? (
              <Text style={styles.demoNote} testID="payment-receipt-demo-note">
                Simulated demo settlement — not a real bank transfer.
              </Text>
            ) : null}
          </View>

          <View style={styles.receivedCard} testID="payment-received-card">
            <Text style={styles.receivedTitle}>Amount to Pay</Text>
            <Text style={styles.amountPaid} testID="payment-received-amount">
              {collectedPaise != null ? formatPaise(collectedPaise) : collectedLabel}
            </Text>
            <View style={styles.receivedRow}>
              <Text style={styles.receivedLabel}>{receivedTitle}</Text>
              <Text style={styles.receivedValue} testID="payment-total-collected">
                {collectedPaise != null ? formatPaise(collectedPaise) : collectedLabel}
              </Text>
            </View>
            <View style={styles.receivedRow}>
              <Text style={styles.receivedLabel}>Due amount</Text>
              <Text style={styles.receivedValue}>{formatPaise(0)}</Text>
            </View>
            {activeDelivery.billSnapshot?.prepaidReconciliationNeeded ? (
              <Text style={styles.reconcileNote} testID="payment-receipt-prepaid-reconcile">
                Prepaid adjustment — pending refund / reconciliation with support.
              </Text>
            ) : null}
          </View>
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: footerPad }]}>
          <ActionButton
            label="Continue"
            variant="primary"
            onPress={() => router.replace(deliveryProofHref(activeDelivery.id))}
            accessibilityLabel="Continue to take product photos"
            testID="payment-receipt-continue"
          />
        </View>
      </View>
    </DriverScreenLayout>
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
    paddingBottom: space.xxl,
    gap: space.md,
  },
  successHero: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: space.xl,
    alignItems: 'center',
    gap: space.sm,
    ...shadow.card,
  },
  successIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.success,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.xs,
  },
  successTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.title.size,
    lineHeight: typeScale.title.line,
    color: colors.ink,
  },
  successOrder: {
    fontFamily: fonts.medium,
    fontSize: typeScale.body.size,
    color: colors.textSecondary,
  },
  successStatus: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.body.size,
    color: colors.success,
  },
  demoNote: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.primaryInk,
    textAlign: 'center',
    marginTop: space.xs,
  },
  receivedCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: space.lg,
    gap: space.sm,
    ...shadow.card,
  },
  receivedTitle: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  amountPaid: {
    fontFamily: fonts.bold,
    fontSize: 28,
    lineHeight: 34,
    color: colors.ink,
    marginBottom: space.sm,
  },
  receivedRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: space.md,
  },
  receivedLabel: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    color: colors.textSecondary,
  },
  receivedValue: {
    fontFamily: fonts.bold,
    fontSize: typeScale.body.size,
    color: colors.ink,
  },
  reconcileNote: {
    marginTop: space.xs,
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.warning,
  },
  footer: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    backgroundColor: colors.surface,
  },
  pressed: {
    opacity: 0.85,
  },
});
