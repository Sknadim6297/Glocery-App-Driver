import { Redirect, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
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

import { OfferRadarTimer } from '@/components/orders/OfferRadarTimer';
import { DriverSidebar } from '@/components/sidebar/DriverSidebar';
import {
  DELIVERY_STAGE_LABELS,
  DEMO_TODAY_STATS,
  getDeliveryProgress,
} from '@/constants/dashboardDemo';
import { colors, control, fonts, radii, shadow, space, typeScale } from '@/constants/theme';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoOrders } from '@/context/DemoOrdersContext';
import { useDemoSession } from '@/context/DemoSessionContext';
import { useDriverDrawer } from '@/context/DriverDrawerContext';
import { useIncomingOrderAlert } from '@/context/IncomingOrderAlertContext';
import { resolveAccessRedirect } from '@/navigation/accessGuard';

const QUICK_ACTIONS = [
  { id: 'orders', label: 'Orders', href: '/orders/new' as const },
  { id: 'earnings', label: 'Earnings', href: '/earnings' as const },
  { id: 'history', label: 'History', href: '/orders/history' as const },
  { id: 'support', label: 'Support', href: '/support' as const },
] as const;

/**
 * Phase 4 premium Driver Dashboard — frontend UI preview.
 * Sidebar handles primary navigation; no competing bottom tab bar.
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
    latestAcceptedId,
    busyOrderId,
    activeDelivery,
    accept,
    decline,
    releaseBusy,
  } = useDemoOrders();
  const { triggerTestIncomingOrder } = useIncomingOrderAlert();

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

  function onDecline(id: string) {
    decline(id);
  }

  function onAccept(id: string) {
    if (!isCheckedIn) return;
    const result = accept(id, isCheckedIn);
    if (!result.ok) {
      if (result.reason === 'active_exists') {
        router.push('/delivery/active');
      }
      return;
    }
    router.push('/delivery/active');
    releaseBusy();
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
          <View style={styles.menuBars}>
            <View style={styles.menuBar} />
            <View style={styles.menuBar} />
            <View style={styles.menuBar} />
          </View>
        </Pressable>

        <View style={styles.greetingBlock}>
          <Text style={styles.greetingEyebrow}>Good day</Text>
          <Text style={[styles.greetingTitle, compact && styles.greetingTitleCompact]} numberOfLines={1}>
            Ready to deliver?
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Notifications"
          style={({ pressed }) => [styles.bellButton, pressed && styles.pressed]}
          testID="dashboard-notifications">
          <View style={styles.bellBody} />
          <View style={styles.bellDot} />
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, space.lg) + space.xl },
        ]}>
        {isCheckedIn ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Test Incoming Order"
            onPress={triggerTestIncomingOrder}
            style={({ pressed }) => [styles.testIncomingBtn, pressed && styles.pressed]}
            testID="dashboard-test-incoming-order">
            <Text style={styles.testIncomingBtnText}>Test Incoming Order</Text>
          </Pressable>
        ) : null}

        <View style={[styles.statusCard, styles.statusOnline]} testID="dashboard-duty-status">
          <View style={styles.statusCopy}>
            <Text style={[styles.statusTitle, styles.statusTitleOn]}>On store duty</Text>
            <Text style={styles.statusSubtitle}>
              {assignedStore.name}
              {checkInTime ? ` · since ${checkInTime}` : ''}
            </Text>
          </View>
          <View style={styles.dutyChip}>
            <Text style={styles.dutyChipText}>Checked in</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Today&apos;s overview</Text>
        <View style={styles.statsRow}>
          <StatCard value={DEMO_TODAY_STATS.deliveries} label="Today's Deliveries" />
          <StatCard value={DEMO_TODAY_STATS.earnings} label="Today's Earnings" accent />
          <StatCard value={DEMO_TODAY_STATS.pending} label="Pending" />
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitleInline}>Active Delivery</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open active delivery"
            onPress={() => router.push('/delivery/active')}
            testID="dashboard-active-delivery-link">
            <Text style={styles.link}>View</Text>
          </Pressable>
        </View>

        {activeDelivery ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open active delivery"
            onPress={() => router.push('/delivery/active')}
            style={({ pressed }) => [styles.activeCard, pressed && styles.pressed]}
            testID="dashboard-active-delivery">
            <View style={styles.activeTop}>
              <View>
                <Text style={styles.activeId}>Order #{activeDelivery.id}</Text>
                <Text style={styles.activeStatus}>
                  {DELIVERY_STAGE_LABELS[activeDelivery.stage]}
                </Text>
              </View>
              {activeDelivery.eta ? (
                <View style={styles.etaChip}>
                  <Text style={styles.etaText}>{activeDelivery.eta}</Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.activeDrop} numberOfLines={1}>
              Drop · {activeDelivery.dropoff}
            </Text>
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  { width: `${getDeliveryProgress(activeDelivery.stage) * 100}%` },
                ]}
              />
            </View>
            {latestAcceptedId ? (
              <Text style={styles.acceptedNote}>Accepted request #{latestAcceptedId}</Text>
            ) : null}
          </Pressable>
        ) : (
          <View style={styles.emptyCard} testID="dashboard-active-empty">
            <Text style={styles.emptyTitle}>No active delivery</Text>
            <Text style={styles.emptyBody}>
              No active trip right now. Accept a new request when you are free.
            </Text>
          </View>
        )}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitleInline}>New Orders</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="See all new orders"
            onPress={() => router.push('/orders/new')}
            testID="dashboard-new-orders-link">
            <Text style={styles.link}>See all</Text>
          </Pressable>
        </View>

        {available.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No open requests</Text>
            <Text style={styles.emptyBody}>No new orders right now. Check New Orders for updates.</Text>
          </View>
        ) : (
          available.slice(0, 2).map((order) => (
            <View key={order.id} style={styles.orderCard} testID={`dashboard-order-${order.id}`}>
              <View style={styles.orderTop}>
                <View style={styles.orderTopCopy}>
                  <Text style={styles.orderId}>#{order.id}</Text>
                  {order.payout ? <Text style={styles.orderPayout}>{order.payout}</Text> : null}
                </View>
                <OfferRadarTimer
                  deadlineAt={order.offerDeadlineAt}
                  compact
                  testID={`dashboard-radar-${order.id}`}
                />
              </View>
              <RouteRow label="Pickup" value={order.pickup} />
              <RouteRow label="Drop-off" value={order.dropoff} />
              <View style={styles.metaRow}>
                {order.distance ? <Text style={styles.metaChip}>{order.distance}</Text> : null}
                {order.eta ? <Text style={styles.metaChip}>{order.eta}</Text> : null}
                <Text style={styles.metaChip}>{order.payment}</Text>
              </View>
              <View style={styles.actionRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Decline order ${order.id}`}
                  disabled={busyOrderId != null}
                  onPress={() => onDecline(order.id)}
                  style={({ pressed }) => [
                    styles.declineBtn,
                    busyOrderId != null && styles.btnDisabled,
                    pressed && busyOrderId == null && styles.pressed,
                  ]}
                  testID={`dashboard-decline-${order.id}`}>
                  <Text style={styles.declineText}>Decline</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Accept order ${order.id}`}
                  disabled={!isCheckedIn || busyOrderId != null}
                  onPress={() => onAccept(order.id)}
                  style={({ pressed }) => [
                    styles.acceptBtn,
                    (!isCheckedIn || busyOrderId != null) && styles.acceptDisabled,
                    pressed && isCheckedIn && busyOrderId == null && styles.pressed,
                  ]}
                  testID={`dashboard-accept-${order.id}`}>
                  <Text style={styles.acceptText}>Accept</Text>
                </Pressable>
              </View>
            </View>
          ))
        )}

        <Text style={styles.sectionTitle}>Quick actions</Text>
        <View style={styles.quickGrid}>
          {QUICK_ACTIONS.map((action) => (
            <Pressable
              key={action.id}
              accessibilityRole="button"
              accessibilityLabel={action.label}
              onPress={() => router.push(action.href)}
              style={({ pressed }) => [styles.quickCard, pressed && styles.pressed]}
              testID={`dashboard-quick-${action.id}`}>
              <View style={styles.quickAccent} />
              <Text style={styles.quickLabel}>{action.label}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>

      <DriverSidebar />
    </View>
  );
}

function StatCard({
  value,
  label,
  accent = false,
}: {
  value: string;
  label: string;
  accent?: boolean;
}) {
  return (
    <View style={[styles.statCard, accent && styles.statCardAccent]}>
      <Text style={[styles.statValue, accent && styles.statValueAccent]}>{value}</Text>
      <Text style={[styles.statLabel, accent && styles.statLabelAccent]}>{label}</Text>
    </View>
  );
}

function RouteRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.routeRow}>
      <Text style={styles.routeLabel}>{label}</Text>
      <Text style={styles.routeValue} numberOfLines={1}>
        {value}
      </Text>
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
    backgroundColor: colors.softYellow,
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
    fontFamily: fonts.extrabold,
    fontSize: 20,
    lineHeight: 26,
    color: colors.text,
  },
  greetingTitleCompact: {
    fontSize: 18,
    lineHeight: 24,
  },
  bellButton: {
    width: control.touch,
    height: control.touch,
    borderRadius: radii.sm,
    backgroundColor: colors.softYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellBody: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: colors.primaryInk,
  },
  bellDot: {
    position: 'absolute',
    top: 10,
    right: 11,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.danger,
  },
  content: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    gap: space.md,
  },
  statusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: radii.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.lg,
    gap: space.md,
  },
  testIncomingBtn: {
    alignSelf: 'flex-start',
    backgroundColor: colors.primary,
    borderRadius: radii.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  testIncomingBtnText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.ink,
  },
  statusOnline: {
    backgroundColor: colors.onlineWash,
  },
  statusCopy: {
    flex: 1,
    gap: 2,
  },
  statusTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
  },
  statusTitleOn: {
    color: colors.onlineTitle,
  },
  statusSubtitle: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  dutyChip: {
    backgroundColor: colors.primary,
    paddingHorizontal: space.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  dutyChipText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.micro.size,
    color: colors.ink,
  },
  sectionTitle: {
    marginTop: space.xs,
    fontFamily: fonts.extrabold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.text,
  },
  sectionHeader: {
    marginTop: space.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitleInline: {
    fontFamily: fonts.extrabold,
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
  statsRow: {
    flexDirection: 'row',
    gap: space.sm,
  },
  statCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: colors.white,
    borderRadius: radii.md,
    paddingVertical: space.lg,
    paddingHorizontal: space.sm,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    ...shadow.soft,
  },
  statCardAccent: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  statValue: {
    fontFamily: fonts.extrabold,
    fontSize: 20,
    lineHeight: 24,
    color: colors.text,
  },
  statValueAccent: {
    color: colors.ink,
  },
  statLabel: {
    marginTop: 2,
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  statLabelAccent: {
    color: colors.primaryInk,
  },
  activeCard: {
    backgroundColor: colors.ink,
    borderRadius: radii.lg,
    padding: space.lg,
    gap: space.sm,
    ...shadow.fab,
  },
  activeTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: space.md,
  },
  activeId: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: 'rgba(255,255,255,0.7)',
  },
  activeStatus: {
    marginTop: 2,
    fontFamily: fonts.extrabold,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.white,
  },
  etaChip: {
    backgroundColor: colors.primary,
    paddingHorizontal: space.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  etaText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.ink,
  },
  activeDrop: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: 'rgba(255,255,255,0.65)',
  },
  progressTrack: {
    marginTop: space.xs,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.16)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: colors.primary,
    borderRadius: 3,
  },
  acceptedNote: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.brightYellow,
  },
  orderCard: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    padding: space.lg,
    gap: space.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    ...shadow.card,
  },
  orderTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: space.md,
  },
  orderTopCopy: {
    flex: 1,
    gap: 2,
  },
  orderId: {
    fontFamily: fonts.bold,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.text,
  },
  orderPayout: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.primaryInk,
  },
  routeRow: {
    gap: 2,
  },
  routeLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  routeValue: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
    marginTop: space.xs,
  },
  metaChip: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
    backgroundColor: colors.softBackground,
    paddingHorizontal: space.sm,
    paddingVertical: 4,
    borderRadius: radii.pill,
    overflow: 'hidden',
  },
  actionRow: {
    flexDirection: 'row',
    gap: space.sm,
    marginTop: space.sm,
  },
  declineBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.softBackground,
    borderWidth: 1,
    borderColor: colors.border,
  },
  declineText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  acceptBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  acceptDisabled: {
    backgroundColor: colors.borderSubtle,
  },
  acceptText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.ink,
  },
  btnDisabled: {
    opacity: 0.55,
  },
  emptyCard: {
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
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  quickCard: {
    width: '47.5%',
    flexGrow: 1,
    minWidth: 140,
    backgroundColor: colors.white,
    borderRadius: radii.md,
    paddingVertical: space.lg,
    paddingHorizontal: space.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    overflow: 'hidden',
    ...shadow.soft,
  },
  quickAccent: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 3,
    backgroundColor: colors.primary,
  },
  quickLabel: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.text,
    paddingLeft: space.sm,
  },
  pressed: {
    opacity: 0.88,
  },
});
