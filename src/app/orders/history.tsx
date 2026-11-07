import { ScrollView, StyleSheet, Text } from 'react-native';

import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { HistoryPanel } from '@/components/screens/HistoryPanel';
import { colors, fonts, space, typeScale } from '@/constants/theme';
import { useDemoOrders } from '@/context/DemoOrdersContext';

/** Delivery History — shared demo history including Active Delivery completions. */
export default function DeliveryHistoryScreen() {
  const { history } = useDemoOrders();

  return (
    <DriverScreenLayout title="Delivery History">
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        testID="delivery-history-screen">
        <Text style={styles.badge}>Delivered, returned, failed, and declined trips</Text>
        <HistoryPanel entries={history} />
      </ScrollView>
    </DriverScreenLayout>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: space.lg,
    gap: space.md,
    paddingBottom: space.xxl,
  },
  badge: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
});
