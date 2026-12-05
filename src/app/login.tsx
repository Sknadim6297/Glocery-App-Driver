import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { sendDriverOtp } from '@/api/auth/driverAuthClient';
import { isLiveDriverAuthEnabled } from '@/api/mode';
import { FormInput } from '@/components/ui/FormInput';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { colors, fonts, layout, radii, space, typeScale } from '@/constants/theme';
import { useDemoSession } from '@/context/DemoSessionContext';
import { blurActiveElement } from '@/utils/blurActiveElement';
import { getIndiaMobileError, isValidIndiaMobile, sanitizeIndiaMobile } from '@/utils/phoneValidation';

const heroImage = require('@/assets/images/onboarding/login-hero.png');

/**
 * Driver Login — full-bleed cover hero + cream form sheet, mobile → OTP.
 */
export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const compact = width < 360;
  const { nationalNumber, setNationalNumber } = useDemoSession();
  const [touched, setTouched] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const navigatingRef = useRef(false);
  const liveAuth = isLiveDriverAuthEnabled();

  const ready = isValidIndiaMobile(nationalNumber);
  const error = submitError ?? (touched ? getIndiaMobileError(nationalNumber) : null);
  const heroHeight = Math.max(Math.round(height * (compact ? 0.42 : 0.46)), 240);

  function goWelcome() {
    blurActiveElement();
    router.replace('/welcome');
  }

  function onChangeMobile(next: string) {
    setSubmitError(null);
    setNationalNumber(sanitizeIndiaMobile(next));
  }

  async function onSendOtp() {
    if (navigatingRef.current || submitting) return;

    setTouched(true);
    setSubmitError(null);
    if (!isValidIndiaMobile(nationalNumber)) return;

    if (liveAuth) {
      setSubmitting(true);
      const result = await sendDriverOtp(nationalNumber);
      setSubmitting(false);
      if (!result.ok) {
        setSubmitError(result.message ?? 'Unable to send OTP. Please try again.');
        return;
      }
      navigatingRef.current = true;
      blurActiveElement();
      router.push({
        pathname: '/otp',
        params: {
          resendIn: String(result.data?.resendAvailableInSeconds ?? 30),
          expiresIn: String(result.data?.otpExpiresInSeconds ?? 300),
        },
      });
      setTimeout(() => {
        navigatingRef.current = false;
      }, 600);
      return;
    }

    navigatingRef.current = true;
    blurActiveElement();
    router.push('/otp');
    setTimeout(() => {
      navigatingRef.current = false;
    }, 600);
  }

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          bounces={false}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}>
          <View style={[styles.hero, { height: heroHeight }]}>
            <Image
              source={heroImage}
              style={styles.heroImage}
              contentFit="contain"
              contentPosition="center"
              priority="high"
              loading="eager"
              accessible={false}
              importantForAccessibility="no"
            />
            <LinearGradient
              colors={['rgba(255,214,51,0.15)', 'rgba(255,214,51,0.05)', 'rgba(248,249,246,0.98)']}
              locations={[0, 0.55, 1]}
              style={StyleSheet.absoluteFill}
            />
            <View style={[styles.backWrap, { top: insets.top + space.sm }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back to welcome"
                hitSlop={10}
                onPress={goWelcome}
                style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
                testID="login-back">
                <Feather name="chevron-left" size={22} color={colors.text} />
              </Pressable>
            </View>
          </View>

          <View
            style={[
              styles.sheet,
              { paddingBottom: Math.max(insets.bottom, space.xl) + space.md },
            ]}>
            <Text style={styles.eyebrow}>Sign in</Text>
            <Text
              accessibilityRole="header"
              numberOfLines={2}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
              maxFontSizeMultiplier={1.15}
              style={[styles.title, compact && styles.titleCompact]}>
              Mobile number
            </Text>
            <Text
              numberOfLines={2}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
              style={styles.supporting}>
              Enter your 10-digit mobile number to continue
            </Text>

            <FormInput
              label="Mobile number"
              value={nationalNumber}
              onChangeText={onChangeMobile}
              onBlur={() => setTouched(true)}
              keyboardType="number-pad"
              textContentType="telephoneNumber"
              autoComplete="tel"
              maxLength={10}
              placeholder="10-digit mobile number"
              returnKeyType="done"
              onSubmitEditing={() => {
                void onSendOtp();
              }}
              error={error}
              testID="login-mobile-input"
              left={<Text style={styles.codeText}>+91</Text>}
            />

            <PrimaryButton
              label="Send OTP"
              onPress={() => {
                void onSendOtp();
              }}
              disabled={!ready}
              loading={submitting}
              accessibilityLabel="Send OTP"
              testID="login-get-otp"
            />
          </View>
        </ScrollView>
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
  scrollContent: {
    flexGrow: 1,
  },
  hero: {
    width: '100%',
    backgroundColor: colors.primary,
    overflow: 'hidden',
  },
  heroImage: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
  },
  backWrap: {
    position: 'absolute',
    left: space.md,
    zIndex: 2,
  },
  backButton: {
    width: layout.touchTarget,
    height: layout.touchTarget,
    borderRadius: layout.touchTarget / 2,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheet: {
    flexGrow: 1,
    backgroundColor: colors.cream,
    marginTop: -space.xl,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    paddingHorizontal: space.xl,
    paddingTop: space.xl,
    gap: space.md,
  },
  eyebrow: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.primaryInk,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: typeScale.title.size,
    lineHeight: typeScale.title.line,
    color: colors.text,
    letterSpacing: -0.3,
  },
  titleCompact: {
    fontSize: typeScale.titleSm.size,
    lineHeight: typeScale.titleSm.line,
  },
  supporting: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
    marginBottom: space.sm,
  },
  codeText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.text,
  },
  pressed: {
    opacity: 0.88,
  },
});
