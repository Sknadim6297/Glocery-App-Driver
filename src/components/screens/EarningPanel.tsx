import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';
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
        <View style={styles.heroTop}>
          <View style={styles.heroBadge}>
            <MaterialCommunityIcons name="cash-multiple" size={16} color={colors.ink} />
          </View>
          <View style={styles.heroCopy}>
            <Text style={styles.heroEyebrow}>Driver earnings</Text>
            <Text style={styles.heroAmount} testID="finance-hero-amount">
              {formatPaise(heroPaise)}
            </Text>
          </View>
        </View>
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
          <BreakdownRow label="Settled amount" value={settledCodLabel} testID="cod-settled" last />
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Finance actions</Text>
        <View style={styles.actions}>
          <ActionPill
            label="COD Settlement"
            icon="hand-coin-outline"
            variant="primary"
            onPress={() => router.push('/partner/cod-settlement')}
            testID="finance-action-cod"
          />
          <ActionPill
            label="Transaction History"
            icon="history"
            variant="secondary"
            onPress={() => router.push('/partner/transactions')}
            testID="finance-action-transactions"
          />
          <ActionPill
            label="Earnings details"
            icon="chart-box-outline"
            variant="secondary"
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

function ActionPill({
  label,
  icon,
  variant,
  onPress,
  testID,
}: {
  label: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  variant: 'primary' | 'secondary';
  onPress: () => void;
  testID: string;
}) {
  const primary = variant === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.actionPill,
        primary ? styles.actionPillPrimary : styles.actionPillSecondary,
        pressed && styles.pressed,
      ]}
      testID={testID}>
      <MaterialCommunityIcons
        name={icon}
        size={16}
        color={colors.ink}
      />
      <Text style={styles.actionPillText}>{label}</Text>
    </Pressable>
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
  last = false,
}: {
  label: string;
  value: string;
  testID: string;
  emphasize?: boolean;
  last?: boolean;
}) {
  return (
    <View style={[styles.breakdownRow, last && styles.breakdownRowLast]} testID={testID}>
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
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    padding: space.lg,
    gap: space.sm,
    ...shadow.soft,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  heroBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  heroEyebrow: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
  },
  heroAmount: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.title.size,
    lineHeight: typeScale.title.line,
    color: colors.ink,
  },
  heroMeta: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  periodRow: {
    flexDirection: 'row',
    backgroundColor: colors.white,
    borderRadius: radii.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    padding: 4,
    gap: 4,
  },
  periodChip: {
    flex: 1,
    minHeight: 36,
    borderRadius: radii.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  periodChipActive: {
    backgroundColor: colors.softYellow,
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
    borderRadius: radii.xs,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    padding: space.sm,
    gap: 2,
  },
  statCellLead: {
    backgroundColor: colors.softYellow,
    borderColor: colors.primaryDark,
  },
  statValue: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  statValueLead: {
    color: colors.primaryInk,
    fontSize: typeScale.heading.size,
  },
  statLabel: {
    fontFamily: fonts.medium,
    fontSize: 10,
    color: colors.textSecondary,
  },
  breakdownCard: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    minHeight: 40,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
  },
  breakdownRowLast: {
    borderBottomWidth: 0,
  },
  breakdownLabel: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  breakdownValue: {
    fontFamily: fonts.bold,
    fontSize: typeScale.caption.size,
    color: colors.text,
  },
  breakdownValueLead: {
    color: colors.primaryInk,
    fontSize: typeScale.label.size,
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
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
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
    borderRadius: radii.xs,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: space.md,
    borderRadius: radii.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  actionPillPrimary: {
    backgroundColor: colors.primary,
    borderColor: colors.primaryDark,
  },
  actionPillSecondary: {
    backgroundColor: colors.white,
    borderColor: colors.borderSubtle,
  },
  actionPillText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.ink,
  },
  pressed: {
    opacity: 0.88,
  },
});
