import { router, useLocalSearchParams } from 'expo-router';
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

import {
  fetchDriverMe,
  sendDriverOtp,
  verifyDriverOtp,
} from '@/api/auth/driverAuthClient';
import {
  inferApprovalStatus,
  inferDutyStatus,
  mapDriverMeProfile,
  type DriverProfileSnapshot,
} from '@/api/auth/driverProfile';
import { captureContractShape } from '@/api/auth/saveContractShape';
import {
  armDriverTokenRefreshGate,
  clearDriverAuthSession,
  persistDriverSessionFromVerifyBody,
} from '@/api/auth/sessionBootstrap';
import { isLiveDriverAuthEnabled } from '@/api/mode';
import { SmsIcon, WhatsAppIcon } from '@/components/icons/ChannelIcons';
import { AppScreenHeader } from '@/components/ui/AppScreenHeader';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import type { ApprovalStatus, DutyStatus } from '@/constants/dutyDemo';
import { DEMO_OTP_CODE } from '@/constants/preview';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoSession } from '@/context/DemoSessionContext';
import { resolvePostAuthDestination } from '@/navigation/accessGuard';
import { blurTextInputs } from '@/utils/blurActiveElement';

/** Live OTP length follows customer-app convention (6). Demo keeps preview length. */
const LIVE_OTP_LENGTH = 6;
const DEMO_OTP_LENGTH = DEMO_OTP_CODE.length;
const DEFAULT_RESEND_COOLDOWN_SEC = 30;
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

function destinationFromProfile(
  profile: DriverProfileSnapshot,
  fallbackApproval: ApprovalStatus,
  fallbackDuty: DutyStatus,
): string {
  const approval = inferApprovalStatus(profile) ?? fallbackApproval;
  const duty = inferDutyStatus(profile) ?? fallbackDuty;
  return resolvePostAuthDestination({
    approvalStatus: approval,
    dutyStatus: duty,
    registrationComplete: profile.registrationComplete,
    documentsComplete: profile.documentsComplete,
  });
}

/**
 * OTP Verification — cream surface, digit boxes, SMS / WhatsApp resend.
 */
export default function OtpScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ resendIn?: string; expiresIn?: string }>();
  const { nationalNumber, session, signInWithDemoOtp, signInLiveVerified } = useDemoSession();
  const { approvalStatus, dutyStatus, applyLiveProfileStatuses } = useDemoDuty();
  const liveAuth = isLiveDriverAuthEnabled();
  const OTP_LENGTH = liveAuth ? LIVE_OTP_LENGTH : DEMO_OTP_LENGTH;
  const initialCooldown = Number(params.resendIn);
  const [digits, setDigits] = useState<string[]>(() => Array.from({ length: OTP_LENGTH }, () => ''));
  const [error, setError] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [resendNote, setResendNote] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(() =>
    Number.isFinite(initialCooldown) && initialCooldown > 0 ? Math.floor(initialCooldown) : 0,
  );
  const [lastChannel, setLastChannel] = useState<ResendChannel | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [pendingDest, setPendingDest] = useState<string | null>(null);
  const inputsRef = useRef<(OtpInputRef | null)[]>([]);
  const navigatingRef = useRef(false);
  const lastVerifyBodyRef = useRef<unknown>(null);

  const otp = digits.join('');
  const ready = otp.length === OTP_LENGTH;
  const canResend = cooldown <= 0 && !submitting && !pendingDest;

  useEffect(() => {
    if (cooldown <= 0) return;
    const tick = setInterval(() => {
      setCooldown((value) => Math.max(0, value - 1));
    }, 1000);
    return () => clearInterval(tick);
  }, [cooldown]);

  // Navigate only after signed-in session state has flushed (avoids guard races).
  useEffect(() => {
    if (!pendingDest || !session.signedIn || navigatingRef.current) return;
    navigatingRef.current = true;
    blurTextInputs(inputsRef.current);
    router.replace(pendingDest as '/basic-details');
    const timer = setTimeout(() => {
      navigatingRef.current = false;
      setSubmitting(false);
      setPendingDest(null);
    }, 400);
    return () => clearTimeout(timer);
  }, [pendingDest, session.signedIn]);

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
    setProfileError(null);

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

  async function onResend(channel: ResendChannel) {
    if (!canResend) return;
    setError(null);
    setProfileError(null);
    setDigits(Array.from({ length: OTP_LENGTH }, () => ''));
    setLastChannel(channel);

    if (liveAuth) {
      const result = await sendDriverOtp(nationalNumber);
      if (!result.ok) {
        setError(result.message ?? 'Unable to resend OTP.');
        return;
      }
      const wait = result.data?.resendAvailableInSeconds ?? DEFAULT_RESEND_COOLDOWN_SEC;
      setCooldown(wait);
      setResendNote(`OTP resent to ${formatDisplayPhone(nationalNumber)}.`);
      requestAnimationFrame(() => inputsRef.current[0]?.focus());
      return;
    }

    setCooldown(DEFAULT_RESEND_COOLDOWN_SEC);
    setResendNote(
      channel === 'sms'
        ? `OTP resent by SMS to ${formatDisplayPhone(nationalNumber)}.`
        : `OTP sent on WhatsApp to ${formatDisplayPhone(nationalNumber)}.`,
    );
    requestAnimationFrame(() => inputsRef.current[0]?.focus());
  }

  function applyProfileAndNavigate(profile: DriverProfileSnapshot, phone: string) {
    const inferredApproval = inferApprovalStatus(profile);
    const inferredDuty = inferDutyStatus(profile);
    applyLiveProfileStatuses({
      approvalStatus: inferredApproval,
      dutyStatus: inferredDuty,
    });
    const dest = destinationFromProfile(profile, 'unregistered', 'checked_out');
    signInLiveVerified(phone || profile.mobile || nationalNumber);
    setPendingDest(dest);

    // Navigate immediately — basic-details / approval do not require waiting on /me.
    // pendingDest effect remains as a safety net if this replace is interrupted.
    if (!navigatingRef.current) {
      navigatingRef.current = true;
      blurTextInputs(inputsRef.current);
      router.replace(dest as '/basic-details');
      setTimeout(() => {
        navigatingRef.current = false;
        setSubmitting(false);
        setPendingDest(null);
      }, 500);
    }
  }

  async function completeLiveLogin(verifyBody: unknown) {
    const verifyProfile = mapDriverMeProfile(verifyBody);
    captureContractShape({
      endpoint: 'POST /api/driver/v1/auth/verify-otp',
      httpStatus: 200,
      success: true,
      body: verifyBody,
      notes: [
        `driverId=${verifyProfile.driverId ?? 'none'}`,
        `approvalStatus=${verifyProfile.approvalStatus ?? 'none'}`,
        `dutyStatus=${verifyProfile.dutyStatus ?? 'none'}`,
      ],
    });

    await armDriverTokenRefreshGate(true);

    // Navigate from confirmed verify.driver first (do not block on /me).
    if (verifyProfile.driverId || verifyProfile.approvalStatus) {
      setProfileError(null);
      applyProfileAndNavigate(verifyProfile, nationalNumber);
    }

    // Best-effort enrich; only re-route if /me returns a clearer status.
    try {
      const me = await fetchDriverMe();
      captureContractShape({
        endpoint: 'GET /api/driver/v1/me',
        httpStatus: me.status,
        success: me.ok,
        body: me.body,
        notes: ['post-verify'],
      });
      if (!me.ok) {
        if (!(verifyProfile.driverId || verifyProfile.approvalStatus)) {
          setSubmitting(false);
          setProfileError(
            me.message ??
              'Signed in, but driver profile could not be loaded. Tap Retry profile.',
          );
        }
        return;
      }
      let profile = mapDriverMeProfile(me.body);
      if (!profile.driverId && verifyProfile.driverId) {
        profile = { ...profile, driverId: verifyProfile.driverId };
      }
      if (!profile.approvalStatus && verifyProfile.approvalStatus) {
        profile = { ...profile, approvalStatus: verifyProfile.approvalStatus };
      }
      if (!profile.dutyStatus && verifyProfile.dutyStatus) {
        profile = { ...profile, dutyStatus: verifyProfile.dutyStatus };
      }
      const nextDest = destinationFromProfile(profile, 'unregistered', 'checked_out');
      const currentDest = destinationFromProfile(verifyProfile, 'unregistered', 'checked_out');
      if (nextDest !== currentDest) {
        applyLiveProfileStatuses({
          approvalStatus: inferApprovalStatus(profile),
          dutyStatus: inferDutyStatus(profile),
        });
        router.replace(nextDest as '/basic-details');
      }
    } catch {
      if (!(verifyProfile.driverId || verifyProfile.approvalStatus)) {
        setSubmitting(false);
        setProfileError('Signed in, but driver profile could not be loaded. Tap Retry profile.');
      }
    }
  }

  async function onRetryProfile() {
    if (submitting || navigatingRef.current) return;
    setSubmitting(true);
    setProfileError(null);
    const me = await fetchDriverMe();
    captureContractShape({
      endpoint: 'GET /api/driver/v1/me',
      httpStatus: me.status,
      success: me.ok,
      body: me.body,
      notes: ['retry-profile'],
    });
    if (me.ok) {
      applyProfileAndNavigate(mapDriverMeProfile(me.body), nationalNumber);
      return;
    }
    if (lastVerifyBodyRef.current) {
      const verifyProfile = mapDriverMeProfile(lastVerifyBodyRef.current);
      if (verifyProfile.driverId || verifyProfile.approvalStatus) {
        applyProfileAndNavigate(verifyProfile, nationalNumber);
        return;
      }
    }
    setSubmitting(false);
    setProfileError(me.message ?? 'Unable to load driver profile.');
  }

  async function onContinue() {
    if (submitting || navigatingRef.current || pendingDest) return;

    setSubmitting(true);
    setError(null);
    setProfileError(null);

    if (liveAuth) {
      if (!ready) {
        setError(`Enter the ${OTP_LENGTH}-digit OTP.`);
        setSubmitting(false);
        return;
      }
      const verified = await verifyDriverOtp(nationalNumber, otp);
      captureContractShape({
        endpoint: 'POST /api/driver/v1/auth/verify-otp',
        httpStatus: verified.status,
        success: verified.ok,
        body: verified.body,
        notes: ['manual OTP entry'],
      });
      if (!verified.ok) {
        // Do not surface success-looking Message ("Verified") as a stuck state without tokens.
        setError(
          verified.errorCode
            ? `${verified.message ?? 'OTP verification failed.'} (${verified.errorCode})`
            : (verified.message ?? 'OTP verification failed.'),
        );
        setSubmitting(false);
        return;
      }

      const persisted = await persistDriverSessionFromVerifyBody(verified.body);
      if (!persisted.ok) {
        await clearDriverAuthSession();
        setError(persisted.message);
        setSubmitting(false);
        return;
      }

      lastVerifyBodyRef.current = verified.body;
      try {
        await completeLiveLogin(verified.body);
      } catch {
        setSubmitting(false);
        setProfileError('Unable to finish login. Tap Retry profile.');
      }
      return;
    }

    const code = ready ? otp : DEMO_OTP_CODE;
    const result = signInWithDemoOtp(code);
    if (!result.ok) {
      setError(result.message);
      setSubmitting(false);
      return;
    }

    setPendingDest(resolvePostAuthDestination({ approvalStatus, dutyStatus }));
  }

  const continueLabel = pendingDest
    ? 'Opening…'
    : submitting
      ? 'Checking profile…'
      : 'Continue';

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
                editable={!submitting && !pendingDest}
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
          ) : profileError ? (
            <Text accessibilityRole="alert" style={styles.profileWarn}>
              {profileError}
            </Text>
          ) : resendNote ? (
            <Text accessibilityLiveRegion="polite" style={styles.resendNote}>
              {resendNote}
            </Text>
          ) : (
            <Text style={styles.helper}>Enter the {OTP_LENGTH}-digit code from SMS or WhatsApp.</Text>
          )}

          {profileError && !pendingDest ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Retry loading driver profile"
              onPress={() => {
                void onRetryProfile();
              }}
              style={({ pressed }) => [styles.retryLink, pressed && styles.pressed]}
              testID="otp-retry-profile">
              <Text style={styles.retryLinkText}>Retry profile</Text>
            </Pressable>
          ) : null}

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
                onPress={() => {
                  void onResend('sms');
                }}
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
                onPress={() => {
                  void onResend('whatsapp');
                }}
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
            label={continueLabel}
            onPress={() => {
              void onContinue();
            }}
            loading={submitting || !!pendingDest}
            disabled={!!pendingDest}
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
    paddingTop: space.xl,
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
    fontSize: typeScale.title.size,
    lineHeight: typeScale.title.line,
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
  profileWarn: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  retryLink: {
    alignSelf: 'flex-start',
  },
  retryLinkText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.primaryInk,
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
