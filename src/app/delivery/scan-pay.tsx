import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Redirect, router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { ActionButton } from '@/components/ui/ActionButton';
import { colors, control, fonts, radii, space, typeScale } from '@/constants/theme';
import { useDemoOrders } from '@/context/DemoOrdersContext';
import { useDriverDrawer } from '@/context/DriverDrawerContext';
import { resolveCollectDisplayLabel } from '@/orders/billPricing';
import {
  deliveryActiveHref,
  deliveryPaymentHref,
  deliveryPaymentReceiptHref,
} from '@/orders/runningOrderNav';
import { useScopedRunningDelivery } from '@/orders/useScopedRunningDelivery';

type DemoStatus = 'pending' | 'success' | 'failed';

function goBackToPayment(orderId?: string | null) {
  if (orderId) router.replace(deliveryPaymentHref(orderId));
  else if (router.canGoBack()) router.back();
  else router.replace('/delivery/active');
}

/**
 * LOCAL DEMO Scan & Pay — placeholder QR only.
 * Never encodes a real UPI URL. Success requires an explicit simulate action.
 */
export default function DeliveryScanPayScreen() {
  const insets = useSafeAreaInsets();
  const { isOpen, closeDrawer } = useDriverDrawer();
  const { busyOrderId, transitionLock, confirmCustomerPayment, releaseBusy } = useDemoOrders();
  const {
    delivery: activeDelivery,
    orderId,
    explicitOrderId,
    staleExplicitId,
  } = useScopedRunningDelivery();
  const [status, setStatus] = useState<DemoStatus>('pending');
  const [hint, setHint] = useState<string | null>(null);
  const locked = transitionLock || busyOrderId != null;

  const canScanHere =
    activeDelivery != null &&
    activeDelivery.stage === 'arrived_customer' &&
    activeDelivery.pieceReviewConfirmed === true &&
    activeDelivery.payment === 'COD' &&
    !activeDelivery.customerPaymentConfirmed;

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isOpen) {
        closeDrawer();
        return true;
      }
      goBackToPayment(orderId);
      return true;
    });
    return () => sub.remove();
  }, [isOpen, closeDrawer, orderId]);

  const collectDisplay = useMemo(
    () => resolveCollectDisplayLabel(activeDelivery?.billSnapshot, activeDelivery?.collectAmount),
    [activeDelivery?.billSnapshot, activeDelivery?.collectAmount],
  );

  const pricingBlocked = !collectDisplay.verifiedPayable;

  const onSimulateSuccess = useCallback(() => {
    void (async () => {
      if (!activeDelivery || locked || pricingBlocked) return;
      setStatus('success');
      setHint(null);
      const result = await Promise.resolve(
        confirmCustomerPayment(activeDelivery.id, {
          paymentMode: 'demo_scan_pay',
          demoScanPayConfirmed: true,
        }),
      );
      if (!result.ok) {
        setStatus('pending');
        setHint(
          result.reason === 'pricing_unresolved'
            ? 'Pricing unavailable — contact support'
            : result.reason === 'payment_mode_required'
              ? result.message ?? 'Demo Scan & Pay is unavailable while live payment is on.'
              : 'Unable to record demo payment success.',
        );
        return;
      }
      releaseBusy();
      router.replace(deliveryPaymentReceiptHref(activeDelivery.id));
    })();
  }, [activeDelivery, locked, pricingBlocked, confirmCustomerPayment, releaseBusy]);

  const onSimulateFailure = useCallback(() => {
    if (locked) return;
    setStatus('failed');
    setHint('Demo payment failed. Ask the customer to retry or switch to cash.');
  }, [locked]);

  if (staleExplicitId || !activeDelivery) {
    const staleHref = explicitOrderId ?? orderId;
    return <Redirect href={staleHref ? deliveryActiveHref(staleHref) : '/delivery/active'} />;
  }

  if (activeDelivery.customerPaymentConfirmed) {
    return <Redirect href={deliveryPaymentReceiptHref(activeDelivery.id)} />;
  }

  if (!canScanHere) {
    return <Redirect href={deliveryPaymentHref(activeDelivery.id)} />;
  }

  const footerPad = Math.max(insets.bottom, space.md) + space.sm;
  const amountLabel = collectDisplay.label ?? '—';

  return (
    <DriverScreenLayout
      title="Scan & Pay"
      subtitle={`Order #${activeDelivery.id}`}
      headerRight={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to payment methods"
          onPress={() => goBackToPayment(activeDelivery.id)}
          style={({ pressed }) => [styles.headerBack, pressed && styles.pressed]}
          testID="scan-pay-header-back">
          <MaterialCommunityIcons name="arrow-left" size={22} color={colors.ink} />
        </Pressable>
      }>
      <View style={styles.root} testID="delivery-scan-pay-screen">
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.demoBanner} testID="scan-pay-demo-banner">
            <MaterialCommunityIcons name="shield-alert-outline" size={20} color={colors.primaryInk} />
            <Text style={styles.demoBannerText}>
              DEMO PAYMENT — NO REAL MONEY TRANSFER. This QR is a non-payable placeholder.
            </Text>
          </View>

          <View style={styles.amountCard}>
            <Text style={styles.amountLabel}>Amount to pay</Text>
            <Text style={styles.amountValue} testID="scan-pay-amount">
              {amountLabel}
            </Text>
            <Text style={styles.orderMeta}>Order #{activeDelivery.id}</Text>
          </View>

          <View
            style={styles.qrCard}
            accessibilityLabel="Demo payment QR placeholder"
            testID="scan-pay-qr-placeholder">
            <View style={styles.qrFrame}>
              <MaterialCommunityIcons name="qrcode" size={148} color={colors.ink} />
            </View>
            <Text style={styles.qrCaption}>
              Placeholder QR only — not a UPI payment link. Showing this screen is not payment
              success.
            </Text>
          </View>

          <View style={styles.statusCard} testID={`scan-pay-status-${status}`}>
            <Text style={styles.statusLabel}>Payment status</Text>
            <Text
              style={[
                styles.statusValue,
                status === 'success' && styles.statusSuccess,
                status === 'failed' && styles.statusFailed,
              ]}>
              {status === 'pending'
                ? 'Pending'
                : status === 'success'
                  ? 'Success (simulated)'
                  : 'Failed (simulated)'}
            </Text>
          </View>

          {hint ? (
            <View style={styles.hintBanner} testID="scan-pay-hint">
              <Text style={styles.hintText}>{hint}</Text>
            </View>
          ) : null}

          <Text style={styles.instructions}>
            Ask the customer to pretend to scan, then use the demo controls below. Real UPI
            settlement requires an approved backend payment intent.
          </Text>
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: footerPad }]}>
          <ActionButton
            label="Simulate Payment Success"
            variant="primary"
            disabled={locked || pricingBlocked}
            onPress={onSimulateSuccess}
            testID="scan-pay-simulate-success"
          />
          <ActionButton
            label="Simulate Payment Failure"
            variant="secondary"
            disabled={locked}
            onPress={onSimulateFailure}
            testID="scan-pay-simulate-failure"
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
  demoBanner: {
    flexDirection: 'row',
    gap: space.sm,
    alignItems: 'flex-start',
    backgroundColor: colors.softBackground,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.md,
  },
  demoBannerText: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  amountCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: space.lg,
    gap: space.xs,
  },
  amountLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  amountValue: {
    fontFamily: fonts.bold,
    fontSize: typeScale.display.size,
    lineHeight: typeScale.display.line,
    color: colors.ink,
  },
  orderMeta: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  qrCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: space.xl,
    alignItems: 'center',
    gap: space.md,
  },
  qrFrame: {
    width: 200,
    height: 200,
    borderRadius: radii.sm,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.cream,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qrCaption: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  statusCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: space.lg,
    gap: space.xs,
  },
  statusLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  statusValue: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.title.size,
    color: colors.warning,
  },
  statusSuccess: {
    color: colors.success,
  },
  statusFailed: {
    color: colors.danger,
  },
  hintBanner: {
    backgroundColor: colors.softBackground,
    borderRadius: radii.sm,
    padding: space.md,
  },
  hintText: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  instructions: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  footer: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    backgroundColor: colors.surface,
    gap: space.sm,
  },
  pressed: {
    opacity: 0.85,
  },
});
