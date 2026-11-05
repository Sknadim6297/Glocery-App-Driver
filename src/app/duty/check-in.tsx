import { Redirect, router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import { SlideToCheckIn } from '@/components/duty/SlideToCheckIn';
import { DriverSidebar } from '@/components/sidebar/DriverSidebar';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { DUTY_STATUS_LABELS } from '@/constants/dutyDemo';
import { colors, control, fonts, space, typeScale } from '@/constants/theme';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoOrders } from '@/context/DemoOrdersContext';
import { useDemoSession } from '@/context/DemoSessionContext';
import { useDriverDrawer } from '@/context/DriverDrawerContext';
import { formatCheckInDateLabel } from '@/duty/checkInDisplay';
import { resolveAccessRedirect } from '@/navigation/accessGuard';
import { resolveSosAction } from '@/constants/driverSos';

/**
 * Store duty check-in — centered delivery-partner layout.
 * Demo only: does not verify physical store presence.
 */
export default function DutyCheckInScreen() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const compact = width < 360;
  const short = height < 640;
  const { session } = useDemoSession();
  const { openDrawer, isOpen, closeDrawer } = useDriverDrawer();
  const {
    approvalStatus,
    dutyStatus,
    assignedStore,
    dutyBusy,
    checkIn,
    releaseDutyBusy,
  } = useDemoDuty();
  const { onDutyCheckIn } = useDemoOrders();
  const [errorHint, setErrorHint] = useState<string | null>(null);

  const dateLabel = useMemo(() => formatCheckInDateLabel(new Date()), []);
  const sos = useMemo(() => resolveSosAction(), []);

  const gate = resolveAccessRedirect({
    signedIn: session.signedIn,
    approvalStatus,
    dutyStatus,
    pathname: '/duty/check-in',
  });

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isOpen) {
        closeDrawer();
        return true;
      }
      return true;
    });
    return () => sub.remove();
  }, [isOpen, closeDrawer]);

  const onSlideComplete = useCallback(
    (progress: number) => {
      setErrorHint(null);
      const result = checkIn(progress);
      if (!result.ok) {
        if (result.reason === 'incomplete_slide') {
          setErrorHint('Swipe all the way to check in.');
        } else if (result.reason === 'already_checked_in') {
          router.replace('/dashboard');
        } else {
          setErrorHint('Check-in is unavailable for your account status.');
        }
        releaseDutyBusy();
        return;
      }

      onDutyCheckIn();
      releaseDutyBusy();
      router.replace('/dashboard');
    },
    [checkIn, onDutyCheckIn, releaseDutyBusy],
  );

  const onSosPress = useCallback(() => {
    if (!sos.enabled) return;
    if (sos.kind === 'support') {
      router.push('/support');
    }
  }, [sos]);

  if (!session.signedIn) {
    return <Redirect href="/welcome" />;
  }
  if (gate) {
    return <Redirect href={gate as '/approval/status'} />;
  }

  const slideDisabled =
    dutyBusy || dutyStatus === 'checked_in' || approvalStatus !== 'approved';

  return (
    <View style={styles.screen} testID="duty-check-in-screen">
      <StatusBar style="dark" />

      <View style={[styles.header, { paddingTop: insets.top }]} testID="duty-check-in-header">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open menu"
          onPress={openDrawer}
          style={({ pressed }) => [styles.headerIconBtn, pressed && styles.pressed]}
          testID="duty-check-in-menu">
          <View style={styles.menuBars}>
            <View style={styles.menuBar} />
            <View style={styles.menuBar} />
            <View style={styles.menuBar} />
          </View>
        </Pressable>

        <Text
          accessibilityRole="header"
          numberOfLines={1}
          style={[styles.headerTitle, compact && styles.headerTitleCompact]}
          testID="duty-check-in-header-title">
          MayapurBazaar Driver
        </Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={sos.enabled ? 'SOS help' : 'SOS unavailable'}
          accessibilityState={{ disabled: !sos.enabled }}
          disabled={!sos.enabled}
          onPress={onSosPress}
          style={({ pressed }) => [
            styles.sosBtn,
            !sos.enabled && styles.sosBtnDisabled,
            pressed && sos.enabled && styles.pressed,
          ]}
          testID="duty-check-in-sos">
          <Text style={[styles.sosText, !sos.enabled && styles.sosTextDisabled]}>SOS</Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.body}
        contentContainerStyle={[
          styles.centerContent,
          {
            paddingBottom: Math.max(insets.bottom, space.lg) + space.md,
            paddingHorizontal: compact ? space.md : space.xl,
          },
        ]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        bounces={false}>
        <View
          style={[styles.centerGroup, short && styles.centerGroupShort]}
          testID="duty-check-in-center">
          <View style={styles.logoWrap} testID="duty-check-in-logo">
            <BrandLogo height={compact ? 52 : 64} radius={12} />
          </View>

          <Text
            style={[styles.storeName, compact && styles.storeNameCompact]}
            numberOfLines={2}
            testID="duty-assigned-store">
            {assignedStore.name}
          </Text>

          <Text style={styles.dateLabel} testID="duty-check-in-date">
            {dateLabel}
          </Text>

          <Text style={styles.dutyStatus} testID="duty-check-in-status">
            {DUTY_STATUS_LABELS[dutyStatus]}
          </Text>

          {errorHint ? (
            <Text style={styles.errorText} testID="duty-check-in-error">
              {errorHint}
            </Text>
          ) : null}

          <View style={styles.slideWrap}>
            <SlideToCheckIn disabled={slideDisabled} onComplete={onSlideComplete} />
          </View>
        </View>
      </ScrollView>

      <DriverSidebar />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.white,
  },
  header: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.sm,
    paddingBottom: space.sm,
    backgroundColor: colors.primary,
    gap: space.sm,
  },
  headerIconBtn: {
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
    backgroundColor: colors.ink,
  },
  headerTitle: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.extrabold,
    fontSize: 17,
    lineHeight: 22,
    color: colors.ink,
    textAlign: 'center',
  },
  headerTitleCompact: {
    fontSize: 15,
    lineHeight: 20,
  },
  sosBtn: {
    minWidth: control.touch,
    minHeight: 36,
    paddingHorizontal: space.sm,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  sosBtnDisabled: {
    borderColor: 'rgba(11, 18, 32, 0.28)',
    backgroundColor: 'rgba(255, 255, 255, 0.45)',
  },
  sosText: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.ink,
    letterSpacing: 0.4,
  },
  sosTextDisabled: {
    color: 'rgba(11, 18, 32, 0.4)',
  },
  body: {
    flex: 1,
    backgroundColor: colors.white,
  },
  centerContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'stretch',
  },
  centerGroup: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    alignItems: 'center',
    gap: 16,
  },
  centerGroupShort: {
    gap: 12,
  },
  logoWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  storeName: {
    fontFamily: fonts.extrabold,
    fontSize: 28,
    lineHeight: 34,
    color: colors.ink,
    textAlign: 'center',
  },
  storeNameCompact: {
    fontSize: 24,
    lineHeight: 30,
  },
  dateLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  dutyStatus: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.ink,
    textAlign: 'center',
  },
  errorText: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.danger,
    textAlign: 'center',
  },
  slideWrap: {
    width: '100%',
    marginTop: space.sm,
  },
  pressed: {
    opacity: 0.82,
  },
});
