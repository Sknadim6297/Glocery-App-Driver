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
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActionButton } from '@/components/ui/ActionButton';
import type { CustomerPaymentMode, DemoPaymentType } from '@/constants/dashboardDemo';
import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';

type ConfirmPaymentModalProps = {
  visible: boolean;
  orderId: string;
  payment: DemoPaymentType;
  collectAmount?: string;
  /** When true, adjusted payable is unknown — do not confirm COD payment. */
  amountPending?: boolean;
  originalCollectAmount?: string;
  prepaidReconciliationNeeded?: boolean;
  resetKey?: number;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: (result: {
    paymentMode: CustomerPaymentMode;
    cashCollectedConfirmed: boolean;
    demoScanPayConfirmed: boolean;
  }) => boolean | void;
};

type CodModeChoice = 'cash' | 'demo_scan_pay';

function ConfirmPaymentForm({
  orderId,
  payment,
  collectAmount,
  amountPending = false,
  originalCollectAmount,
  prepaidReconciliationNeeded = false,
  busy = false,
  onCancel,
  onConfirm,
}: Omit<ConfirmPaymentModalProps, 'visible' | 'resetKey'>) {
  const insets = useSafeAreaInsets();
  const [codMode, setCodMode] = useState<CodModeChoice>('cash');
  const [cashCollected, setCashCollected] = useState(false);
  const [demoQrShown, setDemoQrShown] = useState(false);
  const [demoSimulated, setDemoSimulated] = useState<'none' | 'success' | 'failed'>('none');
  const [error, setError] = useState<string | null>(null);

  const isCod = payment === 'COD';
  const isPrepaid = payment === 'Prepaid';
  const codBlocked = isCod && (amountPending || !collectAmount);
  const cashReady = !isCod || codMode !== 'cash' || cashCollected;
  const demoReady = !isCod || codMode !== 'demo_scan_pay' || demoSimulated === 'success';
  const confirmDisabled = codBlocked || busy || (isCod && (!cashReady || !demoReady));

  function onCloseModal() {
    Keyboard.dismiss();
    onCancel();
  }

  function selectCodMode(mode: CodModeChoice) {
    setCodMode(mode);
    setCashCollected(false);
    setDemoQrShown(false);
    setDemoSimulated('none');
    setError(null);
  }

  function onConfirmPress(): boolean {
    if (busy || codBlocked) return false;

    if (isCod && codMode === 'cash' && !cashCollected) {
      setError('Confirm Pay by Cash before continuing.');
      return false;
    }

    if (isCod && codMode === 'demo_scan_pay' && demoSimulated !== 'success') {
      setError(
        demoQrShown
          ? 'QR display is not payment. Confirm Demo Payment success first.'
          : 'Select Demo Payment and simulate success before continuing.',
      );
      return false;
    }

    const paymentMode: CustomerPaymentMode = isPrepaid
      ? 'prepaid'
      : codMode === 'demo_scan_pay'
        ? 'demo_scan_pay'
        : 'cash';

    const result = onConfirm({
      paymentMode,
      cashCollectedConfirmed: paymentMode === 'cash' ? cashCollected : false,
      demoScanPayConfirmed: paymentMode === 'demo_scan_pay' ? demoSimulated === 'success' : false,
    });
    return result !== false;
  }

  return (
    <View
      style={[styles.backdrop, { paddingBottom: Math.max(insets.bottom, space.sm) }]}
      testID="confirm-payment-backdrop">
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onCloseModal}
        accessibilityLabel="Close"
      />

      <View style={styles.sheet} accessibilityRole="alert" testID="confirm-payment-sheet">
        <ScrollView
          keyboardShouldPersistTaps="handled"
          bounces={false}
          contentContainerStyle={styles.content}>
          <Text style={styles.title}>Confirm Payment</Text>

          <Text style={styles.orderId} testID="confirm-payment-order-id">
            #{orderId}
          </Text>

          {isPrepaid ? (
            <View style={styles.prepaidBanner} testID="confirm-payment-already-paid">
              <Text style={styles.prepaidTitle}>Already Paid</Text>
              <Text style={styles.channelNote}>
                Prepaid order — do not collect payment again.
              </Text>
              {prepaidReconciliationNeeded ? (
                <Text style={styles.warn} testID="confirm-payment-prepaid-refund-pending">
                  Item rejection recorded — refund/adjustment pending ops. Not marked as issued.
                </Text>
              ) : null}
            </View>
          ) : (
            <Text style={styles.channelNote}>
              Confirm customer payment for the verified payable. Delivery is not completed yet —
              product photos come next.
            </Text>
          )}

          {isCod && amountPending ? (
            <Text style={styles.warn} testID="confirm-payment-amount-pending">
              Amount pending calculation — cannot confirm an unverified COD total.
            </Text>
          ) : null}

          {codBlocked && !amountPending ? (
            <Text style={styles.warn} testID="confirm-payment-cod-missing">
              COD amount missing — cannot confirm payment.
            </Text>
          ) : null}

          {isCod && collectAmount && !amountPending ? (
            <View style={styles.payableBlock} testID="confirm-payment-payable">
              <Text style={styles.payableLabel}>Final payable</Text>
              <Text style={styles.payableValue}>{collectAmount}</Text>
              {originalCollectAmount && originalCollectAmount !== collectAmount ? (
                <Text style={styles.channelNote} testID="confirm-payment-original-collect">
                  Original COD amount preserved: {originalCollectAmount}
                </Text>
              ) : null}
            </View>
          ) : null}

          {isCod && collectAmount && !amountPending ? (
            <View style={styles.modeList} testID="confirm-payment-modes">
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ selected: codMode === 'cash' }}
                onPress={() => selectCodMode('cash')}
                style={[styles.modeRow, codMode === 'cash' && styles.modeRowOn]}
                testID="confirm-payment-mode-cash">
                <View style={[styles.radio, codMode === 'cash' && styles.radioOn]} />
                <Text style={styles.modeText}>Pay by Cash</Text>
              </Pressable>
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ selected: codMode === 'demo_scan_pay' }}
                onPress={() => selectCodMode('demo_scan_pay')}
                style={[styles.modeRow, codMode === 'demo_scan_pay' && styles.modeRowOn]}
                testID="confirm-payment-mode-demo-scan">
                <View style={[styles.radio, codMode === 'demo_scan_pay' && styles.radioOn]} />
                <View style={styles.modeTextWrap}>
                  <Text style={styles.modeText}>Scan & Pay</Text>
                  <Text style={styles.demoBadge} testID="confirm-payment-demo-badge">
                    Demo Payment · LOCAL DEMO ONLY
                  </Text>
                </View>
              </Pressable>
            </View>
          ) : null}

          {isCod && collectAmount && !amountPending && codMode === 'cash' ? (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: cashCollected }}
              accessibilityLabel={`Pay by cash confirmed ${collectAmount}`}
              onPress={() => {
                setCashCollected((prev) => !prev);
                setError(null);
              }}
              style={styles.checkRow}
              testID="confirm-payment-cash-collected">
              <View style={[styles.checkbox, cashCollected && styles.checkboxOn]}>
                {cashCollected ? <View style={styles.checkboxMark} /> : null}
              </View>
              <Text style={styles.checkLabel}>Cash collected · {collectAmount}</Text>
            </Pressable>
          ) : null}

          {isCod && collectAmount && !amountPending && codMode === 'demo_scan_pay' ? (
            <View style={styles.demoPanel} testID="confirm-payment-demo-panel">
              <Text style={styles.demoTitle}>Demo Payment</Text>
              <Text style={styles.channelNote}>
                No real merchant UPI ID. Showing a QR placeholder is not payment success and does not
                settle to a bank.
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Show demo QR placeholder"
                onPress={() => {
                  setDemoQrShown(true);
                  setDemoSimulated('none');
                  setError(null);
                }}
                style={({ pressed }) => [styles.demoBtn, pressed && styles.pressed]}
                testID="confirm-payment-demo-show-qr">
                <Text style={styles.demoBtnText}>
                  {demoQrShown ? 'Demo QR shown' : 'Show Demo QR'}
                </Text>
              </Pressable>
              {demoQrShown ? (
                <View style={styles.qrPlaceholder} testID="confirm-payment-demo-qr">
                  <Text style={styles.qrPlaceholderText}>DEMO QR</Text>
                  <Text style={styles.qrPlaceholderHint}>Not a real UPI payload</Text>
                </View>
              ) : null}
              <View style={styles.demoActions}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Simulate demo payment success"
                  disabled={!demoQrShown}
                  onPress={() => {
                    setDemoSimulated('success');
                    setError(null);
                  }}
                  style={({ pressed }) => [
                    styles.demoBtn,
                    styles.demoSuccess,
                    !demoQrShown && styles.btnDisabled,
                    pressed && demoQrShown && styles.pressed,
                  ]}
                  testID="confirm-payment-demo-simulate-success">
                  <Text style={styles.demoBtnText}>Simulate success</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Simulate demo payment failure"
                  disabled={!demoQrShown}
                  onPress={() => {
                    setDemoSimulated('failed');
                    setError(null);
                  }}
                  style={({ pressed }) => [
                    styles.demoBtn,
                    styles.demoFail,
                    !demoQrShown && styles.btnDisabled,
                    pressed && demoQrShown && styles.pressed,
                  ]}
                  testID="confirm-payment-demo-simulate-fail">
                  <Text style={styles.demoBtnText}>Simulate failure</Text>
                </Pressable>
              </View>
              {demoSimulated === 'success' ? (
                <Text style={styles.demoSuccessNote} testID="confirm-payment-demo-success">
                  Demo payment simulated — not bank settlement. No COD cash ledger entry yet.
                </Text>
              ) : null}
              {demoSimulated === 'failed' ? (
                <Text style={styles.warn} testID="confirm-payment-demo-failed">
                  Demo payment failed — try again or switch to cash.
                </Text>
              ) : null}
            </View>
          ) : null}

          {error ? (
            <Text accessibilityRole="alert" style={styles.warn} testID="confirm-payment-error">
              {error}
            </Text>
          ) : null}
        </ScrollView>

        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cancel payment confirmation"
            onPress={onCloseModal}
            disabled={busy}
            style={({ pressed }) => [styles.cancelBtn, pressed && styles.pressed]}
            testID="confirm-payment-cancel">
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
          <ActionButton
            label={isPrepaid ? 'Acknowledge Already Paid' : 'Confirm Payment'}
            variant="primary"
            disabled={confirmDisabled}
            loading={busy}
            onPress={() => {
              onConfirmPress();
            }}
            testID="confirm-payment-submit"
          />
        </View>
      </View>
    </View>
  );
}

export function ConfirmPaymentModal({
  visible,
  orderId,
  payment,
  collectAmount,
  amountPending = false,
  originalCollectAmount,
  prepaidReconciliationNeeded = false,
  resetKey = 0,
  busy = false,
  onCancel,
  onConfirm,
}: ConfirmPaymentModalProps) {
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
        <ConfirmPaymentForm
          key={`${orderId}-${resetKey}`}
          orderId={orderId}
          payment={payment}
          collectAmount={collectAmount}
          amountPending={amountPending}
          originalCollectAmount={originalCollectAmount}
          prepaidReconciliationNeeded={prepaidReconciliationNeeded}
          busy={busy}
          onCancel={onCancel}
          onConfirm={onConfirm}
        />
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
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
  prepaidBanner: {
    gap: space.sm,
    backgroundColor: colors.white,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: space.md,
  },
  prepaidTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.onlineTitle,
  },
  payableBlock: {
    gap: 4,
    backgroundColor: colors.white,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: space.md,
  },
  payableLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  payableValue: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.heading.size,
    color: colors.text,
  },
  modeList: {
    gap: space.sm,
  },
  modeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 48,
    borderRadius: radii.xs,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  modeRowOn: {
    borderColor: colors.primaryInk,
    backgroundColor: colors.softYellow,
  },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  radioOn: {
    borderColor: colors.primaryInk,
    backgroundColor: colors.primary,
  },
  modeTextWrap: {
    flex: 1,
    gap: 2,
  },
  modeText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  demoBadge: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.primaryInk,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 44,
    backgroundColor: colors.white,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingHorizontal: space.md,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  checkboxOn: {
    borderColor: colors.primaryInk,
    backgroundColor: colors.primary,
  },
  checkboxMark: {
    width: 10,
    height: 6,
    borderLeftWidth: 2,
    borderBottomWidth: 2,
    borderColor: colors.ink,
    transform: [{ rotate: '-45deg' }, { translateY: -1 }],
  },
  checkLabel: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  demoPanel: {
    gap: space.sm,
    backgroundColor: colors.white,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: space.md,
  },
  demoTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.primaryInk,
  },
  demoBtn: {
    minHeight: 44,
    borderRadius: radii.xs,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.softBackground,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: space.md,
  },
  demoSuccess: {
    backgroundColor: colors.softYellow,
    borderColor: colors.primaryInk,
  },
  demoFail: {
    backgroundColor: colors.white,
  },
  demoBtnText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.ink,
  },
  demoActions: {
    flexDirection: 'row',
    gap: space.sm,
  },
  qrPlaceholder: {
    minHeight: 120,
    borderRadius: radii.sm,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.softBackground,
    gap: 4,
  },
  qrPlaceholderText: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.title.size,
    color: colors.textSecondary,
  },
  qrPlaceholderHint: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
  },
  demoSuccessNote: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.onlineTitle,
  },
  btnDisabled: {
    opacity: 0.45,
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
