import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo } from 'react';
import {
  BackHandler,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { ProductThumb } from '@/components/orders/ProductThumb';
import { ActionButton } from '@/components/ui/ActionButton';
import {
  DELIVERY_STAGE_LABELS,
  type DemoActiveDelivery,
} from '@/constants/dashboardDemo';
import { colors, control, fonts, radii, space, typeScale } from '@/constants/theme';
import { useDemoOrders } from '@/context/DemoOrdersContext';
import { useDriverDrawer } from '@/context/DriverDrawerContext';
import { RETURN_STAGE_LABELS } from '@/orders/failedDelivery';
import {
  canRevealCustomerDeliveryDetails,
  previewRunningOrderItem,
} from '@/orders/mockDeliveryServices';
import { deliveryActiveHref } from '@/orders/runningOrderNav';

function runningOrderStatusLabel(order: DemoActiveDelivery): string {
  if (order.returnFlow && order.returnFlow.stage !== 'return_completed') {
    return `Returning · ${RETURN_STAGE_LABELS[order.returnFlow.stage]}`;
  }
  if (order.issue && !order.returnFlow) {
    return `Issue · ${DELIVERY_STAGE_LABELS[order.stage]}`;
  }
  return DELIVERY_STAGE_LABELS[order.stage];
}

/**
 * Running Orders — unlimited in-progress deliveries.
 * Selection opens Active Delivery for that explicit order id.
 */
export default function RunningOrdersScreen() {
  const insets = useSafeAreaInsets();
  const { isOpen, closeDrawer } = useDriverDrawer();
  const { runningOrderIds, runningById, runningCount, selectedOrderId, selectOrder } =
    useDemoOrders();

  const orders = useMemo(
    () =>
      runningOrderIds
        .map((id) => runningById[id])
        .filter((order): order is DemoActiveDelivery => order != null),
    [runningOrderIds, runningById],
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

  const openOrder = useCallback(
    (orderId: string) => {
      if (!runningById[orderId]) return;
      selectOrder(orderId);
      router.push(deliveryActiveHref(orderId));
    },
    [runningById, selectOrder],
  );

  const renderItem = useCallback(
    ({ item }: { item: DemoActiveDelivery }) => {
      const selected = item.id === selectedOrderId;
      const preview = previewRunningOrderItem(item);
      const dropoffVisible = canRevealCustomerDeliveryDetails(item);
      return (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Open running order ${item.id}`}
          onPress={() => openOrder(item.id)}
          style={({ pressed }) => [
            styles.row,
            selected && styles.rowSelected,
            pressed && styles.pressed,
          ]}
          testID={`running-order-${item.id}`}>
          <ProductThumb
            imageUrl={preview?.imageUrl}
            size={40}
            label={preview?.name ?? `Order ${item.id}`}
            testID={`running-thumb-${item.id}`}
          />
          <View style={styles.rowCopy}>
            <Text style={styles.orderId}>Order #{item.id}</Text>
            <Text style={styles.summary} numberOfLines={1} testID={`running-store-${item.id}`}>
              {item.pickup}
            </Text>
            {dropoffVisible ? (
              <Text style={styles.summary} numberOfLines={1}>
                {item.dropoff}
              </Text>
            ) : null}
            <Text style={styles.stage}>{runningOrderStatusLabel(item)}</Text>
          </View>
          <View style={styles.rowAction}>
            <Text style={styles.resume}>{selected ? 'Selected' : 'Resume'}</Text>
            <MaterialCommunityIcons name="chevron-right" size={22} color={colors.primaryInk} />
          </View>
        </Pressable>
      );
    },
    [openOrder, selectedOrderId],
  );

  return (
    <DriverScreenLayout
      title="Running Orders"
      subtitle={runningCount === 0 ? 'No deliveries in progress' : `${runningCount} in progress`}>
      <FlatList
        data={orders}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        contentContainerStyle={[
          styles.list,
          { paddingBottom: Math.max(insets.bottom, space.lg) + space.xl },
          orders.length === 0 && styles.listEmpty,
        ]}
        initialNumToRender={12}
        windowSize={10}
        removeClippedSubviews
        testID="running-orders-screen"
        ListEmptyComponent={
          <View style={styles.emptyCard} testID="running-orders-empty">
            <View style={styles.emptyMark}>
              <MaterialCommunityIcons name="package-variant-closed" size={28} color={colors.primaryInk} />
            </View>
            <Text style={styles.emptyTitle}>No running orders</Text>
            <Text style={styles.emptyBody}>
              Accept a store-assigned order to start a delivery. You can run unlimited orders at once.
            </Text>
            <ActionButton
              label="Open New Orders"
              variant="primary"
              onPress={() => router.push('/orders/new')}
              testID="running-orders-open-new"
              style={styles.emptyBtn}
            />
          </View>
        }
      />
    </DriverScreenLayout>
  );
}

const styles = StyleSheet.create({
  list: {
    padding: space.lg,
    gap: space.sm,
  },
  listEmpty: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: control.touch + space.md,
  },
  rowSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.softBackground,
  },
  rowCopy: {
    flex: 1,
    gap: 2,
  },
  orderId: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
  },
  summary: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  stage: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.primaryInk,
    marginTop: 2,
  },
  rowAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  resume: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.primaryInk,
  },
  emptyCard: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: space.xl,
    gap: space.sm,
  },
  emptyMark: {
    width: 52,
    height: 52,
    borderRadius: radii.sm,
    backgroundColor: colors.softBackground,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.xs,
  },
  emptyTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.title.size,
    lineHeight: typeScale.title.line,
    color: colors.text,
    textAlign: 'center',
  },
  emptyBody: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  emptyBtn: {
    alignSelf: 'stretch',
    marginTop: space.sm,
  },
  pressed: {
    opacity: 0.88,
  },
});
