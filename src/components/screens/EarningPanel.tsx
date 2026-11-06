import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';

const PERIODS = ['Today', 'Week', 'Month'] as const;

const DEMO_EARNINGS = [
  { id: 'ACR148856', date: '05/11/2026', amount: '₹320.00', type: 'Delivery' },
  { id: 'ACR148851', date: '05/11/2026', amount: '₹185.00', type: 'Delivery' },
  { id: 'ACR148840', date: '04/11/2026', amount: '₹245.00', type: 'Delivery' },
  { id: 'ACR148832', date: '04/11/2026', amount: '₹160.00', type: 'Delivery' },
  { id: 'ACR148819', date: '03/11/2026', amount: '₹290.00', type: 'Delivery' },
  { id: 'ACR148805', date: '03/11/2026', amount: '₹210.00', type: 'Delivery' },
] as const;

const SNAPSHOT = [
  { label: 'Deliveries', value: '24' },
  { label: 'Avg / order', value: '₹75' },
  { label: 'Tips', value: '₹180' },
] as const;

type EarningPanelProps = {
  period: (typeof PERIODS)[number];
  onPeriodChange: (period: (typeof PERIODS)[number]) => void;
  /** COD cash in hand — owed to store, not driver earnings. */
  codCashInHandLabel?: string;
  /** Unsettled COD pending handover. */
  codPendingLabel?: string;
};

/**
 * Premium earnings desk — Slate Dispatch.
 * Ink hero, brass accents, clean daily ledger. UI preview only.
 * COD figures are store obligations and are never mixed into driver earnings.
 */
export function EarningPanel({
  period,
  onPeriodChange,
  codCashInHandLabel,
  codPendingLabel,
}: EarningPanelProps) {
  return (
    <View style={styles.root}>
      <LinearGradient
        colors={['#1A2438', colors.ink, '#070B14']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.hero}>
        <View style={styles.heroGlow} />
        <View style={styles.heroTop}>
          <View style={styles.heroCopy}>
            <Text style={styles.heroEyebrow}>Driver earnings</Text>
            <Text style={styles.heroAmount}>₹1,800</Text>
            <Text style={styles.heroMeta}>Settled this {period.toLowerCase()}</Text>
          </View>
          <View style={styles.walletBadge}>
            <View style={styles.walletBody}>
              <View style={styles.walletFlap} />
              <View style={styles.walletSlot} />
            </View>
          </View>
        </View>
        <View style={styles.heroPayout}>
          <Text style={styles.heroPayoutLabel}>Next payout</Text>
          <Text style={styles.heroPayoutValue}>Fri · ₹1,250</Text>
        </View>
      </LinearGradient>

      <View style={styles.periodRow}>
        {PERIODS.map((item) => {
          const active = item === period;
          return (
            <Pressable
              key={item}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${item} earnings`}
              onPress={() => onPeriodChange(item)}
              style={[styles.periodChip, active && styles.periodChipActive]}
              testID={`earning-period-${item.toLowerCase()}`}>
              <Text style={[styles.periodText, active && styles.periodTextActive]}>{item}</Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.snapshotRow}>
        {SNAPSHOT.map((item) => (
          <View key={item.label} style={styles.snapshotCard}>
            <Text style={styles.snapshotValue}>{item.value}</Text>
            <Text style={styles.snapshotLabel}>{item.label}</Text>
          </View>
        ))}
      </View>

      {(codCashInHandLabel || codPendingLabel) && (
        <View style={styles.codStrip} testID="earning-cod-strip">
          <Text style={styles.codStripTitle}>COD (owed to store)</Text>
          <Text style={styles.codStripLine}>Cash in hand · {codCashInHandLabel ?? '₹0.00'}</Text>
          <Text style={styles.codStripLine}>Pending handover · {codPendingLabel ?? '₹0.00'}</Text>
          <Text style={styles.codStripNote}>
            Not driver payout. Settle via COD Settlement.
          </Text>
        </View>
      )}

      <View style={styles.listHeader}>
        <Text style={styles.listTitle}>Daily earnings</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Filter by date"
          style={styles.calendarChip}
          testID="earning-calendar">
          <View style={styles.calendarIcon}>
            <View style={styles.calendarTop} />
            <View style={styles.calendarBody} />
          </View>
          <Text style={styles.calendarLabel}>Nov 2026</Text>
        </Pressable>
      </View>

      {DEMO_EARNINGS.map((entry) => (
        <Pressable
          key={entry.id}
          accessibilityRole="button"
          accessibilityLabel={`Order ${entry.id}, ${entry.amount}`}
          style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
          testID={`earning-row-${entry.id}`}>
          <View style={styles.rowIcon}>
            <View style={styles.receiptSheet}>
              <View style={styles.receiptLine} />
              <View style={[styles.receiptLine, styles.receiptLineShort]} />
              <View style={styles.receiptLine} />
            </View>
          </View>
          <View style={styles.rowCopy}>
            <Text style={styles.rowId}>Order Id #{entry.id}</Text>
            <Text style={styles.rowType}>{entry.type}</Text>
          </View>
          <View style={styles.rowMeta}>
            <Text style={styles.rowDate}>{entry.date}</Text>
            <Text style={styles.rowAmount}>{entry.amount}</Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}

export type EarningPeriod = (typeof PERIODS)[number];

const styles = StyleSheet.create({
  root: {
    gap: space.md,
  },
  codStrip: {
    backgroundColor: colors.softYellow,
    borderRadius: radii.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: space.md,
    gap: 4,
  },
  codStripTitle: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  codStripLine: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.primaryInk,
  },
  codStripNote: {
    fontFamily: fonts.regular,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
  },
  hero: {
    borderRadius: radii.lg,
    padding: space.xl,
    overflow: 'hidden',
    ...shadow.fab,
  },
  heroGlow: {
    position: 'absolute',
    top: -40,
    right: -20,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: 'rgba(228, 172, 9, 0.18)',
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: space.md,
  },
  heroCopy: {
    flex: 1,
    gap: 4,
  },
  heroEyebrow: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: 'rgba(255,255,255,0.62)',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  heroAmount: {
    marginTop: 2,
    fontFamily: fonts.extrabold,
    fontSize: 36,
    lineHeight: 42,
    color: colors.white,
    letterSpacing: -0.5,
  },
  heroMeta: {
    marginTop: 2,
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: 'rgba(255,255,255,0.5)',
  },
  walletBadge: {
    width: 52,
    height: 52,
    borderRadius: radii.sm,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  walletBody: {
    width: 26,
    height: 20,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: colors.ink,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  walletFlap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 6,
    backgroundColor: colors.ink,
    opacity: 0.35,
  },
  walletSlot: {
    alignSelf: 'center',
    marginBottom: 4,
    width: 10,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: colors.ink,
  },
  heroPayout: {
    marginTop: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.12)',
  },
  heroPayoutLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: 'rgba(255,255,255,0.55)',
  },
  heroPayoutValue: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.brightYellow,
  },
  periodRow: {
    flexDirection: 'row',
    gap: space.sm,
  },
  periodChip: {
    flex: 1,
    height: 40,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  periodChipActive: {
    backgroundColor: colors.ink,
    borderColor: colors.ink,
  },
  periodText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.textSecondary,
  },
  periodTextActive: {
    color: colors.white,
  },
  snapshotRow: {
    flexDirection: 'row',
    gap: space.sm,
  },
  snapshotCard: {
    flex: 1,
    backgroundColor: colors.white,
    borderRadius: radii.md,
    paddingVertical: space.md,
    paddingHorizontal: space.sm,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    ...shadow.soft,
  },
  snapshotValue: {
    fontFamily: fonts.extrabold,
    fontSize: 18,
    lineHeight: 22,
    color: colors.text,
  },
  snapshotLabel: {
    marginTop: 2,
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  listHeader: {
    marginTop: space.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  listTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.text,
  },
  calendarChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: space.md,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  calendarIcon: {
    width: 14,
    height: 14,
    alignItems: 'center',
  },
  calendarTop: {
    width: 14,
    height: 3,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
    backgroundColor: colors.primary,
  },
  calendarBody: {
    width: 14,
    height: 10,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
    borderWidth: 1.5,
    borderTopWidth: 0,
    borderColor: colors.textSecondary,
  },
  calendarLabel: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.text,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.white,
    borderRadius: radii.md,
    paddingVertical: space.md,
    paddingHorizontal: space.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    ...shadow.soft,
  },
  rowPressed: {
    opacity: 0.88,
  },
  rowIcon: {
    width: 44,
    height: 44,
    borderRadius: radii.sm,
    backgroundColor: colors.softYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  receiptSheet: {
    width: 18,
    height: 22,
    borderRadius: 3,
    borderWidth: 1.5,
    borderColor: colors.primaryInk,
    paddingHorizontal: 3,
    paddingTop: 5,
    gap: 3,
  },
  receiptLine: {
    height: 1.5,
    borderRadius: 1,
    backgroundColor: colors.primaryInk,
    opacity: 0.7,
  },
  receiptLineShort: {
    width: '65%',
  },
  rowCopy: {
    flex: 1,
    gap: 2,
    minWidth: 0,
  },
  rowId: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
  },
  rowType: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  rowMeta: {
    alignItems: 'flex-end',
    gap: 2,
  },
  rowDate: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  rowAmount: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.primaryInk,
  },
});
