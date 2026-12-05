import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Redirect, router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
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
  deliveryPaymentReceiptHref,
  deliveryScanPayHref,
} from '@/orders/runningOrderNav';
import { useScopedRunningDelivery } from '@/orders/useScopedRunningDelivery';

function goBackToActive(orderId?: string | null) {
  if (router.canGoBack()) router.back();
  else if (orderId) router.replace(deliveryActiveHref(orderId));
  else router.replace('/delivery/active');
}

/**
 * Payment method selection — after item review, before product photos.
 * Cash confirms here; Scan & Pay opens the dedicated QR screen.
 */
export default function DeliveryPaymentScreen() {
  const insets = useSafeAreaInsets();
  const { isOpen, closeDrawer } = useDriverDrawer();
  const { busyOrderId, transitionLock, confirmCustomerPayment, releaseBusy } = useDemoOrders();
  const {
    delivery: activeDelivery,
    orderId,
    explicitOrderId,
    staleExplicitId,
  } = useScopedRunningDelivery();
  const [cashConfirmed, setCashConfirmed] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const locked = transitionLock || busyOrderId != null;

  const canPayHere =
    activeDelivery != null &&
    activeDelivery.stage === 'arrived_customer' &&
    activeDelivery.pieceReviewConfirmed === true &&
    !activeDelivery.customerPaymentConfirmed;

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

  const bill = activeDelivery?.billSnapshot;
  const collectDisplay = resolveCollectDisplayLabel(bill, activeDelivery?.collectAmount);

  const pricingBlocked =
    !collectDisplay.verifiedPayable ||
    bill?.status === 'all_rejected' ||
    bill?.status === 'unresolved';

  const isPrepaid = activeDelivery?.payment === 'Prepaid';
  const isCod = activeDelivery?.payment === 'COD';

  const onCashConfirm = useCallback(() => {
    void (async () => {
      if (!activeDelivery || locked || pricingBlocked) return;
      if (!cashConfirmed) {
        setHint('Confirm cash received before continuing.');
        return;
      }
      const result = await Promise.resolve(
        confirmCustomerPayment(activeDelivery.id, {
          paymentMode: 'cash',
          cashCollectedConfirmed: true,
        }),
      );
      if (!result.ok) {
        setHint(
          result.reason === 'pricing_unresolved'
            ? 'Pricing unavailable — contact support'
            : result.reason === 'api_failed'
              ? result.message ?? 'Server rejected cash payment confirm.'
              : 'Unable to confirm cash payment.',
        );
        return;
      }
      releaseBusy();
      router.replace(deliveryPaymentReceiptHref(activeDelivery.id));
    })();
  }, [
    activeDelivery,
    locked,
    pricingBlocked,
    cashConfirmed,
    confirmCustomerPayment,
    releaseBusy,
  ]);

  const onScanPay = useCallback(() => {
    if (!activeDelivery || locked || pricingBlocked) return;
    router.push(deliveryScanPayHref(activeDelivery.id));
  }, [activeDelivery, locked, pricingBlocked]);

  const onPrepaid = useCallback(() => {
    void (async () => {
      if (!activeDelivery || locked || pricingBlocked) return;
      const result = await Promise.resolve(
        confirmCustomerPayment(activeDelivery.id, { paymentMode: 'prepaid' }),
      );
      if (!result.ok) {
        setHint(
          result.reason === 'pricing_unresolved'
            ? 'Pricing unavailable — contact support'
            : result.reason === 'api_failed'
              ? result.message ?? 'Server rejected prepaid acknowledgement.'
              : 'Unable to acknowledge prepaid payment.',
        );
        return;
      }
      releaseBusy();
      router.replace(deliveryPaymentReceiptHref(activeDelivery.id));
    })();
  }, [activeDelivery, locked, pricingBlocked, confirmCustomerPayment, releaseBusy]);

  if (staleExplicitId || !activeDelivery) {
    const staleHref = explicitOrderId ?? orderId;
    return <Redirect href={staleHref ? deliveryActiveHref(staleHref) : '/delivery/active'} />;
  }

  if (activeDelivery.customerPaymentConfirmed) {
    return <Redirect href={deliveryPaymentReceiptHref(activeDelivery.id)} />;
  }

  if (!canPayHere) {
    return <Redirect href={deliveryActiveHref(activeDelivery.id)} />;
  }

  const footerPad = Math.max(insets.bottom, space.md) + space.sm;
  const amountLabel = collectDisplay.label;

  return (
    <DriverScreenLayout
      title="Payment"
      subtitle={`Order #${activeDelivery.id}`}
      headerRight={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to active delivery"
          onPress={() => goBackToActive(activeDelivery.id)}
          style={({ pressed }) => [styles.headerBack, pressed && styles.pressed]}
          testID="payment-header-back">
          <MaterialCommunityIcons name="arrow-left" size={22} color={colors.ink} />
        </Pressable>
      }>
      <View style={styles.root} testID="delivery-payment-screen">
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled">
          <View style={styles.hero} testID="payment-amount-hero">
            <Text style={styles.heroEyebrow}>Amount to Pay</Text>
            <Text style={styles.heroAmount} testID="payment-amount-to-pay">
              {pricingBlocked || !amountLabel ? '—' : amountLabel}
            </Text>
            <Text style={styles.orderMeta}>Order #{activeDelivery.id}</Text>
          </View>

          {hint ? (
            <View style={styles.hintBanner} testID="payment-hint">
              <Text style={styles.hintText}>{hint}</Text>
            </View>
          ) : null}

          {pricingBlocked ? (
            <View style={styles.blockedCard} testID="payment-pricing-blocked">
              <MaterialCommunityIcons name="alert-circle-outline" size={22} color={colors.danger} />
              <Text style={styles.blockedText}>
                Pricing unavailable — contact support. Payment confirmation is blocked.
              </Text>
            </View>
          ) : (
            <View style={styles.methods} testID="payment-methods">
              <Text style={styles.methodsTitle}>Choose payment method</Text>

              {isCod ? (
                <>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ checked: cashConfirmed }}
                    disabled={locked}
                    onPress={() => {
                      setCashConfirmed((v) => !v);
                      setHint(null);
                    }}
                    style={({ pressed }) => [
                      styles.methodCard,
                      cashConfirmed && styles.methodCardSelected,
                      pressed && styles.pressed,
                    ]}
                    testID="payment-method-cash">
                    <MaterialCommunityIcons
                      name="cash"
                      size={26}
                      color={colors.primaryInk}
                    />
                    <View style={styles.methodBody}>
                      <Text style={styles.methodTitle}>Pay by Cash</Text>
                      <Text style={styles.methodBodyText}>
                        Collect {amountLabel} from the customer, then confirm below.
                      </Text>
                      <View style={styles.checkRow}>
                        <MaterialCommunityIcons
                          name={cashConfirmed ? 'checkbox-marked' : 'checkbox-blank-outline'}
                          size={22}
                          color={cashConfirmed ? colors.success : colors.textSecondary}
                        />
                        <Text style={styles.checkLabel}>Cash received confirmed</Text>
                      </View>
                    </View>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    disabled={locked}
                    onPress={onScanPay}
                    style={({ pressed }) => [styles.methodCard, pressed && styles.pressed]}
                    testID="payment-method-scan">
                    <MaterialCommunityIcons
                      name="qrcode-scan"
                      size={26}
                      color={colors.primaryInk}
                    />
                    <View style={styles.methodBody}>
                      <Text style={styles.methodTitle}>Scan & Pay</Text>
                      <Text style={styles.methodBodyText}>
                        Open the demo QR screen. Displaying a QR is not payment success.
                      </Text>
                    </View>
                    <MaterialCommunityIcons
                      name="chevron-right"
                      size={22}
                      color={colors.textSecondary}
                    />
                  </Pressable>
                </>
              ) : null}

              {isPrepaid ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={locked}
                  onPress={onPrepaid}
                  style={({ pressed }) => [styles.methodCard, pressed && styles.pressed]}
                  testID="payment-method-prepaid">
                  <MaterialCommunityIcons
                    name="check-decagram-outline"
                    size={26}
                    color={colors.primaryInk}
                  />
                  <View style={styles.methodBody}>
                    <Text style={styles.methodTitle}>Already Paid</Text>
                    <Text style={styles.methodBodyText}>
                      Prepaid order — acknowledge {amountLabel}
                      {bill?.prepaidReconciliationNeeded
                        ? '. Pending refund / reconciliation may apply after rejections.'
                        : '.'}
                    </Text>
                  </View>
                </Pressable>
              ) : null}
            </View>
          )}
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: footerPad }]}>
          {isCod && !pricingBlocked ? (
            <ActionButton
              label={
                amountLabel
                  ? `Confirm cash · ${amountLabel}`
                  : 'Confirm cash payment'
              }
              variant="primary"
              disabled={locked || !cashConfirmed}
              onPress={onCashConfirm}
              testID="payment-confirm-cash"
            />
          ) : null}
          {isPrepaid && !pricingBlocked ? (
            <ActionButton
              label="Confirm already paid"
              variant="primary"
              disabled={locked}
              onPress={onPrepaid}
              testID="payment-confirm-prepaid"
            />
          ) : null}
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
  hero: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: space.lg,
    gap: space.xs,
  },
  heroEyebrow: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  heroAmount: {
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
  hintBanner: {
    backgroundColor: colors.softBackground,
    borderRadius: radii.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  hintText: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  blockedCard: {
    flexDirection: 'row',
    gap: space.sm,
    alignItems: 'flex-start',
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.danger,
    padding: space.lg,
  },
  blockedText: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.danger,
  },
  methods: {
    gap: space.sm,
  },
  methodsTitle: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.heading.size,
    color: colors.ink,
  },
  methodCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: space.lg,
    minHeight: control.touch,
  },
  methodCardSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  methodBody: {
    flex: 1,
    gap: space.xs,
  },
  methodTitle: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.body.size,
    color: colors.ink,
  },
  methodBodyText: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    marginTop: space.xs,
  },
  checkLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.ink,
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
