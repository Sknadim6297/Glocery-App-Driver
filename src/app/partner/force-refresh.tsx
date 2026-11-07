import { StyleSheet, Text, View } from 'react-native';

import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';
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
        <View style={styles.card}>
          <Text style={styles.badge}>Local only</Text>
          <Text style={styles.heading}>Local data refreshed</Text>
          <Text style={styles.description}>
            Order offers were refreshed on this device from the sidebar action.
            {isCheckedIn
              ? ` ${available.length} offer${available.length === 1 ? '' : 's'} currently visible.`
              : ' Check in to load new order offers.'}
          </Text>
          <Text style={styles.note}>No remote sync is claimed.</Text>
        </View>
      </View>
    </DriverScreenLayout>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    paddingHorizontal: space.lg,
    paddingTop: space.lg,
    backgroundColor: colors.cream,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: space.xl,
    gap: space.sm,
  },
  badge: {
    alignSelf: 'flex-start',
    fontFamily: fonts.semibold,
    fontSize: typeScale.micro.size,
    color: colors.primaryInk,
    backgroundColor: colors.softYellow,
    overflow: 'hidden',
    paddingHorizontal: space.sm,
    paddingVertical: 4,
    borderRadius: radii.xs,
  },
  heading: {
    fontFamily: fonts.bold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.text,
  },
  description: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
  },
  note: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
});
