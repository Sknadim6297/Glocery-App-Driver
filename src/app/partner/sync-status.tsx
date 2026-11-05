import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { colors, fonts, space, typeScale } from '@/constants/theme';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoOrders } from '@/context/DemoOrdersContext';

/** Local sync status — no external server connection claimed. */
export default function SyncStatusScreen() {
  const { isCheckedIn, dutyStatus } = useDemoDuty();
  const { available, activeDelivery, history } = useDemoOrders();

  const statusLine = useMemo(() => {
    if (!isCheckedIn) return 'Checked out · order feed paused';
    if (activeDelivery) return `Checked in · active delivery #${activeDelivery.id}`;
    return `Checked in · ${available.length} open offer${available.length === 1 ? '' : 's'}`;
  }, [isCheckedIn, activeDelivery, available.length]);

  return (
    <DriverScreenLayout title="Sync Status">
      <View style={styles.wrap} testID="sync-status-screen">
        <Text style={styles.heading}>Sync Status</Text>
        <Text style={styles.description}>{statusLine}</Text>
        <Text style={styles.meta}>Duty: {dutyStatus === 'checked_in' ? 'Checked in' : 'Checked out'}</Text>
        <Text style={styles.meta}>History entries: {history.length}</Text>
        <Text style={styles.note}>
          This status reflects local app state only. No remote sync is claimed.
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
  meta: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: '#1C1C1C',
  },
  note: {
    marginTop: space.md,
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
});
