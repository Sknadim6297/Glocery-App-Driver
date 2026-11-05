import { StyleSheet, Text, View } from 'react-native';

import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { colors, fonts, space, typeScale } from '@/constants/theme';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoOrders } from '@/context/DemoOrdersContext';

/**
 * Confirms a local force refresh initiated from the sidebar.
 * Does not claim a remote server sync.
 */
export default function ForceRefreshScreen() {
  const { isCheckedIn } = useDemoDuty();
  const { available } = useDemoOrders();

  return (
    <DriverScreenLayout title="Force Refresh">
      <View style={styles.wrap} testID="force-refresh-screen">
        <Text style={styles.heading}>Local data refreshed</Text>
        <Text style={styles.description}>
          Order offers were refreshed on this device from the sidebar action.
          {isCheckedIn
            ? ` ${available.length} offer${available.length === 1 ? '' : 's'} currently visible.`
            : ' Check in to load new order offers.'}
        </Text>
      </View>
    </DriverScreenLayout>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    paddingHorizontal: space.lg,
    paddingTop: space.xl,
    gap: space.sm,
    backgroundColor: colors.white,
  },
  heading: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: '#1C1C1C',
  },
  description: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
  },
});
