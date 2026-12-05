import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fetchFinanceTransactions } from '@/api/auth/financeClient';
import { mapFinanceTransactions } from '@/api/auth/mapFinancePayloads';
import { captureContractShape } from '@/api/auth/saveContractShape';
import { isLiveDriverAuthEnabled } from '@/api/mode';
import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';
import { useCodLedger } from '@/context/CodLedgerContext';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoOrders } from '@/context/DemoOrdersContext';
import {
  buildFinanceTransactions,
  categoryLabel,
  EMPTY_TRANSACTION_FILTERS,
  filterFinanceTransactions,
  hasActiveTransactionFilters,
  statusLabel,
  type FinanceTransaction,
  type TransactionCategoryFilter,
  type TransactionDateFilter,
  type TransactionFilters,
  type TransactionStatusFilter,
} from '@/finance/transactions';

function isoDateDaysAgo(days: number): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

function isoToday(): string {
  return new Date().toISOString().slice(0, 10);
}

function resolveInitialCategory(
  raw: string | string[] | undefined,
): TransactionCategoryFilter {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (
    value === 'earnings' ||
    value === 'cod' ||
    value === 'settlements' ||
    value === 'discrepancies'
  ) {
    return value;
  }
  return 'all';
}

const CATEGORY_FILTERS: { id: TransactionCategoryFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'earnings', label: 'Earnings' },
  { id: 'cod', label: 'COD' },
  { id: 'settlements', label: 'Settlements' },
  { id: 'discrepancies', label: 'Discrepancies' },
];

const DATE_FILTERS: { id: TransactionDateFilter; label: string }[] = [
  { id: 'all', label: 'Any date' },
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
];

const STATUS_FILTERS: { id: TransactionStatusFilter; label: string }[] = [
  { id: 'all', label: 'Any status' },
  { id: 'credited', label: 'Credited' },
  { id: 'pending_settlement', label: 'Pending' },
  { id: 'handover_submitted', label: 'Submitted' },
  { id: 'cashier_confirmed', label: 'Confirmed' },
  { id: 'settled', label: 'Settled' },
  { id: 'pending_reconciliation', label: 'Reconcile' },
];

/**
 * Transaction history from delivery earnings + COD ledger, with live finance feed when approved.
 */
export function TransactionPanel() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ category?: string }>();
  const { history } = useDemoOrders();
  const { ledger } = useCodLedger();
  const { approvalStatus } = useDemoDuty();
  const liveReady = isLiveDriverAuthEnabled() && approvalStatus === 'approved';
  const [filters, setFilters] = useState<TransactionFilters>(() => ({
    ...EMPTY_TRANSACTION_FILTERS,
    category: resolveInitialCategory(params.category),
  }));
  const [selected, setSelected] = useState<FinanceTransaction | null>(null);
  const [liveRows, setLiveRows] = useState<FinanceTransaction[] | null>(null);
  const [liveNote, setLiveNote] = useState<string | null>(null);

  const localRows = useMemo(
    () => buildFinanceTransactions({ history, ledger }),
    [history, ledger],
  );
  // Live/auth-test: never present local mock ledger as server finance data.
  const allRows = useMemo(
    () => (liveReady ? (liveRows ?? []) : localRows),
    [liveReady, liveRows, localRows],
  );
  const rows = useMemo(
    () => filterFinanceTransactions(allRows, filters),
    [allRows, filters],
  );
  const filtersActive = hasActiveTransactionFilters(filters);

  const loadLive = useCallback(async () => {
    if (!liveReady) {
      setLiveRows(null);
      setLiveNote(null);
      return;
    }
    const result = await fetchFinanceTransactions({
      from: isoDateDaysAgo(89),
      to: isoToday(),
      limit: 100,
    });
    captureContractShape({
      endpoint: 'GET /api/driver/v1/finance/transactions',
      httpStatus: result.status,
      success: result.ok,
      body: result.body,
      notes: ['PROPOSED from/to/limit — unverified until Success maps rows'],
    });
    if (!result.ok) {
      setLiveRows([]);
      setLiveNote(
        `Live finance feed unavailable (${result.message ?? result.errorCode ?? result.status}). Not showing local mock events as live data.`,
      );
      return;
    }
    const mapped = mapFinanceTransactions(result.body);
    setLiveRows(mapped);
    setLiveNote(
      mapped.length > 0
        ? `Live finance transactions loaded (${mapped.length} mapped rows).`
        : 'Live finance Success with no mappable transaction rows (unverified/empty payload).',
    );
  }, [liveReady]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadLive();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadLive]);

  return (
    <View style={styles.root} testID="transaction-panel">
      <View style={styles.summaryCard}>
        <View style={styles.summaryTop}>
          <View style={styles.summaryBadge}>
            <MaterialCommunityIcons name="format-list-bulleted" size={16} color={colors.ink} />
          </View>
          <View style={styles.summaryCopy}>
            <Text style={styles.summaryEyebrow}>Finance ledger</Text>
            <Text style={styles.summaryValue} testID="txn-total-count">
              {allRows.length}
            </Text>
          </View>
          <View style={styles.summaryCountPill}>
            <Text style={styles.summaryCountPillText}>events</Text>
          </View>
        </View>
        <Text style={styles.summaryHint}>
          {liveRows
            ? 'Server finance feed · mapped fields only. No fabricated balances.'
            : 'Recorded events · completed deliveries and COD cash only. No bank sync.'}
        </Text>
        {liveNote ? (
          <Text style={styles.liveNote} testID="txn-live-note">
            {liveNote}
          </Text>
        ) : null}
      </View>

      <FilterRow
        label="Type"
        options={CATEGORY_FILTERS}
        value={filters.category}
        onChange={(category) => setFilters((prev) => ({ ...prev, category }))}
        testPrefix="txn-cat"
      />
      <FilterRow
        label="Date"
        options={DATE_FILTERS}
        value={filters.date}
        onChange={(date) => setFilters((prev) => ({ ...prev, date }))}
        testPrefix="txn-date"
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.statusScroll}>
        {STATUS_FILTERS.map((item) => {
          const active = filters.status === item.id;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setFilters((prev) => ({ ...prev, status: item.id }))}
              style={[styles.statusChip, active && styles.statusChipActive]}
              testID={`txn-status-${item.id}`}>
              <Text style={[styles.statusText, active && styles.statusTextActive]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.listHeader}>
        <Text style={styles.sectionTitle}>Activity</Text>
        <View style={styles.listHeaderRight}>
          <Text style={styles.countLabel} testID="txn-filtered-count">
            {rows.length} result{rows.length === 1 ? '' : 's'}
          </Text>
          {filtersActive ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear filters"
              onPress={() => setFilters(EMPTY_TRANSACTION_FILTERS)}
              style={styles.clearBtn}
              testID="txn-clear-filters">
              <Text style={styles.clearText}>Clear</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {rows.length === 0 ? (
        <View style={styles.empty} testID="txn-empty">
          <Text style={styles.emptyTitle}>
            {allRows.length === 0 ? 'No transactions yet' : 'No matches for these filters'}
          </Text>
          <Text style={styles.emptyBody}>
            {allRows.length === 0
              ? 'Completed deliveries and COD events will appear here.'
              : 'Clear filters to see the full ledger.'}
          </Text>
        </View>
      ) : (
        <View style={styles.list}>
          {rows.map((entry, index) => (
            <TransactionRow
              key={entry.id}
              entry={entry}
              showDivider={index < rows.length - 1}
              onPress={() => setSelected(entry)}
            />
          ))}
        </View>
      )}

      <Modal
        visible={selected != null}
        transparent
        animationType="fade"
        onRequestClose={() => setSelected(null)}>
        <View style={styles.detailBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSelected(null)} />
          {selected ? (
            <View
              style={[styles.detailSheet, { paddingBottom: Math.max(insets.bottom, space.lg) }]}
              testID="txn-detail-sheet">
              <Text style={styles.detailTitle}>{selected.title}</Text>
              <DetailLine label="Reference" value={selected.id} />
              <DetailLine label="Category" value={categoryLabel(selected.category)} />
              <DetailLine label="Amount" value={selected.amountLabel} />
              <DetailLine label="Status" value={statusLabel(selected.status)} />
              <DetailLine label="Date / time" value={selected.occurredAtLabel} />
              {selected.orderId ? (
                <DetailLine label="Order" value={`#${selected.orderId}`} />
              ) : null}
              {selected.settlementId ? (
                <DetailLine label="Settlement" value={selected.settlementId} />
              ) : null}
              {selected.storeName ? (
                <DetailLine label="Store" value={selected.storeName} />
              ) : null}
              <DetailLine label="Description" value={selected.description} />
              <Text style={styles.detailOwnership}>
                {selected.isDriverEarning
                  ? 'Driver earning — not store COD cash.'
                  : 'Store COD / reconciliation — not driver payout.'}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close transaction detail"
                onPress={() => setSelected(null)}
                style={({ pressed }) => [styles.detailClose, pressed && styles.pressed]}
                testID="txn-detail-close">
                <Text style={styles.detailCloseText}>Close</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

function FilterRow<T extends string>({
  label,
  options,
  value,
  onChange,
  testPrefix,
}: {
  label: string;
  options: { id: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
  testPrefix: string;
}) {
  return (
    <View style={styles.filterBlock}>
      <Text style={styles.filterLabel}>{label}</Text>
      <View style={styles.filterRow}>
        {options.map((item) => {
          const active = item.id === value;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${label} ${item.label}`}
              onPress={() => onChange(item.id)}
              style={[styles.filterChip, active && styles.filterChipActive]}
              testID={`${testPrefix}-${item.id}`}>
              <Text style={[styles.filterText, active && styles.filterTextActive]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function TransactionRow({
  entry,
  showDivider,
  onPress,
}: {
  entry: FinanceTransaction;
  showDivider: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${entry.title} ${entry.amountLabel}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        showDivider && styles.rowBorder,
        pressed && styles.pressed,
      ]}
      testID={`txn-row-${entry.id}`}>
      <View
        style={[
          styles.iconWrap,
          entry.isDriverEarning ? styles.iconEarn : styles.iconCod,
        ]}>
        <Text
          style={[
            styles.iconMark,
            entry.isDriverEarning ? styles.earnColor : styles.codColor,
          ]}>
          {entry.isDriverEarning ? '+' : '₹'}
        </Text>
      </View>

      <View style={styles.rowCopy}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {entry.title}
        </Text>
        <Text style={styles.rowMeta} numberOfLines={1}>
          {categoryLabel(entry.category)}
          {entry.orderId ? ` · #${entry.orderId}` : ''}
        </Text>
        <Text style={styles.rowTime}>{entry.occurredAtLabel}</Text>
      </View>

      <View style={styles.rowRight}>
        <Text
          style={[
            styles.rowAmount,
            entry.isDriverEarning ? styles.earnColor : styles.codColor,
          ]}>
          {entry.amountLabel}
        </Text>
        <Text style={styles.rowStatus}>{statusLabel(entry.status)}</Text>
      </View>
    </Pressable>
  );
}

function DetailLine({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailLine}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: space.md,
  },
  summaryCard: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    padding: space.lg,
    gap: space.sm,
    ...shadow.soft,
  },
  summaryTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  summaryBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  summaryEyebrow: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
  },
  summaryValue: {
    fontFamily: fonts.bold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.ink,
  },
  summaryCountPill: {
    minHeight: 28,
    paddingHorizontal: space.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.softYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryCountPillText: {
    fontFamily: fonts.semibold,
    fontSize: 10,
    color: colors.primaryInk,
  },
  summaryHint: {
    fontFamily: fonts.regular,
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
  filterBlock: {
    gap: space.xs,
  },
  filterLabel: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  filterChip: {
    minHeight: 36,
    paddingHorizontal: space.md,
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
    color: colors.text,
  },
  filterTextActive: {
    color: colors.white,
  },
  statusScroll: {
    gap: space.sm,
    paddingRight: space.md,
  },
  statusChip: {
    minHeight: 34,
    paddingHorizontal: space.md,
    borderRadius: radii.pill,
    backgroundColor: colors.softBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusChipActive: {
    backgroundColor: colors.softYellow,
  },
  statusText: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
  },
  statusTextActive: {
    color: colors.ink,
    fontFamily: fonts.bold,
  },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  listHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
  },
  countLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  clearBtn: {
    minHeight: 32,
    paddingHorizontal: space.sm,
    justifyContent: 'center',
  },
  clearText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.caption.size,
    color: colors.primaryInk,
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
    borderBottomColor: colors.borderSubtle,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  iconEarn: {
    backgroundColor: colors.onlineWash,
  },
  iconCod: {
    backgroundColor: colors.softYellow,
  },
  iconMark: {
    fontFamily: fonts.bold,
    fontSize: 16,
  },
  rowCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  rowTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.text,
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
    maxWidth: 110,
  },
  rowAmount: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
  },
  rowStatus: {
    fontFamily: fonts.medium,
    fontSize: 10,
    color: colors.textSecondary,
    textAlign: 'right',
  },
  earnColor: {
    color: colors.onlineTitle,
  },
  codColor: {
    color: colors.primaryInk,
  },
  empty: {
    alignItems: 'center',
    paddingVertical: space.xl,
    gap: space.xs,
  },
  emptyTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  emptyBody: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingHorizontal: space.lg,
  },
  detailBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 18, 32, 0.48)',
    justifyContent: 'flex-end',
    paddingHorizontal: space.lg,
  },
  detailSheet: {
    backgroundColor: colors.cream,
    borderRadius: radii.sheet,
    padding: space.lg,
    gap: space.sm,
  },
  detailTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.text,
    marginBottom: space.xs,
  },
  detailLine: {
    gap: 2,
    paddingVertical: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
  },
  detailLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  detailValue: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  detailOwnership: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.primaryInk,
    marginTop: space.xs,
  },
  detailClose: {
    marginTop: space.sm,
    minHeight: 48,
    borderRadius: radii.xs,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailCloseText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.ink,
  },
  pressed: {
    opacity: 0.88,
  },
});
