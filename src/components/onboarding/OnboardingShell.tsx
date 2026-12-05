import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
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

import { OnboardingProgress } from '@/components/onboarding/OnboardingProgress';
import { colors, control, fonts, layout, radii, space, typeScale } from '@/constants/theme';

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
  const bannerHeight = Math.max(Math.round(height * (compact ? 0.26 : 0.3)), 168);

  function onBack() {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace('/login');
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
          <View style={[styles.banner, { height: bannerHeight, paddingTop: insets.top }]}>
            <Image
              source={bannerImage}
              style={styles.bannerImage}
              contentFit="contain"
              contentPosition="center"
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
                accessibilityLabel="Go back"
                hitSlop={10}
                onPress={onBack}
                style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
                testID="onboarding-back">
                <Feather name="chevron-left" size={22} color={colors.text} />
              </Pressable>
            </View>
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
    backgroundColor: colors.primary,
    overflow: 'hidden',
  },
  bannerImage: {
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
    width: control.touch,
    height: control.touch,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  pressed: {
    opacity: 0.72,
  },
  sheet: {
    flexGrow: 1,
    backgroundColor: colors.background,
    marginTop: -space.xl,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    overflow: 'hidden',
  },
  form: {
    flexGrow: 1,
    paddingHorizontal: layout.pagePadding,
    paddingTop: space.sm,
    gap: space.md,
    maxWidth: layout.maxContentWidth,
    width: '100%',
    alignSelf: 'center',
  },
  heading: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.titleSm.size,
    lineHeight: typeScale.titleSm.line,
    color: colors.text,
  },
  headingCompact: {
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
  },
  subtitle: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
    marginTop: -space.sm,
  },
});
