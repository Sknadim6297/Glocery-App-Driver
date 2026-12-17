import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getIncomingAssignmentKey } from '@/api/auth/mapDriverAssignments';
import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { OrderOfferCard } from '@/components/orders/OrderOfferCard';
import { ActionButton } from '@/components/ui/ActionButton';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoOrders } from '@/context/DemoOrdersContext';
import { useDriverDrawer } from '@/context/DriverDrawerContext';
import { useIncomingOrderAlert } from '@/context/IncomingOrderAlertContext';

export default function NewOrdersScreen() {
  const insets = useSafeAreaInsets();
  const { isOpen, closeDrawer } = useDriverDrawer();
  const { isCheckedIn } = useDemoDuty();
  const { available, refresh } = useDemoOrders();
  const { openNextPendingRequest } = useIncomingOrderAlert();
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

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refresh(isCheckedIn);
    } finally {
      setRefreshing(false);
    }
  }, [isCheckedIn, refresh]);

  const bottomPadding = Math.max(insets.bottom, space.lg);
  const refreshButton = (
    <ActionButton
      label="Refresh Orders"
      variant="secondary"
      onPress={onRefresh}
      disabled={refreshing}
      testID="new-orders-refresh"
      style={styles.refresh}
    />
  );

  return (
    <DriverScreenLayout title="Waiting for Orders">
      {isCheckedIn && available.length > 0 ? (
        <ScrollView
          contentContainerStyle={[styles.orderList, { paddingBottom: bottomPadding }]}
          testID="new-orders-screen">
          {available.map((order) => (
            <OrderOfferCard
              key={getIncomingAssignmentKey(order)}
              order={order}
              showActions={false}
              compact
              testID={`new-orders-offer-${order.id}`}
            />
          ))}
          <ActionButton
            label="Open New Order Request"
            onPress={openNextPendingRequest}
            testID="new-orders-open-request"
          />
          {refreshButton}
        </ScrollView>
      ) : (
        <View
          style={[styles.content, { paddingBottom: bottomPadding }]}
          testID="new-orders-screen">
          <View style={styles.loader} testID="new-orders-waiting-for-orders">
            <ActivityIndicator size="large" color={colors.primaryInk} accessible={false} />
          </View>
          <Text accessibilityRole="header" style={styles.heading}>Waiting for Orders</Text>
          {refreshButton}
        </View>
      )}
    </DriverScreenLayout>
  );
}

const styles = StyleSheet.create({
  orderList: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    gap: space.md,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.lg,
    paddingHorizontal: space.lg,
    paddingTop: space.lg,
  },
  loader: {
    width: 72,
    height: 72,
    borderRadius: radii.pill,
    backgroundColor: colors.softBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: {
    fontFamily: fonts.bold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.text,
    textAlign: 'center',
  },
  refresh: {
    minWidth: 160,
  },
});
