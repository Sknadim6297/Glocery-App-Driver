import { Feather } from '@expo/vector-icons';
import { Redirect, router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import { resolveDutyCheckInStoreId } from '@/api/auth/dutyCheckInStore';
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
import {
  resolveCheckedInHomePath,
  resolveDutyStatusAfterSuccessfulCheckIn,
} from '@/duty/postCheckInNavigation';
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
    markLiveCheckedIn,
    applyLiveProfileStatuses,
    releaseDutyBusy,
  } = useDemoDuty();
  const { onDutyCheckIn } = useDemoOrders();
  const [errorHint, setErrorHint] = useState<string | null>(null);
  const [liveStoreId, setLiveStoreId] = useState<string | null>(null);
  const [storeAssignmentPending, setStoreAssignmentPending] = useState(false);
  const [storeLookupNote, setStoreLookupNote] = useState<string | null>(null);
  const liveCheckInInFlightRef = useRef(false);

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

  useEffect(() => {
    if (!liveAuth || approvalStatus !== 'approved') return;
    let cancelled = false;
    void (async () => {
      const me = await fetchDriverMe();
      if (cancelled) return;
      if (!me.ok) {
        setStoreLookupNote(me.message ?? 'Unable to load store assignment.');
        return;
      }
      const profile = mapDriverMeProfile(me.body);
      applyLiveProfileStatuses({
        approvalStatus: inferApprovalStatus(profile),
        dutyStatus: inferDutyStatus(profile),
      });
      const resolved = resolveDutyCheckInStoreId(profile);
      const storeId = resolved.ok ? resolved.storeId : null;
      setLiveStoreId(storeId);
      setStoreAssignmentPending(!resolved.ok);
      setStoreLookupNote(resolved.ok ? null : resolved.message);
    })();
    return () => {
      cancelled = true;
    };
  }, [applyLiveProfileStatuses, approvalStatus, liveAuth]);

  const onSlideComplete = useCallback(
    (progress: number) => {
      void (async () => {
        setErrorHint(null);
        const waitingHref = resolveCheckedInHomePath();

        if (liveAuth) {
          if (progress < 0.98) {
            setErrorHint('Swipe all the way to check in.');
            releaseDutyBusy();
            return;
          }
          if (liveCheckInInFlightRef.current) {
            return;
          }
          liveCheckInInFlightRef.current = true;
          try {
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
            const existingDuty = inferDutyStatus(profile);
            applyLiveProfileStatuses({
              approvalStatus: liveApproval,
              dutyStatus: existingDuty,
            });

            // Already on duty per /me — skip duplicate POST, open Waiting for Orders.
            if (liveApproval === 'approved' && existingDuty === 'checked_in') {
              markLiveCheckedIn();
              onDutyCheckIn();
              releaseDutyBusy();
              router.replace(waitingHref);
              return;
            }

            const storeResolution = resolveDutyCheckInStoreId(profile);
            const assignedStoreId = storeResolution.ok ? storeResolution.storeId : null;
            setLiveStoreId(assignedStoreId);
            setStoreAssignmentPending(liveApproval === 'approved' && !storeResolution.ok);
            if (liveApproval === 'approved' && !storeResolution.ok) {
              setStoreLookupNote(storeResolution.message);
            }
            const canLiveCheckIn = liveApproval === 'approved' && storeResolution.ok;
            if (!canLiveCheckIn) {
              if (!onboardingBypass) {
                setErrorHint(
                  liveApproval !== 'approved'
                    ? 'Check-in requires an approved partner account.'
                    : !storeResolution.ok
                      ? storeResolution.message
                      : 'Check-in rejected: Drivers.StoreId missing on GET /me.',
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
              router.replace(waitingHref);
              return;
            }

            const gps = await readDeviceGpsFix();
            if (!gps.ok) {
              if (onboardingBypass) {
                const local = checkIn(1);
                if (local.ok) {
                  onDutyCheckIn();
                  releaseDutyBusy();
                  router.replace(waitingHref);
                  return;
                }
              }
              setErrorHint(gps.message);
              releaseDutyBusy();
              return;
            }

            const live = await checkInDriverDuty({
              storeId: assignedStoreId!,
              lat: gps.fix.lat,
              lng: gps.fix.lng,
              accuracyMeters: gps.fix.accuracyMeters,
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
                  router.replace(waitingHref);
                  return;
                }
              }
              setErrorHint(live.message ?? 'Duty check-in was rejected by the server.');
              releaseDutyBusy();
              return;
            }

            // POST succeeded — lock local duty to checked_in before /me (may lag).
            markLiveCheckedIn();
            const after = await fetchDriverMe();
            if (after.ok) {
              const next = mapDriverMeProfile(after.body);
              const nextApprovalStatus = inferApprovalStatus(next);
              const nextDutyStatus = resolveDutyStatusAfterSuccessfulCheckIn(
                inferDutyStatus(next),
              );
              applyLiveProfileStatuses({
                approvalStatus: nextApprovalStatus,
                dutyStatus: nextDutyStatus,
              });
              captureContractShape({
                endpoint: 'GET /api/driver/v1/me',
                httpStatus: after.status,
                success: after.ok,
                body: after.body,
                notes: ['post-duty-check-in verify', 'successful POST is fallback only if /me omits duty status'],
              });
              if ((nextApprovalStatus ?? liveApproval) !== 'approved') {
                setErrorHint('Your account is no longer approved for duty.');
                releaseDutyBusy();
                return;
              }
              if (nextDutyStatus !== 'checked_in') {
                setErrorHint('The server reports that you are checked out. Please check in again.');
                releaseDutyBusy();
                return;
              }
            } else {
              applyLiveProfileStatuses({
                approvalStatus: liveApproval,
                dutyStatus: 'checked_in',
              });
            }

            onDutyCheckIn();
            releaseDutyBusy();
            router.replace(waitingHref);
            return;
          } finally {
            liveCheckInInFlightRef.current = false;
          }
        }

        const result = checkIn(progress);
        if (!result.ok) {
          if (result.reason === 'incomplete_slide') {
            setErrorHint('Swipe all the way to check in.');
          } else if (result.reason === 'already_checked_in') {
            router.replace(waitingHref);
          } else {
            setErrorHint('Check-in is unavailable for your account status.');
          }
          releaseDutyBusy();
          return;
        }

        onDutyCheckIn();
        releaseDutyBusy();
        router.replace(waitingHref);
      })();
    },
    [
      applyLiveProfileStatuses,
      checkIn,
      liveAuth,
      markLiveCheckedIn,
      onDutyCheckIn,
      onboardingBypass,
      releaseDutyBusy,
    ],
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
    (approvalStatus !== 'approved' && !onboardingBypass) ||
    (liveAuth && storeAssignmentPending && !onboardingBypass);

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
          <Feather name="menu" size={22} color={colors.ink} />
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
              <Feather name="shopping-bag" size={22} color={colors.ink} />
            </View>
            <Text style={styles.storeCardLabel}>Assigned store</Text>
            <Text
              style={[styles.storeName, compact && styles.storeNameCompact]}
              numberOfLines={2}
              testID="duty-assigned-store">
              {liveAuth && storeAssignmentPending
                ? 'Assignment pending'
                : liveAuth && liveStoreId
                  ? `Store ${liveStoreId}`
                  : assignedStore.name}
            </Text>
            {liveAuth && liveStoreId ? (
              <Text style={styles.storeIdMeta} testID="duty-assigned-store-id">
                Store ID · {liveStoreId}
              </Text>
            ) : null}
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

          {storeLookupNote ? (
            <Text style={styles.pendingText} testID="duty-store-assignment-pending">
              {storeLookupNote}
            </Text>
          ) : null}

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
    minHeight: control.touch,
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
    backgroundColor: colors.softBackground,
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
    fontSize: typeScale.display.size,
    lineHeight: typeScale.display.line,
    color: colors.ink,
    textAlign: 'center',
  },
  storeNameCompact: {
    fontSize: typeScale.title.size,
    lineHeight: typeScale.title.line,
  },
  storeIdMeta: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  pendingText: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.warning,
    textAlign: 'center',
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
