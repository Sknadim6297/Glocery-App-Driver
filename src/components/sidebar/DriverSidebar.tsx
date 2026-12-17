import { router, usePathname } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { checkOutDriverDuty, readDutyShiftId } from '@/api/auth/dutyClient';
import { clearSecureDutyShiftId, readSecureDutyShiftId } from '@/api/session/secureDutyShiftStore';
import { recoverActiveDutyShift } from '@/api/auth/recoverActiveDutyShift';
import { addSessionTeardownListener } from '@/api/session/sessionTeardown';
import { captureContractShape } from '@/api/auth/saveContractShape';
import { isLiveDriverAuthEnabled } from '@/api/mode';
import { CheckoutConfirmation } from '@/components/duty/CheckoutConfirmation';
import { LogoutConfirmation } from '@/components/driver/LogoutConfirmation';
import { SidebarMenuItem } from '@/components/sidebar/SidebarMenuItem';
import { SidebarProfileCard } from '@/components/sidebar/SidebarProfileCard';
import { colors, fonts, motion, space, typeScale } from '@/constants/theme';
import { useCodLedger } from '@/context/CodLedgerContext';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoOrders } from '@/context/DemoOrdersContext';
import { useDemoSession } from '@/context/DemoSessionContext';
import { useDriverDrawer } from '@/context/DriverDrawerContext';
import { readDeviceGpsFix } from '@/location/readDeviceGpsFix';
import {
  APP_VERSION_LABEL,
  DRIVER_MENU_ITEMS,
  getActiveMenuItemId,
  getDrawerWidth,
  type DriverMenuItem,
} from '@/navigation/driverMenu';

const OPEN_MS = motion.sheet;
const CLOSE_MS = motion.enter;

/**
 * Partner drawer — yellow store header, flat menu rows.
 * Preserves duty check-out, logout, and existing route navigation.
 */
export function DriverSidebar() {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const { isOpen, closeDrawer } = useDriverDrawer();
  const { session, signOut } = useDemoSession();
  const {
    checkInTime,
    isCheckedIn,
    isApproved,
    markLiveCheckedOut,
    checkOut,
    releaseDutyBusy,
    assignedStore,
  } = useDemoDuty();
  const { runningCount, onDutyCheckOut } = useDemoOrders();
  const {
    hasOutstandingCod,
    requireSettledCodBeforeCheckout,
    pendingSettlementLabel,
  } = useCodLedger();
  const liveAuth = isLiveDriverAuthEnabled();
  const [logoutVisible, setLogoutVisible] = useState(false);
  const [checkoutVisible, setCheckoutVisible] = useState(false);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const checkoutRequest = useRef<AbortController | null>(null);
  const runningCountRef = useRef(runningCount);
  useEffect(() => {
    runningCountRef.current = runningCount;
  }, [runningCount]);
  useEffect(() => {
    const abort = () => checkoutRequest.current?.abort();
    const unsubscribe = addSessionTeardownListener(abort);
    return () => {
      unsubscribe();
      abort();
    };
  }, []);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const drawerWidth = getDrawerWidth(screenWidth);
  const progress = useSharedValue(0);
  const activeId = getActiveMenuItemId(pathname);

  const employeeId =
    session.signedIn && session.phone.trim().length > 0 ? session.phone.trim() : null;

  useEffect(() => {
    progress.value = withTiming(isOpen ? 1 : 0, {
      duration: isOpen ? OPEN_MS : CLOSE_MS,
      easing: isOpen ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
    });
  }, [isOpen, progress]);

  useEffect(() => {
    if (!isOpen) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeDrawer();
      return true;
    });
    return () => sub.remove();
  }, [isOpen, closeDrawer]);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: progress.value * 0.5,
  }));

  const panelStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: (1 - progress.value) * -drawerWidth }],
  }));

  function navigateTo(item: DriverMenuItem) {
    if (item.isDutyAction) {
      closeDrawer();
      if (isCheckedIn) {
        setCheckoutError(null);
        setCheckoutVisible(true);
        return;
      }
      router.push('/duty/check-in');
      return;
    }

    if (item.isLogout || !item.href) {
      closeDrawer();
      setLogoutVisible(true);
      return;
    }

    closeDrawer();
    if (getActiveMenuItemId(pathname) === item.id) {
      return;
    }
    router.push(item.href);
  }

  function onConfirmLogout() {
    if (runningCount > 0) {
      // Keep modal open in blocked state — confirmation button is hidden.
      return;
    }
    setLogoutVisible(false);
    void (async () => {
      await signOut();
      router.replace('/login');
    })();
  }

  function onConfirmCheckout(acknowledgePendingCod: boolean) {
    if (checkoutRequest.current) return;
    if (runningCount > 0) {
      setCheckoutError(
        `Finish or hand over ${runningCount === 1 ? 'the active delivery' : 'all active deliveries'} before checking out.`,
      );
      return;
    }
    if (liveAuth && !isApproved) {
      setCheckoutError('Your account is not approved to check out through the live duty service.');
      return;
    }

    const request = new AbortController();
    checkoutRequest.current = request;
    setCheckoutLoading(true);
    setCheckoutError(null);
    void (async () => {
      try {
        if (liveAuth) {
          let activeShiftId = await readSecureDutyShiftId(session.phone);
          if (request.signal.aborted) return;
          if (!activeShiftId) {
            const recovery = await recoverActiveDutyShift(session.phone, request.signal);
            if (request.signal.aborted) return;
            if (!recovery.ok) {
              setCheckoutError(recovery.message);
              return;
            }
            activeShiftId = recovery.shiftId;
          }
          const gps = await readDeviceGpsFix();
          if (request.signal.aborted) return;
          if (!gps.ok) {
            setCheckoutError(gps.message);
            return;
          }
          if (runningCountRef.current > 0) {
            setCheckoutError('Finish or hand over all active deliveries before checking out.');
            return;
          }
          const live = await checkOutDriverDuty({
            shiftId: activeShiftId,
            lat: gps.fix.lat,
            lng: gps.fix.lng,
          }, { signal: request.signal });
          if (request.signal.aborted) return;
          captureContractShape({
            endpoint: 'POST /api/driver/v1/duty/check-out',
            httpStatus: live.status,
            success: live.ok,
            body: live.body,
            notes: ['sidebar checkout', 'real device GPS'],
          });
          if (!live.ok) {
            setCheckoutError(
              live.message ?? live.errorCode ?? `Checkout failed (${live.status}). Please try again.`,
            );
            return;
          }
          if (readDutyShiftId(live.body) !== activeShiftId) {
            setCheckoutError('The server did not confirm checkout for this shift.');
            return;
          }
          await clearSecureDutyShiftId(session.phone);
          if (request.signal.aborted) return;
          markLiveCheckedOut();
        } else {
          const result = checkOut(false, undefined, {
            hasOutstandingCod,
            requireSettledCodBeforeCheckout,
            acknowledgePendingCod,
          });
          if (!result.ok) {
            setCheckoutError(
              result.reason === 'cod_settlement_required' || result.reason === 'cod_ack_required'
                ? (result.message ?? 'Resolve the pending COD requirement before checking out.')
                : result.reason === 'not_checked_in'
                  ? 'You are already checked out. Refresh your duty status and try again.'
                  : 'Checkout could not be completed. Please try again.',
            );
            return;
          }
        }
        onDutyCheckOut();
        releaseDutyBusy();
        setCheckoutVisible(false);
        router.replace('/duty/check-in');
      } catch (error) {
        setCheckoutError(
          error instanceof Error && error.message
            ? error.message
            : 'Checkout failed unexpectedly. Please try again.',
        );
      } finally {
        checkoutRequest.current = null;
        setCheckoutLoading(false);
      }
    })();
  }

  return (
    <>
      <View
        style={styles.host}
        pointerEvents={isOpen ? 'box-none' : 'none'}
        testID="driver-sidebar-host">
        <Animated.View
          style={[styles.backdrop, backdropStyle]}
          pointerEvents={isOpen ? 'auto' : 'none'}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={closeDrawer}
            accessibilityRole="button"
            accessibilityLabel="Close menu"
            testID="driver-sidebar-backdrop"
          />
        </Animated.View>

        <Animated.View
          style={[
            styles.panel,
            panelStyle,
            {
              width: drawerWidth,
              paddingBottom: Math.max(insets.bottom, space.sm),
            },
          ]}
          testID="driver-sidebar-panel">
          <View style={{ paddingTop: insets.top }}>
            <SidebarProfileCard
              storeName={assignedStore.name}
              employeeId={employeeId}
            />
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            bounces>
            {DRIVER_MENU_ITEMS.map((item, index) => {
              const label =
                item.isDutyAction ? (isCheckedIn ? 'Check Out' : 'Check In') : item.label;
              const isLast = index === DRIVER_MENU_ITEMS.length - 1;
              return (
                <SidebarMenuItem
                  key={item.id}
                  label={label}
                  icon={item.icon}
                  active={activeId === item.id}
                  danger={Boolean(item.isLogout)}
                  showDivider={!isLast}
                  onPress={() => navigateTo(item)}
                  testID={`sidebar-item-${item.id}`}
                />
              );
            })}
          </ScrollView>

          <Text style={styles.version} testID="sidebar-app-version">
            {APP_VERSION_LABEL}
          </Text>
        </Animated.View>
      </View>

      <LogoutConfirmation
        visible={logoutVisible}
        blockedByRunningOrders={runningCount > 0}
        runningCount={runningCount}
        onCancel={() => setLogoutVisible(false)}
        onConfirm={onConfirmLogout}
      />

      <CheckoutConfirmation
        visible={checkoutVisible}
        checkInTime={checkInTime}
        blockedByActiveDelivery={runningCount > 0}
        activeDeliveryCount={runningCount}
        blockedByCodSettlement={hasOutstandingCod && requireSettledCodBeforeCheckout}
        hasOutstandingCod={hasOutstandingCod}
        pendingCodLabel={pendingSettlementLabel}
        loading={checkoutLoading}
        error={checkoutError}
        onCancel={() => {
          setCheckoutError(null);
          setCheckoutVisible(false);
        }}
        onConfirm={onConfirmCheckout}
      />
    </>
  );
}

const styles = StyleSheet.create({
  host: {
    ...StyleSheet.absoluteFill,
    zIndex: 100,
    elevation: 100,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.ink,
  },
  panel: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.white,
    overflow: 'hidden',
  },
  scroll: {
    flex: 1,
    backgroundColor: colors.white,
  },
  scrollContent: {
    paddingBottom: space.md,
  },
  version: {
    textAlign: 'center',
    paddingVertical: space.md,
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
  },
});
