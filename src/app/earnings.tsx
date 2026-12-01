import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { fetchEarningsSummary } from '@/api/auth/financeClient';
import { applyLiveEarningsSummary } from '@/api/auth/mapFinancePayloads';
import { captureContractShape } from '@/api/auth/saveContractShape';
import { isLiveDriverAuthEnabled } from '@/api/mode';
import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { EarningPanel, type EarningPeriod } from '@/components/screens/EarningPanel';
import { colors, fonts, space, typeScale } from '@/constants/theme';
import { useCodLedger } from '@/context/CodLedgerContext';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoOrders } from '@/context/DemoOrdersContext';
import { buildEarningsSummary, type EarningsSummary } from '@/finance/earnings';

/** Finance dashboard — local earnings + COD overview; live summary when approved. */
export default function EarningsScreen() {
  const [period, setPeriod] = useState<EarningPeriod>('today');
  const { history } = useDemoOrders();
  const { approvalStatus } = useDemoDuty();
  const liveAuth = isLiveDriverAuthEnabled();
  const liveReady = liveAuth && approvalStatus === 'approved';
  const {
    cashInHandLabel,
    pendingSettlementLabel,
    settledAmountLabel,
    todaysCodCollectedLabel,
    handoverSubmittedLabel,
    cashierConfirmedLabel,
    liveLedgerNote,
    refreshLedger,
  } = useCodLedger();

  const localSummary = useMemo(() => buildEarningsSummary(history), [history]);
  const [summary, setSummary] = useState<EarningsSummary>(localSummary);
  const [liveNote, setLiveNote] = useState<string | null>(null);

  const loadLive = useCallback(async () => {
    if (!liveReady) {
      setLiveNote(null);
      setSummary(localSummary);
      return;
    }
    void refreshLedger({ limit: 50 });
    if (period === 'all') {
      setLiveNote(
        'Period "all" uses session history only after live loads (or empty if history not confirmed). Live summary supports today/week/month.',
      );
      setSummary(localSummary);
      return;
    }
    const result = await fetchEarningsSummary(period);
    captureContractShape({
      endpoint: 'GET /api/driver/v1/earnings/summary',
      httpStatus: result.status,
      success: result.ok,
      body: result.body,
      notes: [`period=${period}`, 'PROPOSED query — treat payload as unverified until Success fields map'],
    });
    if (!result.ok) {
      setLiveNote(
        `Earnings summary unavailable (${result.message ?? result.errorCode ?? result.status}). Not showing local mock totals as live data.`,
      );
      setSummary(buildEarningsSummary([]));
      return;
    }
    setSummary(applyLiveEarningsSummary(localSummary, result.body, period));
    setLiveNote('Live earnings summary applied for selected period (server fields only).');
  }, [liveReady, localSummary, period, refreshLedger]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadLive();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadLive]);

  return (
    <DriverScreenLayout title="Finance">
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        testID="finance-screen">
        <Text style={styles.badge}>
          Driver earnings and store COD obligations stay separate
        </Text>
        {liveNote ? (
          <Text style={styles.liveNote} testID="earnings-live-note">
            {liveNote}
          </Text>
        ) : null}
        {liveLedgerNote ? (
          <Text style={styles.liveNote} testID="earnings-ledger-note">
            {liveLedgerNote}
          </Text>
        ) : null}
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
  liveNote: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.primaryInk,
  },
});
