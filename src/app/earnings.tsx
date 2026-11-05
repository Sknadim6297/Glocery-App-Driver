import { useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { EarningPanel, type EarningPeriod } from '@/components/screens/EarningPanel';
import { colors, fonts, space, typeScale } from '@/constants/theme';

/** My Earnings — premium earnings desk with UI-preview data. */
export default function EarningsScreen() {
  const [period, setPeriod] = useState<EarningPeriod>('Today');

  return (
    <DriverScreenLayout title="My Earnings">
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}>
        <Text style={styles.badge}>Today&apos;s Earnings and recent payouts</Text>
        <EarningPanel period={period} onPeriodChange={setPeriod} />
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
