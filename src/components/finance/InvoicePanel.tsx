import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import {
  DEMO_INVOICES,
  DEMO_INVOICE_SUMMARY,
  INVOICE_STATUS_LABELS,
  type InvoiceEntry,
  type InvoiceStatus,
} from '@/constants/financeDemo';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';

const CHARCOAL = '#1C1C1C';

/**
 * Partner invoice desk — clean corporate logistics layout.
 * Local presentation data only.
 */
export function InvoicePanel() {
  const [selectedId, setSelectedId] = useState<string>(DEMO_INVOICES[0]?.id ?? '');
  const selected = DEMO_INVOICES.find((item) => item.id === selectedId) ?? DEMO_INVOICES[0];

  return (
    <View style={styles.root} testID="invoice-panel">
      <View style={styles.summaryCard}>
        <View style={styles.summaryTop}>
          <View style={styles.summaryCopy}>
            <Text style={styles.eyebrow}>Invoice period</Text>
            <Text style={styles.month}>{DEMO_INVOICE_SUMMARY.monthLabel}</Text>
          </View>
          <View style={styles.countPill}>
            <Text style={styles.countPillText}>{DEMO_INVOICE_SUMMARY.invoiceCount} invoices</Text>
          </View>
        </View>

        <View style={styles.summaryGrid}>
          <SummaryStat label="Last paid" value={DEMO_INVOICE_SUMMARY.lastPaid} />
          <View style={styles.summaryDivider} />
          <SummaryStat label="Pending net" value={DEMO_INVOICE_SUMMARY.pendingNet} emphasize />
          <View style={styles.summaryDivider} />
          <SummaryStat label="Paid" value={`${DEMO_INVOICE_SUMMARY.paidCount}`} />
        </View>
      </View>

      {selected ? <InvoiceDetailCard invoice={selected} /> : null}

      <Text style={styles.sectionTitle}>All invoices</Text>

      <View style={styles.list}>
        {DEMO_INVOICES.map((invoice, index) => {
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
                index < DEMO_INVOICES.length - 1 && styles.rowBorder,
                pressed && styles.pressed,
              ]}
              testID={`invoice-row-${invoice.id}`}>
              <View style={styles.docIcon}>
                <View style={styles.docSheet}>
                  <View style={styles.docLine} />
                  <View style={[styles.docLine, styles.docLineShort]} />
                  <View style={styles.docLine} />
                </View>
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
        })}
      </View>

      <Text style={styles.footnote}>
        Invoice amounts shown are for partner review on this device. Final settlement is confirmed by
        your assigned store.
      </Text>
    </View>
  );
}

function InvoiceDetailCard({ invoice }: { invoice: InvoiceEntry }) {
  return (
    <View style={styles.detailCard} testID="invoice-detail">
      <View style={styles.detailHeader}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.detailEyebrow}>Selected invoice</Text>
          <Text style={styles.detailId} numberOfLines={1}>
            {invoice.id}
          </Text>
        </View>
        <StatusChip status={invoice.status} />
      </View>

      <Text style={styles.detailPeriod}>{invoice.periodLabel}</Text>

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

function SummaryStat({
  label,
  value,
  emphasize = false,
}: {
  label: string;
  value: string;
  emphasize?: boolean;
}) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, emphasize && styles.statValueEmphasize]}>{value}</Text>
    </View>
  );
}

function MetaCell({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metaCell}>
      <Text style={styles.metaLabel}>{label}</Text>
      <Text style={styles.metaValue}>{value}</Text>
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
    gap: space.md,
  },
  summaryCard: {
    backgroundColor: colors.ink,
    borderRadius: radii.md,
    padding: space.lg,
    gap: space.lg,
  },
  summaryTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: space.md,
  },
  summaryCopy: {
    flex: 1,
    gap: 4,
  },
  eyebrow: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: 'rgba(255,255,255,0.55)',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  month: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.title.size,
    lineHeight: typeScale.title.line,
    color: colors.white,
  },
  countPill: {
    backgroundColor: colors.primary,
    borderRadius: radii.pill,
    paddingHorizontal: space.md,
    paddingVertical: 6,
  },
  countPillText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.micro.size,
    color: colors.ink,
  },
  summaryGrid: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: radii.sm,
    paddingVertical: space.md,
  },
  summaryDivider: {
    width: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  stat: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: space.xs,
  },
  statLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: 'rgba(255,255,255,0.5)',
  },
  statValue: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.white,
  },
  statValueEmphasize: {
    color: colors.primary,
  },
  detailCard: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: space.lg,
    gap: space.md,
  },
  detailHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
  },
  detailEyebrow: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  detailId: {
    marginTop: 2,
    fontFamily: fonts.extrabold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: CHARCOAL,
  },
  detailPeriod: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.body.size,
    color: CHARCOAL,
  },
  detailMetaRow: {
    flexDirection: 'row',
    gap: space.sm,
  },
  metaCell: {
    flex: 1,
    backgroundColor: colors.softBackground,
    borderRadius: radii.xs,
    padding: space.md,
    gap: 2,
  },
  metaLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
  },
  metaValue: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: CHARCOAL,
  },
  amountBlock: {
    gap: space.sm,
    paddingTop: space.xs,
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
    color: CHARCOAL,
  },
  amountLabelMuted: {
    color: colors.textSecondary,
  },
  amountValue: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: CHARCOAL,
  },
  amountValueStrong: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.body.size,
    color: CHARCOAL,
  },
  amountRule: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginVertical: 2,
  },
  sectionTitle: {
    marginTop: space.xs,
    fontFamily: fonts.extrabold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: CHARCOAL,
  },
  list: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  row: {
    minHeight: 72,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    backgroundColor: colors.white,
  },
  rowActive: {
    backgroundColor: '#FFF8D6',
  },
  rowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E6E6E6',
  },
  pressed: {
    opacity: 0.88,
  },
  docIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.softBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docSheet: {
    width: 18,
    height: 22,
    borderRadius: 2,
    borderWidth: 1.5,
    borderColor: CHARCOAL,
    paddingTop: 5,
    gap: 3,
    alignItems: 'center',
  },
  docLine: {
    width: 10,
    height: 1.5,
    backgroundColor: CHARCOAL,
  },
  docLineShort: {
    width: 7,
  },
  rowCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  rowId: {
    fontFamily: fonts.bold,
    fontSize: typeScale.caption.size,
    color: CHARCOAL,
  },
  rowPeriod: {
    fontFamily: fonts.regular,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
  },
  rowRight: {
    alignItems: 'flex-end',
    gap: 6,
  },
  rowNet: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.label.size,
    color: CHARCOAL,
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
