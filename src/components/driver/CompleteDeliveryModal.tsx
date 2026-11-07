import { useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SlideToConfirm } from '@/components/ui/SlideToConfirm';
import type { CustomerPaymentMode, DemoPaymentType } from '@/constants/dashboardDemo';
import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';

type CompleteDeliveryModalProps = {
  visible: boolean;
  orderId: string;
  payment: DemoPaymentType;
  /** Already-confirmed payment mode shown as a summary only. */
  confirmedPaymentMode?: CustomerPaymentMode;
  collectAmount?: string;
  prepaidReconciliationNeeded?: boolean;
  resetKey?: number;
  busy?: boolean;
  onCancel: () => void;
  /** Slide confirm — payment must already be stored on the running order. */
  onConfirm: () => boolean | void;
};

function CompleteDeliveryForm({
  orderId,
  payment,
  confirmedPaymentMode,
  collectAmount,
  prepaidReconciliationNeeded = false,
  busy = false,
  onCancel,
  onConfirm,
}: Omit<CompleteDeliveryModalProps, 'visible' | 'resetKey'>) {
  const insets = useSafeAreaInsets();
  const [error, setError] = useState<string | null>(null);
  const [slideEpoch, setSlideEpoch] = useState(0);

  const isPrepaid = payment === 'Prepaid';
  const modeLabel =
    confirmedPaymentMode === 'cash'
      ? 'Pay by Cash confirmed'
      : confirmedPaymentMode === 'demo_scan_pay'
        ? 'Demo Scan & Pay confirmed'
        : isPrepaid
          ? 'Already Paid (prepaid)'
          : 'Payment confirmed';

  function onCloseModal() {
    Keyboard.dismiss();
    onCancel();
  }

  function onSlideConfirm(): boolean {
    if (busy) {
      setSlideEpoch((value) => value + 1);
      return false;
    }
    const result = onConfirm();
    if (result === false) {
      setError('Unable to complete delivery right now.');
      setSlideEpoch((value) => value + 1);
      return false;
    }
    return true;
  }

  return (
    <View
      style={[styles.backdrop, { paddingBottom: Math.max(insets.bottom, space.sm) }]}
      testID="verify-delivery-backdrop">
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onCloseModal}
        accessibilityLabel="Close"
      />

      <View style={styles.sheet} accessibilityRole="alert" testID="complete-delivery-confirmation">
        <ScrollView
          keyboardShouldPersistTaps="handled"
          bounces={false}
          contentContainerStyle={styles.content}>
          <Text style={styles.title}>Slide to Delivered</Text>

          <Text style={styles.orderId} testID="verify-order-id">
            #{orderId}
          </Text>

          <Text style={styles.channelNote}>
            Payment and product photos are confirmed. Slide to finish this delivery only.
          </Text>

          <View style={styles.summaryBlock} testID="complete-payment-summary">
            <Text style={styles.summaryLabel}>Payment</Text>
            <Text style={styles.summaryValue}>{modeLabel}</Text>
            {collectAmount ? (
              <Text style={styles.channelNote} testID="complete-payable">
                Payable · {collectAmount}
              </Text>
            ) : null}
            {prepaidReconciliationNeeded ? (
              <Text style={styles.warn} testID="complete-prepaid-refund-pending">
                Item rejection recorded — refund/adjustment pending ops. Not marked as issued.
              </Text>
            ) : null}
          </View>

          {error ? (
            <Text accessibilityRole="alert" style={styles.warn} testID="complete-delivery-error">
              {error}
            </Text>
          ) : null}
        </ScrollView>

        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cancel complete delivery"
            onPress={onCloseModal}
            disabled={busy}
            style={({ pressed }) => [styles.cancelBtn, pressed && styles.pressed]}
            testID="complete-cancel">
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
          <SlideToConfirm
            key={`delivered:${orderId}:${slideEpoch}`}
            label="Slide to Delivered"
            resetKey={`delivered:${orderId}:${slideEpoch}`}
            disabled={busy}
            loading={busy}
            onConfirm={onSlideConfirm}
            testID="complete-confirm-slide"
          />
        </View>
      </View>
    </View>
  );
}

export function CompleteDeliveryModal({
  visible,
  orderId,
  payment,
  confirmedPaymentMode,
  collectAmount,
  prepaidReconciliationNeeded = false,
  resetKey = 0,
  busy = false,
  onCancel,
  onConfirm,
}: CompleteDeliveryModalProps) {
  const keyboardOpenRef = useRef(false);

  useEffect(() => {
    if (!visible) {
      keyboardOpenRef.current = false;
      Keyboard.dismiss();
      return;
    }

    const onShow = Keyboard.addListener('keyboardDidShow', () => {
      keyboardOpenRef.current = true;
    });
    const onHide = Keyboard.addListener('keyboardDidHide', () => {
      keyboardOpenRef.current = false;
    });
    return () => {
      onShow.remove();
      onHide.remove();
    };
  }, [visible]);

  function handleRequestClose() {
    if (keyboardOpenRef.current) {
      Keyboard.dismiss();
      return;
    }
    Keyboard.dismiss();
    onCancel();
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleRequestClose}
      statusBarTranslucent>
      {visible ? (
        <GestureHandlerRootView style={styles.gestureRoot}>
          <CompleteDeliveryForm
            key={`${orderId}-${resetKey}`}
            orderId={orderId}
            payment={payment}
            confirmedPaymentMode={confirmedPaymentMode}
            collectAmount={collectAmount}
            prepaidReconciliationNeeded={prepaidReconciliationNeeded}
            busy={busy}
            onCancel={onCancel}
            onConfirm={onConfirm}
          />
        </GestureHandlerRootView>
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  gestureRoot: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 18, 32, 0.48)',
    justifyContent: 'flex-end',
    paddingHorizontal: space.lg,
    paddingTop: space.md,
  },
  sheet: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    maxHeight: '90%',
    backgroundColor: colors.cream,
    borderRadius: radii.sheet,
    overflow: 'hidden',
    ...shadow.fab,
  },
  content: {
    paddingHorizontal: space.lg,
    paddingTop: space.lg,
    paddingBottom: space.md,
    gap: space.md,
  },
  title: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.title.size,
    lineHeight: typeScale.title.line,
    color: colors.text,
  },
  orderId: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.text,
  },
  channelNote: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  warn: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.danger,
  },
  summaryBlock: {
    gap: 4,
    backgroundColor: colors.white,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: space.md,
  },
  summaryLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  summaryValue: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  actions: {
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    paddingBottom: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSubtle,
    backgroundColor: colors.cream,
  },
  cancelBtn: {
    minHeight: 44,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cancelText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  pressed: {
    opacity: 0.88,
  },
});
