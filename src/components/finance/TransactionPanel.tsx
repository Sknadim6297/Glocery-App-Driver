import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  DEMO_TRANSACTIONS,
  DEMO_TRANSACTION_SUMMARY,
  type TransactionEntry,
  type TransactionKind,
} from '@/constants/financeDemo';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';

const CHARCOAL = '#1C1C1C';
const FILTERS = ['All', 'Credit', 'Debit'] as const;
type Filter = (typeof FILTERS)[number];

/**
 * Partner transaction ledger — dense, readable, logistics-native.
 * Local presentation data only.
 */
export function TransactionPanel() {
  const [filter, setFilter] = useState<Filter>('All');

  const rows = useMemo(() => {
    if (filter === 'Credit') return DEMO_TRANSACTIONS.filter((item) => item.kind === 'credit');
    if (filter === 'Debit') return DEMO_TRANSACTIONS.filter((item) => item.kind === 'debit');
    return DEMO_TRANSACTIONS;
  }, [filter]);

  return (
    <View style={styles.root} testID="transaction-panel">
      <View style={styles.balanceCard}>
        <Text style={styles.balanceEyebrow}>Available balance</Text>
        <Text style={styles.balanceValue}>{DEMO_TRANSACTION_SUMMARY.availableBalance}</Text>
        <Text style={styles.balanceHint}>Ready for next weekly payout</Text>

        <View style={styles.flowRow}>
          <FlowStat
            label="Credits"
            value={DEMO_TRANSACTION_SUMMARY.creditsThisMonth}
            tone="credit"
          />
          <View style={styles.flowDivider} />
          <FlowStat
            label="Debits"
            value={DEMO_TRANSACTION_SUMMARY.debitsThisMonth}
            tone="debit"
          />
        </View>
      </View>

      <View style={styles.filterRow}>
        {FILTERS.map((item) => {
          const active = item === filter;
          return (
            <Pressable
              key={item}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`Show ${item.toLowerCase()} transactions`}
              onPress={() => setFilter(item)}
              style={[styles.filterChip, active && styles.filterChipActive]}
              testID={`txn-filter-${item.toLowerCase()}`}>
              <Text style={[styles.filterText, active && styles.filterTextActive]}>{item}</Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.listHeader}>
        <Text style={styles.sectionTitle}>Recent activity</Text>
        <Text style={styles.countLabel}>{rows.length} records</Text>
      </View>

      <View style={styles.list}>
        {rows.map((entry, index) => (
          <TransactionRow
            key={entry.id}
            entry={entry}
            showDivider={index < rows.length - 1}
          />
        ))}
      </View>

      {rows.length === 0 ? (
        <View style={styles.empty} testID="txn-empty">
          <Text style={styles.emptyTitle}>No transactions in this filter</Text>
          <Text style={styles.emptyBody}>Try All to see your full ledger.</Text>
        </View>
      ) : null}

      <Text style={styles.footnote}>
        Transaction history on this screen is for partner review. Store desk confirms final COD and
        payout settlements.
      </Text>
    </View>
  );
}

function FlowStat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: TransactionKind;
}) {
  return (
    <View style={styles.flowStat}>
      <Text style={styles.flowLabel}>{label}</Text>
      <Text style={[styles.flowValue, tone === 'credit' ? styles.credit : styles.debit]}>
        {value}
      </Text>
    </View>
  );
}

function TransactionRow({
  entry,
  showDivider,
}: {
  entry: TransactionEntry;
  showDivider: boolean;
}) {
  const isCredit = entry.kind === 'credit';

  return (
    <View
      style={[styles.row, showDivider && styles.rowBorder]}
      testID={`txn-row-${entry.id}`}>
      <View style={[styles.iconWrap, isCredit ? styles.iconCredit : styles.iconDebit]}>
        <Text style={[styles.iconMark, isCredit ? styles.credit : styles.debit]}>
          {isCredit ? '+' : '−'}
        </Text>
      </View>

      <View style={styles.rowCopy}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {entry.title}
        </Text>
        <Text style={styles.rowMeta} numberOfLines={1}>
          {entry.type} · {entry.reference}
        </Text>
        <Text style={styles.rowTime}>
          {entry.date} · {entry.time}
        </Text>
      </View>

      <View style={styles.rowRight}>
        <Text style={[styles.rowAmount, isCredit ? styles.credit : styles.debit]}>
          {isCredit ? '+' : '−'}
          {entry.amount}
        </Text>
        <Text style={styles.rowId}>{entry.id}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: space.md,
  },
  balanceCard: {
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    padding: space.lg,
    gap: space.xs,
  },
  balanceEyebrow: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.primaryInk,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  balanceValue: {
    fontFamily: fonts.extrabold,
    fontSize: 34,
    lineHeight: 40,
    color: CHARCOAL,
  },
  balanceHint: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.primaryInk,
    marginBottom: space.sm,
  },
  flowRow: {
    flexDirection: 'row',
    backgroundColor: 'rgba(11,18,32,0.06)',
    borderRadius: radii.xs,
    paddingVertical: space.md,
  },
  flowDivider: {
    width: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(11,18,32,0.12)',
  },
  flowStat: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  flowLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.primaryInk,
  },
  flowValue: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
  },
  filterRow: {
    flexDirection: 'row',
    gap: space.sm,
  },
  filterChip: {
    flex: 1,
    minHeight: 40,
    borderRadius: radii.xs,
    backgroundColor: colors.white,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterChipActive: {
    backgroundColor: colors.ink,
    borderColor: colors.ink,
  },
  filterText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: CHARCOAL,
  },
  filterTextActive: {
    color: colors.white,
  },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: space.xs,
  },
  sectionTitle: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: CHARCOAL,
  },
  countLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  list: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: 84,
  },
  rowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E6E6E6',
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  iconCredit: {
    backgroundColor: colors.onlineWash,
  },
  iconDebit: {
    backgroundColor: '#FDECEC',
  },
  iconMark: {
    fontFamily: fonts.extrabold,
    fontSize: 18,
    lineHeight: 22,
  },
  rowCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  rowTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: CHARCOAL,
  },
  rowMeta: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  rowTime: {
    fontFamily: fonts.regular,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
    marginTop: 2,
  },
  rowRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  rowAmount: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.label.size,
  },
  rowId: {
    fontFamily: fonts.medium,
    fontSize: 10,
    color: colors.textSecondary,
  },
  credit: {
    color: colors.onlineTitle,
  },
  debit: {
    color: colors.danger,
  },
  empty: {
    alignItems: 'center',
    paddingVertical: space.xl,
    gap: space.xs,
  },
  emptyTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: CHARCOAL,
  },
  emptyBody: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  footnote: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
});
