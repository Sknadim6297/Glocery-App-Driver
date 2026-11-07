import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { EarningPanel, type EarningPeriod } from '@/components/screens/EarningPanel';
import { colors, fonts, space, typeScale } from '@/constants/theme';
import { useCodLedger } from '@/context/CodLedgerContext';
import { useDemoOrders } from '@/context/DemoOrdersContext';
import { buildEarningsSummary } from '@/finance/earnings';

/** Finance dashboard — local earnings + COD overview from recorded events only. */
export default function EarningsScreen() {
  const [period, setPeriod] = useState<EarningPeriod>('today');
  const { history } = useDemoOrders();
  const {
    cashInHandLabel,
    pendingSettlementLabel,
    settledAmountLabel,
    todaysCodCollectedLabel,
    handoverSubmittedLabel,
    cashierConfirmedLabel,
  } = useCodLedger();

  const summary = useMemo(() => buildEarningsSummary(history), [history]);

  return (
    <DriverScreenLayout title="Finance">
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        testID="finance-screen">
        <Text style={styles.badge}>
          Driver earnings and store COD obligations stay separate
        </Text>
        <EarningPanel
          period={period}
          onPeriodChange={setPeriod}
          summary={summary}
          codCashInHandLabel={cashInHandLabel}
          todaysCodLabel={todaysCodCollectedLabel}
          codPendingLabel={pendingSettlementLabel}
          handoverSubmittedLabel={handoverSubmittedLabel}
          cashierConfirmedLabel={cashierConfirmedLabel}
          settledCodLabel={settledAmountLabel}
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
