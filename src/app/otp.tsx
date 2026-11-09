import { router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SmsIcon, WhatsAppIcon } from '@/components/icons/ChannelIcons';
import { AppScreenHeader } from '@/components/ui/AppScreenHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { DEMO_OTP_CODE } from '@/constants/preview';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoSession } from '@/context/DemoSessionContext';
import { resolvePostAuthDestination } from '@/navigation/accessGuard';
import { blurTextInputs } from '@/utils/blurActiveElement';

const OTP_LENGTH = DEMO_OTP_CODE.length;
const RESEND_COOLDOWN_SEC = 30;
type OtpInputRef = ComponentRef<typeof TextInput>;
type ResendChannel = 'sms' | 'whatsapp';

function formatDisplayPhone(nationalNumber: string): string {
  const digits = nationalNumber.replace(/\D/g, '');
  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  if (digits.length > 0) {
    return `+91 ${digits}`;
  }
  return '+91 ··········';
}

/**
 * OTP Verification — cream surface, digit boxes, SMS / WhatsApp resend.
 */
export default function OtpScreen() {
  const insets = useSafeAreaInsets();
  const { nationalNumber, signInWithDemoOtp } = useDemoSession();
  const { approvalStatus, dutyStatus } = useDemoDuty();
  const [digits, setDigits] = useState<string[]>(() => Array.from({ length: OTP_LENGTH }, () => ''));
  const [error, setError] = useState<string | null>(null);
  const [resendNote, setResendNote] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [lastChannel, setLastChannel] = useState<ResendChannel | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const inputsRef = useRef<(OtpInputRef | null)[]>([]);
  const navigatingRef = useRef(false);

  const otp = digits.join('');
  const ready = otp.length === OTP_LENGTH;
  const canResend = cooldown <= 0 && !submitting;

  useEffect(() => {
    if (cooldown <= 0) return;
    const tick = setInterval(() => {
      setCooldown((value) => Math.max(0, value - 1));
    }, 1000);
    return () => clearInterval(tick);
  }, [cooldown]);

  function goLogin() {
    blurTextInputs(inputsRef.current);
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/login');
  }

  function updateDigit(index: number, value: string) {
    const cleaned = value.replace(/\D/g, '');
    setError(null);

    if (cleaned.length > 1) {
      const next = Array.from({ length: OTP_LENGTH }, () => '');
      cleaned
        .slice(0, OTP_LENGTH)
        .split('')
        .forEach((char, offset) => {
          next[offset] = char;
        });
      setDigits(next);
      const focusAt = Math.min(cleaned.length, OTP_LENGTH) - 1;
      inputsRef.current[Math.max(focusAt, 0)]?.focus();
      return;
    }

    setDigits((prev) => {
      const next = [...prev];
      next[index] = cleaned.slice(-1);
      return next;
    });

    if (cleaned && index < OTP_LENGTH - 1) {
      requestAnimationFrame(() => inputsRef.current[index + 1]?.focus());
    }
  }

  function onKeyPress(index: number, key: string) {
    if (key !== 'Backspace' || digits[index] || index === 0) return;
    setDigits((prev) => {
      const next = [...prev];
      next[index - 1] = '';
      return next;
    });
    inputsRef.current[index - 1]?.focus();
  }

  function onResend(channel: ResendChannel) {
    if (!canResend) return;
    setError(null);
    setDigits(Array.from({ length: OTP_LENGTH }, () => ''));
    setLastChannel(channel);
    setCooldown(RESEND_COOLDOWN_SEC);
    setResendNote(
      channel === 'sms'
        ? `OTP resent by SMS to ${formatDisplayPhone(nationalNumber)}.`
        : `OTP sent on WhatsApp to ${formatDisplayPhone(nationalNumber)}.`,
    );
    requestAnimationFrame(() => inputsRef.current[0]?.focus());
  }

  function onContinue() {
    if (submitting || navigatingRef.current) return;

    const code = ready ? otp : DEMO_OTP_CODE;
    setSubmitting(true);
    setError(null);

    const result = signInWithDemoOtp(code);
    if (!result.ok) {
      setError(result.message);
      setSubmitting(false);
      return;
    }

    navigatingRef.current = true;
    blurTextInputs(inputsRef.current);
    const dest = resolvePostAuthDestination({ approvalStatus, dutyStatus });
    router.replace(dest as '/basic-details');
    setTimeout(() => {
      navigatingRef.current = false;
      setSubmitting(false);
    }, 500);
  }

  return (
    <View style={styles.screen}>
      <AppScreenHeader
        title="OTP Verification"
        onBack={goLogin}
        fallbackHref="/login"
        backAccessibilityLabel="Back to login"
      />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.body, { paddingBottom: Math.max(insets.bottom, space.xl) }]}>
          <Text style={styles.hint}>We sent a verification code to</Text>
          <Text style={styles.phone}>{formatDisplayPhone(nationalNumber)}</Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Change mobile number"
            onPress={goLogin}
            style={({ pressed }) => [styles.changeLink, pressed && styles.pressed]}
            testID="otp-change-number">
            <Text style={styles.changeLinkText}>Change number</Text>
          </Pressable>

          <View style={styles.otpRow}>
            {digits.map((digit, index) => (
              <TextInput
                key={`otp-${index}`}
                ref={(node) => {
                  inputsRef.current[index] = node;
                }}
                value={digit}
                onChangeText={(value) => updateDigit(index, value)}
                onKeyPress={({ nativeEvent }) => onKeyPress(index, nativeEvent.key)}
                keyboardType="number-pad"
                maxLength={index === 0 ? OTP_LENGTH : 1}
                selectTextOnFocus
                textContentType={index === 0 ? 'oneTimeCode' : undefined}
                style={[
                  styles.otpBox,
                  digit ? styles.otpBoxFilled : null,
                  error ? styles.otpBoxError : null,
                ]}
                placeholder=""
                testID={index === 0 ? 'otp-input' : `otp-input-${index}`}
              />
            ))}
          </View>

          {error ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
          ) : resendNote ? (
            <Text accessibilityLiveRegion="polite" style={styles.resendNote}>
              {resendNote}
            </Text>
          ) : (
            <Text style={styles.helper}>Enter the {OTP_LENGTH}-digit code from SMS or WhatsApp.</Text>
          )}

          <View style={styles.resendBlock}>
            <Text style={styles.resendTitle}>
              {cooldown > 0 ? `Resend available in ${cooldown}s` : 'Didn’t get the code?'}
            </Text>
            <View style={styles.resendStack}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Resend OTP by SMS"
                accessibilityState={{ disabled: !canResend }}
                disabled={!canResend}
                onPress={() => onResend('sms')}
                style={({ pressed }) => [
                  styles.resendBtn,
                  lastChannel === 'sms' && styles.resendBtnActive,
                  !canResend && styles.resendBtnDisabled,
                  pressed && canResend && styles.pressed,
                ]}
                testID="otp-resend-sms">
                <SmsIcon color={canResend ? colors.ink : colors.textSecondary} size={16} />
                <Text style={[styles.resendBtnText, !canResend && styles.resendBtnTextDisabled]}>
                  Resend SMS
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Send OTP on WhatsApp"
                accessibilityState={{ disabled: !canResend }}
                disabled={!canResend}
                onPress={() => onResend('whatsapp')}
                style={({ pressed }) => [
                  styles.resendBtn,
                  styles.resendWhatsApp,
                  lastChannel === 'whatsapp' && styles.resendBtnActiveWa,
                  !canResend && styles.resendBtnDisabled,
                  pressed && canResend && styles.pressed,
                ]}
                testID="otp-resend-whatsapp">
                <WhatsAppIcon color="#FFFFFF" size={16} />
                <Text style={styles.resendWhatsAppText}>WhatsApp</Text>
              </Pressable>
            </View>
          </View>

          <PrimaryButton
            label="Continue"
            onPress={onContinue}
            loading={submitting}
            accessibilityLabel="Continue"
            testID="otp-verify"
          />
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.cream,
  },
  flex: {
    flex: 1,
  },
  body: {
    flex: 1,
    paddingHorizontal: space.xl,
    paddingTop: space.xxl,
    gap: space.md,
  },
  hint: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
  },
  phone: {
    fontFamily: fonts.bold,
    fontSize: 24,
    lineHeight: 30,
    color: colors.text,
    marginTop: -space.sm,
  },
  changeLink: {
    alignSelf: 'flex-start',
    marginTop: -space.xs,
    marginBottom: space.sm,
  },
  changeLinkText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.primaryInk,
  },
  otpRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  otpBox: {
    flex: 1,
    minHeight: 56,
    maxWidth: 56,
    borderRadius: radii.sm,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.border,
    textAlign: 'center',
    fontFamily: fonts.bold,
    fontSize: 22,
    lineHeight: 28,
    color: colors.text,
    paddingVertical: space.md,
  },
  otpBoxFilled: {
    borderColor: colors.primaryDark,
    backgroundColor: colors.softYellow,
  },
  otpBoxError: {
    borderColor: colors.danger,
  },
  error: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.danger,
  },
  helper: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  resendNote: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.onlineTitle,
  },
  resendBlock: {
    gap: space.xs,
    marginTop: space.xs,
  },
  resendTitle: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  resendStack: {
    gap: space.sm,
    alignItems: 'flex-start',
  },
  resendBtn: {
    alignSelf: 'flex-start',
    minHeight: 34,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: 6,
  },
  resendBtnActive: {
    borderColor: colors.primaryDark,
    backgroundColor: colors.softYellow,
  },
  resendWhatsApp: {
    backgroundColor: '#25D366',
    borderColor: '#1EBE57',
  },
  resendBtnActiveWa: {
    borderColor: '#148F3F',
  },
  resendBtnDisabled: {
    opacity: 0.55,
  },
  resendBtnText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.text,
  },
  resendBtnTextDisabled: {
    color: colors.textSecondary,
  },
  resendWhatsAppText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.white,
  },
  pressed: {
    opacity: 0.75,
  },
});
