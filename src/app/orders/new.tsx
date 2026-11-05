import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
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

import { DeclineConfirmation } from '@/components/driver/DeclineConfirmation';
import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { OfferRadarTimer } from '@/components/orders/OfferRadarTimer';
import type { DemoOrderRequest } from '@/constants/dashboardDemo';
import { colors, control, fonts, radii, shadow, space, typeScale } from '@/constants/theme';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoOrders } from '@/context/DemoOrdersContext';
import { useDriverDrawer } from '@/context/DriverDrawerContext';

/**
 * Phase 5 — New Orders screen (frontend preview).
 * Accept / Decline update shared demo order state only — no live order API.
 */
export default function NewOrdersScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const compact = width < 360;
  const { isOpen, closeDrawer } = useDriverDrawer();
  const { isCheckedIn, checkInTime } = useDemoDuty();
  const { available, overview, busyOrderId, accept, decline, refresh, releaseBusy } = useDemoOrders();
  const [declineTarget, setDeclineTarget] = useState<string | null>(null);
  const [dutyHint, setDutyHint] = useState(false);
  const [activeHint, setActiveHint] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isOpen) {
        closeDrawer();
        return true;
      }
      if (declineTarget) {
        setDeclineTarget(null);
        return true;
      }
      if (router.canGoBack()) {
        router.back();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [isOpen, closeDrawer, declineTarget]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    refresh(isCheckedIn);
    setDutyHint(false);
    requestAnimationFrame(() => setRefreshing(false));
  }, [refresh, isCheckedIn]);

  const onAccept = useCallback(
    (orderId: string) => {
      if (!isCheckedIn) {
        setDutyHint(true);
        setActiveHint(false);
        return;
      }
      const result = accept(orderId, isCheckedIn);
      if (!result.ok) {
        if (result.reason === 'not_checked_in') {
          setDutyHint(true);
          setActiveHint(false);
        } else if (result.reason === 'active_exists') {
          setActiveHint(true);
          setDutyHint(false);
          router.push('/delivery/active');
        }
        return;
      }
      setDutyHint(false);
      setActiveHint(false);
      router.push('/delivery/active');
      releaseBusy();
    },
    [accept, isCheckedIn, releaseBusy],
  );

  const onConfirmDecline = useCallback(() => {
    if (!declineTarget) return;
    decline(declineTarget);
    setDeclineTarget(null);
  }, [decline, declineTarget]);

  return (
    <DriverScreenLayout
      title="New Orders"
      subtitle="Delivery requests waiting for you"
      headerRight={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Refresh order requests"
          onPress={onRefresh}
          disabled={refreshing}
          style={({ pressed }) => [styles.refreshBtn, (pressed || refreshing) && styles.pressed]}
          testID="new-orders-refresh">
          <View style={[styles.refreshIcon, refreshing && styles.refreshSpin]} />
        </Pressable>
      }>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          compact && styles.contentCompact,
          { paddingBottom: Math.max(insets.bottom, space.lg) + space.xl },
        ]}
        testID="new-orders-screen">
        {dutyHint ? (
          <View style={styles.offlineBanner} testID="new-orders-duty-banner">
            <Text style={styles.offlineBannerText}>
              Check in at your assigned store before accepting orders.
            </Text>
          </View>
        ) : null}

        {activeHint ? (
          <View style={styles.activeBanner} testID="new-orders-active-banner">
            <Text style={styles.activeBannerText}>
              Finish your current Active Delivery before accepting another request.
            </Text>
          </View>
        ) : null}



        <Text style={styles.sectionTitle}>Delivery requests</Text>

        {available.length === 0 ? (
          <View style={styles.emptyCard} testID="new-orders-empty">
            <View style={styles.emptyMark} />
            <Text style={styles.emptyTitle}>No orders available</Text>
            <Text style={styles.emptyBody}>
              No delivery requests waiting right now. Pull refresh when you are ready for the next
              batch.
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Refresh order requests"
              onPress={onRefresh}
              style={({ pressed }) => [styles.emptyBtn, pressed && styles.pressed]}
              testID="new-orders-empty-refresh">
              <Text style={styles.emptyBtnText}>Refresh</Text>
            </Pressable>
          </View>
        ) : (
          available.map((order) => (
            <OrderRequestCard
              key={order.id}
              order={order}
              disabled={busyOrderId != null}
              acceptDisabled={!isCheckedIn || busyOrderId != null}
              onAccept={() => onAccept(order.id)}
              onDecline={() => setDeclineTarget(order.id)}
            />
          ))
        )}
      </ScrollView>

      <DeclineConfirmation
        visible={declineTarget != null}
        orderId={declineTarget}
        onCancel={() => setDeclineTarget(null)}
        onConfirm={onConfirmDecline}
      />
    </DriverScreenLayout>
  );
}

function OverviewCard({
  value,
  label,
  accent = false,
  testID,
}: {
  value: string;
  label: string;
  accent?: boolean;
  testID?: string;
}) {
  return (
    <View style={[styles.statCard, accent && styles.statCardAccent]} testID={testID}>
      <Text style={[styles.statValue, accent && styles.statValueAccent]}>{value}</Text>
      <Text style={[styles.statLabel, accent && styles.statLabelAccent]}>{label}</Text>
    </View>
  );
}

function OrderRequestCard({
  order,
  disabled,
  acceptDisabled,
  onAccept,
  onDecline,
}: {
  order: DemoOrderRequest;
  disabled: boolean;
  acceptDisabled: boolean;
  onAccept: () => void;
  onDecline: () => void;
}) {
  return (
    <View style={styles.orderCard} testID={`new-order-${order.id}`}>
      <View style={styles.orderTop}>
        <View style={styles.orderIdBlock}>
          <Text style={styles.orderIdLabel}>Order</Text>
          <Text style={styles.orderId}>#{order.id}</Text>
        </View>
        <OfferRadarTimer
          deadlineAt={order.offerDeadlineAt}
          testID={`new-order-radar-${order.id}`}
        />
      </View>

      <View style={styles.timeline}>
        <View style={styles.timelineRail}>
          <View style={styles.timelineDotPickup} />
          <View style={styles.timelineLine} />
          <View style={styles.timelineDotDrop} />
        </View>
        <View style={styles.timelineCopy}>
          <View style={styles.timelineStop}>
            <Text style={styles.timelineLabel}>Pickup</Text>
            <Text style={styles.timelineStore} numberOfLines={1}>
              {order.pickup}
            </Text>
            <Text style={styles.timelineAddress} numberOfLines={2}>
              {order.pickupAddress}
            </Text>
          </View>
          <View style={styles.timelineStop}>
            <Text style={styles.timelineLabel}>Drop-off</Text>
            <Text style={styles.timelineStore} numberOfLines={2}>
              {order.dropoff}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.metaRow}>
        <Text style={styles.metaChip}>
          {order.itemCount} {order.itemCount === 1 ? 'item' : 'items'}
        </Text>
        <Text style={styles.metaChip}>{order.payment}</Text>
        {order.distance ? (
          <Text style={styles.metaChip} testID={`new-order-distance-${order.id}`}>
            {order.distance}
          </Text>
        ) : null}
        {order.payout ? (
          <Text style={styles.metaChipPayout} testID={`new-order-payout-${order.id}`}>
            {order.payout}
          </Text>
        ) : null}
      </View>

      <View style={styles.actionRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Decline order ${order.id}`}
          disabled={disabled}
          onPress={onDecline}
          style={({ pressed }) => [
            styles.declineBtn,
            disabled && styles.btnDisabled,
            pressed && !disabled && styles.pressed,
          ]}
          testID={`new-order-decline-${order.id}`}>
          <Text style={styles.declineText}>Decline</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Accept order ${order.id}`}
          disabled={acceptDisabled}
          onPress={onAccept}
          style={({ pressed }) => [
            styles.acceptBtn,
            acceptDisabled && styles.acceptDisabled,
            pressed && !acceptDisabled && styles.pressed,
          ]}
          testID={`new-order-accept-${order.id}`}>
          <Text style={[styles.acceptText, acceptDisabled && styles.acceptTextDisabled]}>
            Accept
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    gap: space.md,
  },
  contentCompact: {
    paddingHorizontal: space.md,
  },
  refreshBtn: {
    width: control.touch,
    height: control.touch,
    borderRadius: radii.sm,
    backgroundColor: colors.softYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  refreshIcon: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: colors.primaryInk,
    borderTopColor: 'transparent',
  },
  refreshSpin: {
    opacity: 0.55,
  },
  statusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radii.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    gap: space.md,
  },
  statusOnline: {
    backgroundColor: colors.onlineWash,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  statusDotOn: {
    backgroundColor: colors.success,
  },
  statusCopy: {
    flex: 1,
    gap: 2,
    minWidth: 0,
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
  offlineBanner: {
    backgroundColor: '#FDECEC',
    borderRadius: radii.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderWidth: 1,
    borderColor: '#F5C2C5',
  },
  offlineBannerText: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.danger,
  },
  activeBanner: {
    backgroundColor: colors.softYellow,
    borderRadius: radii.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  activeBannerText: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.primaryInk,
  },
  sectionTitle: {
    marginTop: space.xs,
    fontFamily: fonts.extrabold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.text,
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
    paddingVertical: space.md,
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
    marginTop: 4,
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  statLabelAccent: {
    color: colors.primaryInk,
  },
  orderCard: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    padding: space.lg,
    gap: space.md,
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
  orderIdBlock: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  orderIdLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  orderId: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.text,
  },
  statusChip: {
    backgroundColor: colors.softYellow,
    paddingHorizontal: space.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  statusChipText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.primaryInk,
  },
  timeline: {
    flexDirection: 'row',
    gap: space.md,
  },
  timelineRail: {
    width: 14,
    alignItems: 'center',
    paddingTop: 4,
  },
  timelineDotPickup: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.primary,
    borderWidth: 2,
    borderColor: colors.primaryInk,
  },
  timelineLine: {
    flex: 1,
    width: 2,
    minHeight: 28,
    marginVertical: 4,
    backgroundColor: colors.border,
    borderRadius: 1,
  },
  timelineDotDrop: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.ink,
  },
  timelineCopy: {
    flex: 1,
    minWidth: 0,
    gap: space.md,
  },
  timelineStop: {
    gap: 2,
  },
  timelineLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  timelineStore: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
  },
  timelineAddress: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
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
  metaChipPayout: {
    fontFamily: fonts.bold,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.primaryInk,
    backgroundColor: colors.softYellow,
    paddingHorizontal: space.sm,
    paddingVertical: 4,
    borderRadius: radii.pill,
    overflow: 'hidden',
  },
  actionRow: {
    flexDirection: 'row',
    gap: space.sm,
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
  acceptTextDisabled: {
    color: colors.textSecondary,
  },
  btnDisabled: {
    opacity: 0.55,
  },
  emptyCard: {
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    padding: space.xl,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    gap: space.sm,
    ...shadow.soft,
  },
  emptyMark: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.softYellow,
    marginBottom: space.xs,
    borderWidth: 3,
    borderColor: colors.primary,
  },
  emptyTitle: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.text,
    textAlign: 'center',
  },
  emptyBody: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  emptyBtn: {
    marginTop: space.sm,
    minHeight: 44,
    paddingHorizontal: space.xl,
    borderRadius: radii.sm,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBtnText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.ink,
  },
  pressed: {
    opacity: 0.88,
  },
});
