import { router, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, control, fonts, space } from '@/constants/theme';

export const APP_SCREEN_HEADER_HEIGHT = 52;

type AppScreenHeaderProps = {
  title: string;
  onBack?: () => void;
  fallbackHref?: Href;
  showBack?: boolean;
  right?: ReactNode;
  backAccessibilityLabel?: string;
};

/**
 * Compact white inner-screen header with Android-friendly back handling.
 * Uses router.back() when history exists; otherwise replaces to fallbackHref.
 */
export function AppScreenHeader({
  title,
  onBack,
  fallbackHref = '/welcome',
  showBack = true,
  right,
  backAccessibilityLabel = 'Go back',
}: AppScreenHeaderProps) {
  const insets = useSafeAreaInsets();

  function handleBack() {
    if (onBack) {
      onBack();
      return;
    }
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace(fallbackHref);
  }

  return (
    <View style={[styles.wrap, { paddingTop: insets.top }]} testID="app-screen-header">
      <StatusBar style="dark" />
      <View style={styles.bar}>
        <View style={styles.side}>
          {showBack ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={backAccessibilityLabel}
              hitSlop={10}
              onPress={handleBack}
              style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
              testID="app-screen-header-back">
              <Text style={styles.backGlyph}>‹</Text>
            </Pressable>
          ) : (
            <View style={styles.iconButton} />
          )}
        </View>

        <View pointerEvents="none" style={styles.titleWrap}>
          <Text
            accessibilityRole="header"
            numberOfLines={1}
            style={styles.title}
            testID="app-screen-header-title">
            {title}
          </Text>
        </View>

        <View style={[styles.side, styles.sideRight]}>{right ?? <View style={styles.iconButton} />}</View>
      </View>
      <View style={styles.divider} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    backgroundColor: colors.white,
    zIndex: 20,
  },
  bar: {
    height: APP_SCREEN_HEADER_HEIGHT,
    paddingHorizontal: space.xs,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
  },
  side: {
    minWidth: control.icon,
    zIndex: 2,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  sideRight: {
    marginLeft: 'auto',
    alignItems: 'flex-end',
    flexDirection: 'row',
  },
  iconButton: {
    width: control.touch,
    height: control.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backGlyph: {
    fontFamily: fonts.medium,
    fontSize: 32,
    lineHeight: 36,
    color: colors.text,
    marginTop: -2,
  },
  titleWrap: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 56,
  },
  title: {
    fontFamily: fonts.semibold,
    fontSize: 17,
    lineHeight: 22,
    color: colors.text,
    textAlign: 'center',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  pressed: {
    opacity: 0.65,
  },
});
