import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { DemoPaymentType } from '@/constants/dashboardDemo';
import { UI_PREVIEW_MODE } from '@/constants/preview';
import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';
import {
  DELIVERY_OTP_LENGTH,
  deliveryOtpErrorMessage,
  issueDeliveryOtp,
  normalizeDeliveryOtpInput,
  verifyDeliveryOtp,
  type DeliveryOtpSession,
} from '@/orders/deliveryOtp';

/** UI-only for now: do not block Verify & Complete on OTP/cash checks. */
const SKIP_DELIVERY_OTP_VALIDATION = UI_PREVIEW_MODE;

type OtpInputRef = ComponentRef<typeof TextInput>;

type CompleteDeliveryModalProps = {
  visible: boolean;
  orderId: string;
  payment: DemoPaymentType;
  collectAmount?: string;
  /** Kept for call-site compatibility; not shown in the minimal sheet. */
  dropoff?: string;
  customerName?: string;
  /** Bump to reset form + re-issue OTP session when reopening. */
  resetKey?: number;
  onCancel: () => void;
  onConfirm: (result: {
    cashCollectedConfirmed: boolean;
    deliveryOtpVerified: boolean;
    deliveryOtpOrderId: string;
  }) => void;
};

function VerifyDeliveryForm({
  orderId,
  payment,
  collectAmount,
  onCancel,
  onConfirm,
}: Omit<CompleteDeliveryModalProps, 'visible' | 'resetKey'>) {
  const insets = useSafeAreaInsets();
  const [cashCollected, setCashCollected] = useState(false);
  const [code, setCode] = useState('');
  const [otpError, setOtpError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [focused, setFocused] = useState(false);
  const [session, setSession] = useState<DeliveryOtpSession>(() =>
    issueDeliveryOtp({ orderId }),
  );
  const inputRef = useRef<OtpInputRef | null>(null);
  const keyboardOpenRef = useRef(false);

  const isCod = payment === 'COD';
  const codBlocked = !SKIP_DELIVERY_OTP_VALIDATION && isCod && !collectAmount;
  const digits = Array.from({ length: DELIVERY_OTP_LENGTH }, (_, i) => code[i] ?? '');

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const onShow = Keyboard.addListener(showEvent, () => {
      keyboardOpenRef.current = true;
    });
    const onHide = Keyboard.addListener(hideEvent, () => {
      keyboardOpenRef.current = false;
    });
    return () => {
      onShow.remove();
      onHide.remove();
      Keyboard.dismiss();
    };
  }, []);

  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus(), 280);
    return () => clearTimeout(t);
  }, []);

  function dismissKeyboardOnly() {
    inputRef.current?.blur();
    Keyboard.dismiss();
    setFocused(false);
  }

  function onCloseModal() {
    dismissKeyboardOnly();
    onCancel();
  }

  function onChangeCode(raw: string) {
    const next = normalizeDeliveryOtpInput(raw);
    setCode(next);
    setOtpError(null);
    if (next.length >= DELIVERY_OTP_LENGTH) {
      dismissKeyboardOnly();
    }
  }

  function onVerify() {
    if (submitting || codBlocked) return;
    dismissKeyboardOnly();

    if (!SKIP_DELIVERY_OTP_VALIDATION && isCod && collectAmount && !cashCollected) {
      setOtpError('Confirm cash collected before completing a COD delivery.');
      return;
    }

    setSubmitting(true);

    if (SKIP_DELIVERY_OTP_VALIDATION) {
      onConfirm({
        cashCollectedConfirmed: isCod ? true : false,
        deliveryOtpVerified: true,
        deliveryOtpOrderId: orderId,
      });
      setSubmitting(false);
      return;
    }

    const verified = verifyDeliveryOtp({
      session,
      orderId,
      code,
    });

    if (!verified.ok) {
      if (verified.session) setSession(verified.session);
      setOtpError(deliveryOtpErrorMessage(verified.reason));
      setSubmitting(false);
      return;
    }

    setSession(verified.session);
    onConfirm({
      cashCollectedConfirmed: isCod ? cashCollected : false,
      deliveryOtpVerified: true,
      deliveryOtpOrderId: orderId,
    });
    setSubmitting(false);
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={0}>
      <View
        style={[styles.backdrop, { paddingBottom: Math.max(insets.bottom, space.sm) }]}
        testID="verify-delivery-backdrop">
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => {
            if (keyboardOpenRef.current) {
              dismissKeyboardOnly();
              return;
            }
            onCloseModal();
          }}
          accessibilityLabel="Dismiss keyboard or close"
        />

        <View style={styles.sheet} accessibilityRole="alert" testID="complete-delivery-confirmation">
          <View style={styles.content}>
            <View style={styles.sheetHeader}>
              <Text style={styles.title}>Verify Delivery</Text>
              {focused ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Done editing delivery code"
                  onPress={dismissKeyboardOnly}
                  hitSlop={8}
                  style={({ pressed }) => [styles.doneChip, pressed && styles.pressed]}
                  testID="verify-otp-done">
                  <Text style={styles.doneChipText}>Done</Text>
                </Pressable>
              ) : null}
            </View>

            <Text style={styles.orderId} testID="verify-order-id">
              #{orderId}
            </Text>

            {codBlocked ? (
              <Text style={styles.warn} testID="complete-cod-missing">
                COD amount missing — cannot complete.
              </Text>
            ) : null}

            {isCod && collectAmount ? (
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: cashCollected }}
                accessibilityLabel={`Cash collected ${collectAmount}`}
                onPress={() => {
                  setCashCollected((prev) => !prev);
                  setOtpError(null);
                }}
                style={styles.checkRow}
                testID="complete-cash-collected">
                <View style={[styles.checkbox, cashCollected && styles.checkboxOn]}>
                  {cashCollected ? <View style={styles.checkboxMark} /> : null}
                </View>
                <Text style={styles.checkLabel}>Cash collected · {collectAmount}</Text>
              </Pressable>
            ) : null}

            {/*
              One real TextInput owns the value. Boxes are display-only.
              Multiple TextInputs + maxLength=6 on box 0 caused the 2nd digit
              to appear twice on Android (append on box 0 + write on box 1).
            */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Enter delivery code"
              onPress={() => inputRef.current?.focus()}
              style={styles.otpRow}
              testID="verify-otp-row">
              {digits.map((digit, index) => (
                <View
                  key={`otp-slot-${index}`}
                  style={[
                    styles.otpBox,
                    digit ? styles.otpBoxFilled : null,
                    focused && index === Math.min(code.length, DELIVERY_OTP_LENGTH - 1)
                      ? styles.otpBoxFocused
                      : null,
                    otpError ? styles.otpBoxError : null,
                  ]}
                  testID={`verify-otp-${index}`}>
                  <Text style={styles.otpDigit}>{digit}</Text>
                </View>
              ))}
              <TextInput
                ref={inputRef}
                value={code}
                onChangeText={onChangeCode}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                keyboardType="number-pad"
                maxLength={DELIVERY_OTP_LENGTH}
                textContentType="oneTimeCode"
                autoComplete="one-time-code"
                caretHidden
                style={styles.hiddenInput}
                accessibilityLabel="Delivery code"
                testID="verify-otp-input"
              />
            </Pressable>

            {otpError ? (
              <Text accessibilityRole="alert" style={styles.warn} testID="verify-otp-error">
                {otpError}
              </Text>
            ) : null}
          </View>

          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel verify delivery"
              onPress={onCloseModal}
              disabled={submitting}
              style={({ pressed }) => [styles.btn, styles.btnGhost, pressed && styles.pressed]}
              testID="complete-cancel">
              <Text style={styles.btnGhostText}>Cancel</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Verify and complete delivery"
              disabled={codBlocked || submitting}
              onPress={onVerify}
              style={({ pressed }) => [
                styles.btn,
                styles.btnPrimary,
                (codBlocked || submitting) && styles.btnDisabled,
                pressed && !codBlocked && !submitting && styles.pressed,
              ]}
              testID="complete-confirm">
              <Text style={styles.btnPrimaryText}>
                {submitting ? 'Verifying…' : 'Verify & Complete'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

export function CompleteDeliveryModal({
  visible,
  orderId,
  payment,
  collectAmount,
  resetKey = 0,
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

    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const onShow = Keyboard.addListener(showEvent, () => {
      keyboardOpenRef.current = true;
    });
    const onHide = Keyboard.addListener(hideEvent, () => {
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
        <VerifyDeliveryForm
          key={`${orderId}-${resetKey}`}
          orderId={orderId}
          payment={payment}
          collectAmount={collectAmount}
          onCancel={onCancel}
          onConfirm={onConfirm}
        />
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: {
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
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  title: {
    flex: 1,
    fontFamily: fonts.extrabold,
    fontSize: typeScale.title.size,
    lineHeight: typeScale.title.line,
    color: colors.text,
  },
  doneChip: {
    minHeight: 36,
    paddingHorizontal: space.md,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneChipText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.primaryInk,
  },
  orderId: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.text,
  },
  warn: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.danger,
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
  otpRow: {
    position: 'relative',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  otpBox: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 40,
    minHeight: 52,
    maxWidth: 56,
    borderRadius: radii.xs,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpBoxFilled: {
    borderColor: colors.primaryInk,
    backgroundColor: colors.softYellow,
  },
  otpBoxFocused: {
    borderColor: colors.primaryInk,
    borderWidth: 2,
    backgroundColor: colors.white,
  },
  otpBoxError: {
    borderColor: colors.danger,
  },
  otpDigit: {
    fontFamily: fonts.extrabold,
    fontSize: 22,
    color: colors.text,
  },
  hiddenInput: {
    ...StyleSheet.absoluteFill,
    opacity: 0.02,
    color: 'transparent',
  },
  actions: {
    flexDirection: 'row',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    paddingBottom: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSubtle,
    backgroundColor: colors.cream,
  },
  btn: {
    flex: 1,
    minHeight: 48,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.sm,
  },
  btnGhost: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  btnGhostText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  btnPrimary: {
    backgroundColor: colors.primary,
  },
  btnDisabled: {
    opacity: 0.45,
  },
  btnPrimaryText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.ink,
  },
  pressed: {
    opacity: 0.88,
  },
});
