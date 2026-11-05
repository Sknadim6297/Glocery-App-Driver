import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, control, fonts, radii, space, typeScale } from '@/constants/theme';
import { useDriverDrawer } from '@/context/DriverDrawerContext';

export const DRIVER_SCREEN_HEADER_HEIGHT = 52;

type DriverScreenHeaderProps = {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  showNotifications?: boolean;
  onNotificationsPress?: () => void;
};

/**
 * Authenticated driver header — hamburger opens sidebar. No brand logo.
 */
export function DriverScreenHeader({
  title,
  subtitle,
  right,
  showNotifications = false,
  onNotificationsPress,
}: DriverScreenHeaderProps) {
  const insets = useSafeAreaInsets();
  const { openDrawer } = useDriverDrawer();

  return (
    <View style={[styles.wrap, { paddingTop: insets.top }]} testID="driver-screen-header">
      <StatusBar style="dark" />
      <View style={[styles.bar, subtitle ? styles.barWithSubtitle : null]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open menu"
          hitSlop={8}
          onPress={openDrawer}
          style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
          testID="driver-header-menu">
          <View style={styles.menuBars}>
            <View style={styles.menuBar} />
            <View style={styles.menuBar} />
            <View style={styles.menuBar} />
          </View>
        </Pressable>

        <View pointerEvents="none" style={styles.titleWrap}>
          <Text accessibilityRole="header" numberOfLines={1} style={styles.title} testID="driver-header-title">
            {title}
          </Text>
          {subtitle ? (
            <Text numberOfLines={1} style={styles.subtitle} testID="driver-header-subtitle">
              {subtitle}
            </Text>
          ) : null}
        </View>

        <View style={styles.right}>
          {right ? (
            right
          ) : showNotifications ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Notifications"
              onPress={onNotificationsPress}
              style={({ pressed }) => [styles.iconButton, styles.bell, pressed && styles.pressed]}
              testID="driver-header-notifications">
              <View style={styles.bellBody} />
            </Pressable>
          ) : (
            <View style={styles.iconButton} />
          )}
        </View>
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
    height: DRIVER_SCREEN_HEADER_HEIGHT,
    paddingHorizontal: space.sm,
    flexDirection: 'row',
    alignItems: 'center',
  },
  barWithSubtitle: {
    height: 64,
  },
  iconButton: {
    width: control.touch,
    height: control.touch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuBars: {
    width: 18,
    gap: 3.5,
  },
  menuBar: {
    height: 2,
    borderRadius: 1,
    backgroundColor: colors.primary,
  },
  titleWrap: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 56,
  },
  title: {
    fontFamily: fonts.extrabold,
    fontSize: 18,
    lineHeight: 24,
    color: colors.text,
    textAlign: 'center',
  },
  subtitle: {
    marginTop: 1,
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  right: {
    marginLeft: 'auto',
  },
  bell: {
    borderRadius: radii.sm,
    backgroundColor: colors.softYellow,
  },
  bellBody: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: colors.primaryInk,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  pressed: {
    opacity: 0.7,
  },
});
