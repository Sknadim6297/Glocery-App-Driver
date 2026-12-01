import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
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

import { fetchDriverMe } from '@/api/auth/driverAuthClient';
import { checkInDriverDuty } from '@/api/auth/dutyClient';
import {
  inferApprovalStatus,
  inferDutyStatus,
  mapDriverMeProfile,
} from '@/api/auth/driverProfile';
import { captureContractShape } from '@/api/auth/saveContractShape';
import { isDriverOnboardingBypassEnabled, isLiveDriverAuthEnabled } from '@/api/mode';
import { SlideToCheckIn } from '@/components/duty/SlideToCheckIn';
import { DriverSidebar } from '@/components/sidebar/DriverSidebar';
import { DUTY_STATUS_LABELS } from '@/constants/dutyDemo';
import { colors, control, fonts, radii, space, typeScale } from '@/constants/theme';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoOrders } from '@/context/DemoOrdersContext';
import { useDemoSession } from '@/context/DemoSessionContext';
import { useDriverDrawer } from '@/context/DriverDrawerContext';
import { formatCheckInDateLabel } from '@/duty/checkInDisplay';
import { readDeviceGpsFix } from '@/location/readDeviceGpsFix';
import { resolveAccessRedirect } from '@/navigation/accessGuard';
import { resolveSosAction } from '@/constants/driverSos';

/**
 * Store duty check-in — centered delivery-partner layout.
 * Live auth: POST /duty/check-in with storeId + lat/lng from confirmed Postman shape.
 * Demo: local slide check-in only.
 */
export default function DutyCheckInScreen() {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const compact = width < 360;
  const short = height < 640;
  const { session } = useDemoSession();
  const liveAuth = isLiveDriverAuthEnabled();
  const onboardingBypass = isDriverOnboardingBypassEnabled();
  const { openDrawer, isOpen, closeDrawer } = useDriverDrawer();
  const {
    approvalStatus,
    dutyStatus,
    assignedStore,
    dutyBusy,
    checkIn,
    applyLiveProfileStatuses,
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
      void (async () => {
        setErrorHint(null);

        if (liveAuth) {
          if (progress < 0.98) {
            setErrorHint('Swipe all the way to check in.');
            releaseDutyBusy();
            return;
          }
          const me = await fetchDriverMe();
          captureContractShape({
            endpoint: 'GET /api/driver/v1/me',
            httpStatus: me.status,
            success: me.ok,
            body: me.body,
            notes: ['pre-duty-check-in'],
          });
          if (!me.ok) {
            setErrorHint(me.message ?? 'Unable to verify account before check-in.');
            releaseDutyBusy();
            return;
          }
          const profile = mapDriverMeProfile(me.body);
          const liveApproval = inferApprovalStatus(profile);
          applyLiveProfileStatuses({
            approvalStatus: liveApproval,
            dutyStatus: inferDutyStatus(profile),
          });

          const canLiveCheckIn = liveApproval === 'approved' && Boolean(profile.storeId);
          if (!canLiveCheckIn) {
            if (!onboardingBypass) {
              setErrorHint(
                liveApproval !== 'approved'
                  ? 'Check-in requires an approved partner account.'
                  : 'No store is assigned on your account yet.',
              );
              releaseDutyBusy();
              return;
            }
            const local = checkIn(1);
            if (!local.ok) {
              setErrorHint('Unable to check in right now. Please try again.');
              releaseDutyBusy();
              return;
            }
            onDutyCheckIn();
            releaseDutyBusy();
            router.replace('/dashboard');
            return;
          }

          const gps = await readDeviceGpsFix();
          if (!gps.ok) {
            if (onboardingBypass) {
              const local = checkIn(1);
              if (local.ok) {
                onDutyCheckIn();
                releaseDutyBusy();
                router.replace('/dashboard');
                return;
              }
            }
            setErrorHint(gps.message);
            releaseDutyBusy();
            return;
          }

          const live = await checkInDriverDuty({
            storeId: profile.storeId!,
            lat: gps.fix.lat,
            lng: gps.fix.lng,
            accuracyMeters: gps.fix.accuracyMeters,
            clientCheckedInAt: new Date().toISOString(),
          });
          captureContractShape({
            endpoint: 'POST /api/driver/v1/duty/check-in',
            httpStatus: live.status,
            success: live.ok,
            body: live.body,
            notes: ['live duty check-in', 'real device GPS'],
          });
          if (!live.ok) {
            if (onboardingBypass) {
              const local = checkIn(1);
              if (local.ok) {
                onDutyCheckIn();
                releaseDutyBusy();
                router.replace('/dashboard');
                return;
              }
            }
            setErrorHint(live.message ?? 'Duty check-in was rejected by the server.');
            releaseDutyBusy();
            return;
          }

          const after = await fetchDriverMe();
          if (after.ok) {
            const next = mapDriverMeProfile(after.body);
            applyLiveProfileStatuses({
              approvalStatus: inferApprovalStatus(next),
              dutyStatus: inferDutyStatus(next) ?? 'checked_in',
            });
          } else {
            applyLiveProfileStatuses({
              approvalStatus: liveApproval,
              dutyStatus: 'checked_in',
            });
          }

          // Keep local demo clock/history in sync for UI labels after live success.
          checkIn(1);
          onDutyCheckIn();
          releaseDutyBusy();
          router.replace('/dashboard');
          return;
        }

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
      })();
    },
    [applyLiveProfileStatuses, checkIn, liveAuth, onDutyCheckIn, onboardingBypass, releaseDutyBusy],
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
    dutyBusy ||
    dutyStatus === 'checked_in' ||
    (approvalStatus !== 'approved' && !onboardingBypass);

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
          <MaterialCommunityIcons name="menu" size={24} color={colors.ink} />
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
          <View style={styles.storeCard}>
            <View style={styles.storeBadge}>
              <MaterialCommunityIcons name="storefront-outline" size={22} color={colors.ink} />
            </View>
            <Text style={styles.storeCardLabel}>Assigned store</Text>
            <Text
              style={[styles.storeName, compact && styles.storeNameCompact]}
              numberOfLines={2}
              testID="duty-assigned-store">
              {assignedStore.name}
            </Text>
            <Text style={styles.dateLabel} testID="duty-check-in-date">
              {dateLabel}
            </Text>
            <View style={styles.statusRow}>
              <View style={styles.statusPill}>
                <Text style={styles.dutyStatus} testID="duty-check-in-status">
                  {DUTY_STATUS_LABELS[dutyStatus]}
                </Text>
              </View>
            </View>
          </View>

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
    backgroundColor: colors.cream,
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
  headerTitle: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.bold,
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
    borderRadius: radii.xs,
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
    fontFamily: fonts.bold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.ink,
  },
  sosTextDisabled: {
    color: 'rgba(11, 18, 32, 0.4)',
  },
  body: {
    flex: 1,
    backgroundColor: colors.cream,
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
    alignItems: 'stretch',
    gap: space.lg,
  },
  centerGroupShort: {
    gap: space.md,
  },
  storeCard: {
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingHorizontal: space.xl,
    paddingVertical: space.xl,
    alignItems: 'center',
    gap: space.sm,
  },
  storeBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.softYellow,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.xs,
  },
  storeCardLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  storeName: {
    fontFamily: fonts.bold,
    fontSize: 26,
    lineHeight: 32,
    color: colors.ink,
    textAlign: 'center',
  },
  storeNameCompact: {
    fontSize: 22,
    lineHeight: 28,
  },
  dateLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  statusRow: {
    marginTop: space.xs,
  },
  statusPill: {
    backgroundColor: colors.softBackground,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radii.xs,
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
  },
  pressed: {
    opacity: 0.82,
  },
});
