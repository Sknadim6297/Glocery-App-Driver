import { Feather } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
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

import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { OrderOfferCard } from '@/components/orders/OrderOfferCard';
import { WaitingForOrdersCard } from '@/components/orders/WaitingForOrdersCard';
import { ActionButton } from '@/components/ui/ActionButton';
import { colors, control, fonts, radii, space, typeScale } from '@/constants/theme';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoOrders } from '@/context/DemoOrdersContext';
import { useDriverDrawer } from '@/context/DriverDrawerContext';
import { useIncomingOrderAlert } from '@/context/IncomingOrderAlertContext';
import { RUNNING_ORDERS_HREF } from '@/orders/runningOrderNav';

/**
 * Waiting for Orders — assignments are accepted only via full-screen New Order Request.
 * No order-private details or Accept/Decline cards here.
 */
export default function NewOrdersScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const compact = width < 360;
  const { isOpen, closeDrawer } = useDriverDrawer();
  const { isCheckedIn } = useDemoDuty();
  const { available, runningCount, refresh, liveAssignmentsNote } = useDemoOrders();
  const { openNextPendingRequest } = useIncomingOrderAlert();
  const [dutyHint, setDutyHint] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!isCheckedIn) return;
      void refresh(true);
    }, [isCheckedIn, refresh]),
  );

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isOpen) {
        closeDrawer();
        return true;
      }
      if (router.canGoBack()) {
        router.back();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [isOpen, closeDrawer]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    setDutyHint(false);
    void Promise.resolve(refresh(isCheckedIn)).finally(() => setRefreshing(false));
  }, [refresh, isCheckedIn]);

  const onOpenRequest = useCallback(() => {
    if (!isCheckedIn) {
      setDutyHint(true);
      return;
    }
    const opened = openNextPendingRequest();
    if (!opened) setDutyHint(false);
  }, [isCheckedIn, openNextPendingRequest]);

  return (
    <DriverScreenLayout
      title="Waiting for Orders"
      subtitle="New assignments open as a full-screen request"
      headerRight={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Refresh assigned orders"
          onPress={onRefresh}
          disabled={refreshing}
          style={({ pressed }) => [styles.refreshBtn, (pressed || refreshing) && styles.pressed]}
          testID="new-orders-refresh">
          <Feather
            name="refresh-cw"
            size={20}
            color={refreshing ? colors.textSecondary : colors.ink}
          />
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
              Check in at your assigned store before accepting an order.
            </Text>
          </View>
        ) : null}

        <View style={styles.countRow}>
          <Text style={styles.sectionTitle}>Assignment queue</Text>
          <Text style={styles.countMeta} testID="new-orders-pending-count">
            {available.length} pending
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open running orders"
          onPress={() => router.push(RUNNING_ORDERS_HREF)}
          style={({ pressed }) => [styles.runningStrip, pressed && styles.pressed]}
          testID="new-orders-running-link">
          <Text style={styles.runningStripText}>
            Running orders · {runningCount}
          </Text>
          <Feather name="chevron-right" size={18} color={colors.primaryInk} />
        </Pressable>

        {liveAssignmentsNote ? (
          <Text style={styles.liveNote} testID="new-orders-live-note">
            {liveAssignmentsNote}
          </Text>
        ) : null}

        {isCheckedIn ? (
          <View testID="new-orders-waiting-block">
            {available.length === 0 ? (
              <>
                <WaitingForOrdersCard
                  testID="new-orders-waiting-for-orders"
                  liveNote={liveAssignmentsNote}
                />
                <Text style={styles.privacyNote} testID="new-orders-privacy-note">
                  Customer contact and full address appear only after you accept.
                </Text>
                <ActionButton
                  label="Refresh assignments"
                  variant="secondary"
                  onPress={onRefresh}
                  testID="new-orders-empty-refresh"
                  style={styles.emptyBtn}
                />
              </>
            ) : (
              <>
                <Text style={styles.privacyNote} testID="new-orders-privacy-note">
                  Assignment summary only — accept or reject on the request screen.
                </Text>
                {available.map((order) => (
                  <OrderOfferCard
                    key={order.id}
                    order={order}
                    showActions={false}
                    compact
                    testID={`new-orders-offer-${order.id}`}
                  />
                ))}
                <ActionButton
                  label="Open New Order Request"
                  variant="primary"
                  onPress={onOpenRequest}
                  testID="new-orders-open-request"
                  style={styles.emptyBtn}
                />
                <ActionButton
                  label="Refresh"
                  variant="secondary"
                  onPress={onRefresh}
                  testID="new-orders-refresh-list"
                />
              </>
            )}
          </View>
        ) : (
          <View style={styles.emptyCard} testID="new-orders-empty">
            <View style={styles.emptyMark}>
              <Feather name="package" size={24} color={colors.textSecondary} />
            </View>
            <Text style={styles.emptyTitle}>Check in to receive orders</Text>
            <Text style={styles.emptyBody}>
              Store assignments open as a full-screen New Order Request while you are on duty.
            </Text>
          </View>
        )}
      </ScrollView>
    </DriverScreenLayout>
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
    backgroundColor: colors.softBackground,
    alignItems: 'center',
    justifyContent: 'center',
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
  liveNote: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  runningStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.softBackground,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  runningStripText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.primaryInk,
  },
  countRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: space.md,
  },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.text,
  },
  countMeta: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  emptyCard: {
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    padding: space.xl,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    gap: space.sm,
  },
  emptyMark: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.softBackground,
    marginBottom: space.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontFamily: fonts.bold,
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
    alignSelf: 'stretch',
  },
  privacyNote: {
    marginTop: space.sm,
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.88,
  },
});
