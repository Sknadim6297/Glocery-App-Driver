import { useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { EarningPanel, type EarningPeriod } from '@/components/screens/EarningPanel';
import { colors, fonts, space, typeScale } from '@/constants/theme';
import { useCodLedger } from '@/context/CodLedgerContext';

/** My Earnings — premium earnings desk with UI-preview data. */
export default function EarningsScreen() {
  const [period, setPeriod] = useState<EarningPeriod>('Today');
  const { cashInHandLabel, pendingSettlementLabel } = useCodLedger();

  return (
    <DriverScreenLayout title="My Earnings">
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}>
        <Text style={styles.badge}>Driver earnings and recent payouts</Text>
        <EarningPanel
          period={period}
          onPeriodChange={setPeriod}
          codCashInHandLabel={cashInHandLabel}
          codPendingLabel={pendingSettlementLabel}
        />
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
