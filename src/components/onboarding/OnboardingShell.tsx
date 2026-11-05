import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OnboardingProgress } from '@/components/onboarding/OnboardingProgress';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';

/** Same hero art as the mobile number (login) screen. */
const bannerImage = require('@/assets/images/onboarding/login-hero.png');

type OnboardingShellProps = {
  step: number;
  title: string;
  subtitle?: string;
  children: ReactNode;
};

/**
 * Shared signup shell — login-style cover hero + cream form surface.
 */
export function OnboardingShell({ step, title, subtitle, children }: OnboardingShellProps) {
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const compact = width < 360;
  const bannerHeight = Math.max(Math.round(height * (compact ? 0.28 : 0.32)), 180);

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
          <View style={[styles.banner, { height: bannerHeight, paddingTop: insets.top }]}>
            <Image
              source={bannerImage}
              style={styles.bannerImage}
              contentFit="cover"
              contentPosition={{ top: '12%', left: '50%' }}
              accessible={false}
              importantForAccessibility="no"
            />
            <LinearGradient
              colors={['rgba(11,18,32,0.18)', 'rgba(11,18,32,0.04)', 'rgba(251,246,235,0.97)']}
              locations={[0, 0.5, 1]}
              style={StyleSheet.absoluteFill}
            />
          </View>

          <View style={styles.sheet}>
            <OnboardingProgress step={step} />
            <View
              style={[
                styles.form,
                { paddingBottom: Math.max(insets.bottom, space.xl) + space.md },
              ]}>
              <Text
                accessibilityRole="header"
                maxFontSizeMultiplier={1.2}
                style={[styles.heading, compact && styles.headingCompact]}>
                {title}
              </Text>
              {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
              {children}
            </View>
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
  banner: {
    width: '100%',
    backgroundColor: colors.ink,
    overflow: 'hidden',
  },
  bannerImage: {
    ...StyleSheet.absoluteFill,
    width: '100%',
    height: '100%',
  },
  sheet: {
    flexGrow: 1,
    backgroundColor: colors.cream,
    marginTop: -space.xl,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    overflow: 'hidden',
  },
  form: {
    flexGrow: 1,
    paddingHorizontal: space.xl,
    paddingTop: space.sm,
    gap: space.lg,
  },
  heading: {
    fontFamily: fonts.extrabold,
    fontSize: 24,
    lineHeight: 30,
    color: colors.text,
    letterSpacing: -0.4,
  },
  headingCompact: {
    fontSize: 22,
    lineHeight: 28,
  },
  subtitle: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
    marginTop: -space.sm,
  },
});
