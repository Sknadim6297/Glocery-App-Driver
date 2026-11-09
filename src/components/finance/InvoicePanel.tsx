import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  DEMO_INVOICES,
  DEMO_INVOICE_SUMMARY,
  INVOICE_STATUS_LABELS,
  type InvoiceEntry,
  type InvoiceStatus,
} from '@/constants/financeDemo';
import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';

type InvoiceFilter = 'all' | InvoiceStatus;

/**
 * Partner invoice desk — compact review layout for store settlements.
 * Local presentation data only.
 */
export function InvoicePanel() {
  const [filter, setFilter] = useState<InvoiceFilter>('all');
  const [selectedId, setSelectedId] = useState<string>(DEMO_INVOICES[0]?.id ?? '');

  const filtered = useMemo(() => {
    if (filter === 'all') return DEMO_INVOICES;
    return DEMO_INVOICES.filter((item) => item.status === filter);
  }, [filter]);

  const selected =
    filtered.find((item) => item.id === selectedId) ??
    filtered[0] ??
    DEMO_INVOICES.find((item) => item.id === selectedId) ??
    DEMO_INVOICES[0];

  return (
    <View style={styles.root} testID="invoice-panel">
      <View style={styles.summaryCard}>
        <View style={styles.summaryTop}>
          <View style={styles.summaryBadge}>
            <MaterialCommunityIcons name="file-document-outline" size={16} color={colors.ink} />
          </View>
          <View style={styles.summaryCopy}>
            <Text style={styles.eyebrow}>Invoice period</Text>
            <Text style={styles.month}>{DEMO_INVOICE_SUMMARY.monthLabel}</Text>
          </View>
          <View style={styles.countPill}>
            <Text style={styles.countPillText}>{DEMO_INVOICE_SUMMARY.invoiceCount}</Text>
          </View>
        </View>

        <View style={styles.metaChips}>
          <View style={styles.metaChip}>
            <Text style={styles.metaChipValue}>{DEMO_INVOICE_SUMMARY.lastPaid}</Text>
            <Text style={styles.metaChipLabel}>last paid</Text>
          </View>
          <View style={[styles.metaChip, styles.metaChipPending]}>
            <Text style={[styles.metaChipValue, styles.metaChipValuePending]}>
              {DEMO_INVOICE_SUMMARY.pendingNet}
            </Text>
            <Text style={styles.metaChipLabel}>pending net</Text>
          </View>
          <View style={styles.metaChip}>
            <Text style={styles.metaChipValue}>{DEMO_INVOICE_SUMMARY.paidCount}</Text>
            <Text style={styles.metaChipLabel}>paid</Text>
          </View>
        </View>
      </View>

      {selected ? <InvoiceDetailCard invoice={selected} /> : null}

      <View style={styles.listHeader}>
        <Text style={styles.sectionTitle}>All invoices</Text>
        <Text style={styles.listCount}>{filtered.length}</Text>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
        testID="invoice-filter-row">
        {(
          [
            { id: 'all', label: 'All' },
            { id: 'paid', label: 'Paid' },
            { id: 'generated', label: 'Generated' },
            { id: 'pending', label: 'Pending' },
          ] as const
        ).map((item) => {
          const active = filter === item.id;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setFilter(item.id)}
              style={({ pressed }) => [
                styles.filterChip,
                active && styles.filterChipOn,
                pressed && styles.pressed,
              ]}
              testID={`invoice-filter-${item.id}`}>
              <Text style={[styles.filterChipText, active && styles.filterChipTextOn]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.list}>
        {filtered.length === 0 ? (
          <Text style={styles.empty}>No invoices in this filter.</Text>
        ) : (
          filtered.map((invoice, index) => {
            const active = invoice.id === selected?.id;
            return (
              <Pressable
                key={invoice.id}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`Invoice ${invoice.id}`}
                onPress={() => setSelectedId(invoice.id)}
                style={({ pressed }) => [
                  styles.row,
                  active && styles.rowActive,
                  index < filtered.length - 1 && styles.rowBorder,
                  pressed && styles.pressed,
                ]}
                testID={`invoice-row-${invoice.id}`}>
                <View style={[styles.docIcon, active && styles.docIconActive]}>
                  <MaterialCommunityIcons
                    name="file-document-outline"
                    size={18}
                    color={active ? colors.ink : colors.textSecondary}
                  />
                </View>
                <View style={styles.rowCopy}>
                  <Text style={styles.rowId} numberOfLines={1}>
                    {invoice.id}
                  </Text>
                  <Text style={styles.rowPeriod}>{invoice.periodLabel}</Text>
                </View>
                <View style={styles.rowRight}>
                  <StatusChip status={invoice.status} />
                  <Text style={styles.rowNet}>{invoice.net}</Text>
                </View>
              </Pressable>
            );
          })
        )}
      </View>

      <Text style={styles.footnote}>
        Amounts are for partner review on this device. Final settlement is confirmed by your
        assigned store.
      </Text>
    </View>
  );
}

function InvoiceDetailCard({ invoice }: { invoice: InvoiceEntry }) {
  return (
    <View style={styles.detailCard} testID="invoice-detail">
      <View style={styles.detailHeader}>
        <View style={styles.detailCopy}>
          <Text style={styles.detailEyebrow}>Selected invoice</Text>
          <Text style={styles.detailId} numberOfLines={1}>
            {invoice.id}
          </Text>
          <Text style={styles.detailPeriod}>{invoice.periodLabel}</Text>
        </View>
        <StatusChip status={invoice.status} />
      </View>

      <View style={styles.detailMetaRow}>
        <MetaCell label="Issued" value={invoice.issuedOn} />
        <MetaCell label="Due" value={invoice.dueOn} />
        <MetaCell label="Trips" value={`${invoice.deliveries}`} />
      </View>

      <View style={styles.amountBlock}>
        <AmountLine label="Gross earnings" value={invoice.gross} />
        <AmountLine label="Deductions" value={invoice.deductions} muted />
        <View style={styles.amountRule} />
        <AmountLine label="Net payable" value={invoice.net} strong />
      </View>
    </View>
  );
}

function MetaCell({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metaCell}>
      <Text style={styles.metaLabel}>{label}</Text>
      <Text style={styles.metaValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

function AmountLine({
  label,
  value,
  muted = false,
  strong = false,
}: {
  label: string;
  value: string;
  muted?: boolean;
  strong?: boolean;
}) {
  return (
    <View style={styles.amountLine}>
      <Text style={[styles.amountLabel, muted && styles.amountLabelMuted]}>{label}</Text>
      <Text style={[styles.amountValue, strong && styles.amountValueStrong]}>{value}</Text>
    </View>
  );
}

function StatusChip({ status }: { status: InvoiceStatus }) {
  return (
    <View
      style={[
        styles.chip,
        status === 'paid' && styles.chipPaid,
        status === 'generated' && styles.chipGenerated,
        status === 'pending' && styles.chipPending,
      ]}>
      <Text
        style={[
          styles.chipText,
          status === 'paid' && styles.chipTextPaid,
          status === 'generated' && styles.chipTextGenerated,
          status === 'pending' && styles.chipTextPending,
        ]}>
        {INVOICE_STATUS_LABELS[status]}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: space.lg,
  },
  summaryCard: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    padding: space.lg,
    gap: space.md,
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
  eyebrow: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
  },
  month: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.ink,
  },
  countPill: {
    minWidth: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.softYellow,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.sm,
  },
  countPillText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.caption.size,
    color: colors.primaryInk,
  },
  metaChips: {
    flexDirection: 'row',
    gap: space.sm,
  },
  metaChip: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: space.sm,
    paddingHorizontal: space.xs,
    borderRadius: radii.xs,
    backgroundColor: colors.softBackground,
  },
  metaChipPending: {
    backgroundColor: colors.onlineWash,
  },
  metaChipValue: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.ink,
  },
  metaChipValuePending: {
    color: colors.onlineTitle,
  },
  metaChipLabel: {
    fontFamily: fonts.medium,
    fontSize: 10,
    lineHeight: 12,
    color: colors.textSecondary,
  },
  detailCard: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    padding: space.lg,
    gap: space.md,
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
  },
  detailCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  detailEyebrow: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
  },
  detailId: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.ink,
  },
  detailPeriod: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  detailMetaRow: {
    flexDirection: 'row',
    gap: space.sm,
  },
  metaCell: {
    flex: 1,
    backgroundColor: colors.softBackground,
    borderRadius: radii.xs,
    paddingVertical: space.sm,
    paddingHorizontal: space.sm,
    gap: 2,
  },
  metaLabel: {
    fontFamily: fonts.medium,
    fontSize: 10,
    lineHeight: 12,
    color: colors.textSecondary,
  },
  metaValue: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.ink,
  },
  amountBlock: {
    gap: space.sm,
  },
  amountLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: space.md,
  },
  amountLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.ink,
  },
  amountLabelMuted: {
    color: colors.textSecondary,
  },
  amountValue: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.ink,
  },
  amountValueStrong: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.label.size,
    color: colors.onlineTitle,
  },
  amountRule: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.borderSubtle,
  },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
  },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.ink,
  },
  listCount: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  filterRow: {
    gap: space.sm,
    paddingRight: space.sm,
  },
  filterChip: {
    minHeight: 32,
    paddingHorizontal: space.md,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterChipOn: {
    backgroundColor: colors.softYellow,
    borderColor: colors.primaryDark,
  },
  filterChipText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  filterChipTextOn: {
    color: colors.ink,
  },
  list: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    overflow: 'hidden',
  },
  empty: {
    padding: space.lg,
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    backgroundColor: colors.white,
  },
  rowActive: {
    backgroundColor: colors.softYellow,
  },
  rowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
  },
  pressed: {
    opacity: 0.88,
  },
  docIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.softBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docIconActive: {
    backgroundColor: colors.primary,
  },
  rowCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  rowId: {
    fontFamily: fonts.bold,
    fontSize: typeScale.caption.size,
    color: colors.ink,
  },
  rowPeriod: {
    fontFamily: fonts.regular,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
  },
  rowRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  rowNet: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.caption.size,
    color: colors.ink,
  },
  chip: {
    borderRadius: radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  chipPaid: {
    backgroundColor: colors.onlineWash,
  },
  chipGenerated: {
    backgroundColor: colors.softYellow,
  },
  chipPending: {
    backgroundColor: '#F3E8D4',
  },
  chipText: {
    fontFamily: fonts.semibold,
    fontSize: 10,
    lineHeight: 12,
  },
  chipTextPaid: {
    color: colors.onlineTitle,
  },
  chipTextGenerated: {
    color: colors.primaryInk,
  },
  chipTextPending: {
    color: '#8A5A12',
  },
  footnote: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
});
