import { Feather } from '@expo/vector-icons';
import { Redirect, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo } from 'react';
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

import { DashboardRunningOrdersAccordion } from '@/components/orders/DashboardRunningOrdersAccordion';
import { WaitingForOrdersCard } from '@/components/orders/WaitingForOrdersCard';
import { DriverSidebar } from '@/components/sidebar/DriverSidebar';
import { ActionButton } from '@/components/ui/ActionButton';
import { colors, control, fonts, radii, space, typeScale } from '@/constants/theme';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoOrders } from '@/context/DemoOrdersContext';
import { useDemoSession } from '@/context/DemoSessionContext';
import { useDriverDrawer } from '@/context/DriverDrawerContext';
import { useIncomingOrderAlert } from '@/context/IncomingOrderAlertContext';
import { buildEarningsSummary } from '@/finance/earnings';
import { resolveAccessRedirect } from '@/navigation/accessGuard';
import { RUNNING_ORDERS_HREF } from '@/orders/runningOrderNav';
import type { DemoActiveDelivery } from '@/constants/dashboardDemo';

/**
 * Driver Dashboard — active trip hero, earnings strip, next offers.
 * Sidebar covers primary navigation (Orders / Earnings / History / Support).
 */
export default function DashboardScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const compact = width < 360;
  const { session } = useDemoSession();
  const { openDrawer, isOpen, closeDrawer } = useDriverDrawer();
  const { approvalStatus, dutyStatus, checkInTime, isCheckedIn, assignedStore } = useDemoDuty();
  const {
    available,
    runningById,
    runningOrderIds,
    runningCount,
    history,
  } = useDemoOrders();
  const { triggerTestIncomingOrder, openNextPendingRequest } = useIncomingOrderAlert();
  const earningsSummary = useMemo(() => buildEarningsSummary(history), [history]);
  const todayCompletedCount = useMemo(() => {
    const dayStart = new Date();
    dayStart.setHours(0, 0, 0, 0);
    const from = dayStart.getTime();
    return history.filter(
      (entry) =>
        entry.status === 'completed' &&
        entry.earningsCredited === true &&
        typeof entry.completedAt === 'number' &&
        entry.completedAt >= from,
    ).length;
  }, [history]);
  const runningOrders = useMemo(() => {
    const list: DemoActiveDelivery[] = [];
    for (const id of runningOrderIds) {
      const order = runningById[id];
      if (order) list.push(order);
    }
    return list;
  }, [runningById, runningOrderIds]);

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

  if (!session.signedIn) {
    return <Redirect href="/welcome" />;
  }

  const gate = resolveAccessRedirect({
    signedIn: true,
    approvalStatus,
    dutyStatus,
    pathname: '/dashboard',
  });
  if (gate) {
    return <Redirect href={gate as '/duty/check-in'} />;
  }

  return (
    <View style={styles.screen} testID="driver-dashboard">
      <StatusBar style="dark" />

      <View style={[styles.header, { paddingTop: insets.top + space.sm }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open menu"
          onPress={openDrawer}
          style={({ pressed }) => [styles.menuButton, pressed && styles.pressed]}
          testID="dashboard-menu">
          <Feather name="menu" size={22} color={colors.ink} />
        </Pressable>

        <View style={styles.greetingBlock}>
          <Text style={styles.greetingEyebrow} numberOfLines={1}>
            {checkInTime ? `On duty · since ${checkInTime}` : 'Store duty'}
          </Text>
          <Text style={[styles.greetingTitle, compact && styles.greetingTitleCompact]} numberOfLines={1}>
            {assignedStore.name}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Notifications"
          onPress={() => router.push('/settings/notifications')}
          style={({ pressed }) => [styles.bellButton, pressed && styles.pressed]}
          testID="dashboard-notifications">
          <Feather name="bell" size={20} color={colors.ink} />
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, space.lg) + space.xl },
        ]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open earnings"
          onPress={() => router.push('/earnings')}
          style={({ pressed }) => [styles.earningsStrip, pressed && styles.pressed]}
          testID="dashboard-earnings-strip">
          <View style={styles.earningsLead}>
            <Text style={styles.earningsLabel}>Today&apos;s earnings</Text>
            <Text style={styles.earningsValue}>{earningsSummary.todayLabel}</Text>
          </View>
          <View style={styles.earningsMetaCol}>
            <Text style={styles.earningsMeta}>
              <Text style={styles.earningsMetaStrong}>
                {String(todayCompletedCount).padStart(2, '0')}
              </Text>{' '}
              deliveries
            </Text>
            <Text style={styles.earningsMeta}>
              <Text style={styles.earningsMetaStrong}>{String(runningCount).padStart(2, '0')}</Text>{' '}
              pending
            </Text>
          </View>
        </Pressable>

        {runningOrders.length > 0 ? (
          <DashboardRunningOrdersAccordion orders={runningOrders} />
        ) : (
          <View style={styles.emptyActive} testID="dashboard-active-empty">
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Running Orders</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open running orders"
                onPress={() => router.push(RUNNING_ORDERS_HREF)}
                testID="dashboard-running-orders-link">
                <Text style={styles.link}>0 open</Text>
              </Pressable>
            </View>
            <Text style={styles.emptyTitle}>No running orders</Text>
            <Text style={styles.emptyBody}>
              Accept a store-assigned order from the New Order Request screen. You can run
              unlimited deliveries at once.
            </Text>
            <ActionButton
              label="Waiting for Orders"
              variant="primary"
              onPress={() => router.push('/orders/new')}
              testID="dashboard-empty-open-orders"
              style={styles.emptyCta}
            />
          </View>
        )}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Waiting for orders</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open waiting for orders"
            onPress={() => router.push('/orders/new')}
            testID="dashboard-new-orders-link">
            <Text style={styles.link}>Open</Text>
          </Pressable>
        </View>

        {isCheckedIn ? (
          <View testID="dashboard-pending-slot">
            <WaitingForOrdersCard
              testID="dashboard-waiting-for-orders"
              liveNote={null}
            />
            {available.length > 0 ? (
              <ActionButton
                label="Open New Order Request"
                variant="secondary"
                onPress={() => openNextPendingRequest()}
                testID="dashboard-open-pending-request"
                style={styles.pendingRequestBtn}
              />
            ) : null}
          </View>
        ) : (
          <View style={styles.emptyOffers}>
            <Text style={styles.emptyTitle}>No assigned orders</Text>
            <Text style={styles.emptyBody}>
              Store assignments open as a full-screen New Order Request while you are on duty.
            </Text>
          </View>
        )}

        {isCheckedIn ? (
          <View style={styles.previewBox} testID="dashboard-preview-tools">
            <Text style={styles.previewTitle}>Preview tools</Text>
            <Text style={styles.previewBody}>
              Development only — opens the New Order Request screen (swipe Accept / Reject).
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Test Incoming Order"
              onPress={triggerTestIncomingOrder}
              style={({ pressed }) => [styles.previewBtn, pressed && styles.pressed]}
              testID="dashboard-test-incoming-order">
              <Text style={styles.previewBtnText}>Test incoming order</Text>
            </Pressable>
          </View>
        ) : null}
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingBottom: space.md,
    backgroundColor: colors.white,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
  },
  menuButton: {
    width: control.touch,
    height: control.touch,
    borderRadius: radii.sm,
    backgroundColor: colors.softBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  greetingBlock: {
    flex: 1,
    minWidth: 0,
  },
  greetingEyebrow: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  greetingTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.titleSm.size,
    lineHeight: typeScale.titleSm.line,
    color: colors.text,
  },
  greetingTitleCompact: {
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
  },
  bellButton: {
    width: control.touch,
    height: control.touch,
    borderRadius: radii.sm,
    backgroundColor: colors.softBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    gap: space.md,
  },
  sectionHeader: {
    marginTop: space.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.text,
  },
  link: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.primaryInk,
  },
  pendingRequestBtn: {
    marginTop: space.sm,
    alignSelf: 'stretch',
  },
  emptyActive: {
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    padding: space.xl,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    gap: space.sm,
  },
  emptyOffers: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    padding: space.xl,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    gap: space.xs,
  },
  emptyTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.text,
  },
  emptyBody: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  emptyCta: {
    marginTop: space.sm,
    alignSelf: 'stretch',
  },
  earningsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingHorizontal: space.lg,
    paddingVertical: space.lg,
  },
  earningsLead: {
    flex: 1.4,
    gap: space.xs,
  },
  earningsLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  earningsValue: {
    fontFamily: fonts.bold,
    fontSize: typeScale.display.size,
    lineHeight: typeScale.display.line,
    color: colors.text,
  },
  earningsMetaCol: {
    flex: 1,
    gap: space.xs,
  },
  earningsMeta: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  earningsMetaStrong: {
    fontFamily: fonts.bold,
    color: colors.text,
  },
  previewBox: {
    marginTop: space.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border,
    backgroundColor: colors.softBackground,
    padding: space.md,
    gap: space.sm,
  },
  previewTitle: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  previewBody: {
    fontFamily: fonts.regular,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
  },
  previewBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radii.xs,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  previewBtnText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  pressed: {
    opacity: 0.88,
  },
});
