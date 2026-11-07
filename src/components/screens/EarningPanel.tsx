import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ActionButton } from '@/components/ui/ActionButton';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';
import {
  periodEarningsPaise,
  type EarningsPeriod,
  type EarningsSummary,
} from '@/finance/earnings';
import { formatPaise } from '@/finance/money';

const PERIODS: { id: EarningsPeriod; label: string }[] = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'all', label: 'All' },
];

type EarningPanelProps = {
  period: EarningsPeriod;
  onPeriodChange: (period: EarningsPeriod) => void;
  summary: EarningsSummary;
  codCashInHandLabel: string;
  todaysCodLabel: string;
  codPendingLabel: string;
  handoverSubmittedLabel: string;
  cashierConfirmedLabel: string;
  settledCodLabel: string;
};

/**
 * Finance dashboard — driver earnings and COD obligations stay separate.
 * Figures come from session delivery history + COD ledger only.
 */
export function EarningPanel({
  period,
  onPeriodChange,
  summary,
  codCashInHandLabel,
  todaysCodLabel,
  codPendingLabel,
  handoverSubmittedLabel,
  cashierConfirmedLabel,
  settledCodLabel,
}: EarningPanelProps) {
  const heroPaise = periodEarningsPaise(summary, period);
  const periodLabel = PERIODS.find((item) => item.id === period)?.label ?? 'All';

  return (
    <View style={styles.root} testID="finance-dashboard">
      <View style={styles.hero}>
        <Text style={styles.heroEyebrow}>Driver earnings</Text>
        <Text style={styles.heroAmount} testID="finance-hero-amount">
          {formatPaise(heroPaise)}
        </Text>
        <Text style={styles.heroMeta}>
          {periodLabel} · {summary.completedDeliveryCount} completed payout
          {summary.completedDeliveryCount === 1 ? '' : 's'}
        </Text>
      </View>

      <View style={styles.periodRow}>
        {PERIODS.map((item) => {
          const active = item.id === period;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${item.label} earnings`}
              onPress={() => onPeriodChange(item.id)}
              style={[styles.periodChip, active && styles.periodChipActive]}
              testID={`earning-period-${item.id}`}>
              <Text style={[styles.periodText, active && styles.periodTextActive]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Earnings overview</Text>
        <View style={styles.grid}>
          <StatCell label="Today" value={summary.todayLabel} testID="earn-today" lead />
          <StatCell label="This week" value={summary.weekLabel} testID="earn-week" />
          <StatCell label="This month" value={summary.monthLabel} testID="earn-month" />
          <StatCell label="Total delivery" value={summary.totalLabel} testID="earn-total" />
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Earnings breakdown</Text>
        <View style={styles.breakdownCard}>
          <BreakdownRow
            label="Completed delivery earnings"
            value={summary.totalLabel}
            testID="earn-breakdown-deliveries"
          />
          <Text style={styles.breakdownNote}>
            Incentives and adjustments appear only when recorded by finance ops.
          </Text>
        </View>
      </View>

      <View style={styles.codSection} testID="finance-cod-overview">
        <Text style={styles.sectionTitle}>COD overview</Text>
        <Text style={styles.codNote}>Store cash obligation — not driver income</Text>
        <View style={styles.codCard}>
          <BreakdownRow label="Cash in hand" value={codCashInHandLabel} testID="cod-cash-in-hand" emphasize />
          <BreakdownRow label="Today's COD collection" value={todaysCodLabel} testID="cod-today" />
          <BreakdownRow
            label="Pending settlement"
            value={codPendingLabel}
            testID="cod-pending"
          />
          <BreakdownRow
            label="Handover submitted"
            value={handoverSubmittedLabel}
            testID="cod-handover"
          />
          <BreakdownRow
            label="Cashier confirmed"
            value={cashierConfirmedLabel}
            testID="cod-cashier"
          />
          <BreakdownRow label="Settled amount" value={settledCodLabel} testID="cod-settled" />
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Finance actions</Text>
        <View style={styles.actions}>
          <ActionButton
            label="COD Settlement"
            variant="primary"
            onPress={() => router.push('/partner/cod-settlement')}
            testID="finance-action-cod"
          />
          <ActionButton
            label="Transaction History"
            variant="secondary"
            onPress={() => router.push('/partner/transactions')}
            testID="finance-action-transactions"
          />
          <ActionButton
            label="Earnings details"
            variant="ghost"
            onPress={() =>
              router.push({
                pathname: '/partner/transactions',
                params: { category: 'earnings' },
              })
            }
            testID="finance-action-earnings"
          />
        </View>
      </View>
    </View>
  );
}

function StatCell({
  label,
  value,
  testID,
  lead = false,
}: {
  label: string;
  value: string;
  testID: string;
  lead?: boolean;
}) {
  return (
    <View style={[styles.statCell, lead && styles.statCellLead]} testID={testID}>
      <Text style={[styles.statValue, lead && styles.statValueLead]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function BreakdownRow({
  label,
  value,
  testID,
  emphasize = false,
}: {
  label: string;
  value: string;
  testID: string;
  emphasize?: boolean;
}) {
  return (
    <View style={styles.breakdownRow} testID={testID}>
      <Text style={styles.breakdownLabel}>{label}</Text>
      <Text style={[styles.breakdownValue, emphasize && styles.breakdownValueLead]}>{value}</Text>
    </View>
  );
}

export type EarningPeriod = EarningsPeriod;

const styles = StyleSheet.create({
  root: {
    gap: space.md,
  },
  hero: {
    backgroundColor: colors.ink,
    borderRadius: radii.lg,
    padding: space.xl,
    gap: 6,
  },
  heroEyebrow: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: 'rgba(255,255,255,0.62)',
  },
  heroAmount: {
    fontFamily: fonts.bold,
    fontSize: 40,
    lineHeight: 46,
    color: colors.white,
  },
  heroMeta: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: 'rgba(255,255,255,0.7)',
    marginTop: 2,
  },
  periodRow: {
    flexDirection: 'row',
    backgroundColor: colors.white,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: 4,
    gap: 4,
  },
  periodChip: {
    flex: 1,
    minHeight: 40,
    borderRadius: radii.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  periodChipActive: {
    backgroundColor: colors.primary,
  },
  periodText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  periodTextActive: {
    color: colors.ink,
  },
  section: {
    gap: space.sm,
  },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  statCell: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: space.md,
    gap: 4,
  },
  statCellLead: {
    borderColor: colors.border,
  },
  statValue: {
    fontFamily: fonts.bold,
    fontSize: typeScale.heading.size,
    color: colors.text,
  },
  statValueLead: {
    color: colors.primaryInk,
    fontSize: 20,
    lineHeight: 24,
  },
  statLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
  },
  breakdownCard: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    minHeight: 48,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
  },
  breakdownLabel: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  breakdownValue: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  breakdownValueLead: {
    color: colors.primaryInk,
    fontSize: typeScale.heading.size,
  },
  breakdownNote: {
    fontFamily: fonts.regular,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
    paddingVertical: space.sm,
  },
  codSection: {
    gap: space.sm,
    backgroundColor: colors.softBackground,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.md,
  },
  codNote: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.primaryInk,
    marginTop: -4,
  },
  codCard: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  actions: {
    gap: space.sm,
  },
});
