import { StyleSheet, Text, View } from 'react-native';

import type { PaymentBillBreakdown } from '@/orders/billPricing';
import { formatPaise } from '@/finance/money';
import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';

type PaymentBillBreakdownCardProps = {
  breakdown: PaymentBillBreakdown;
  /** Emphasize the net / amount-to-pay row. */
  amountToPayLabel?: string;
  testID?: string;
};

function Row({
  label,
  value,
  tone = 'default',
  testID,
}: {
  label: string;
  value: string;
  tone?: 'default' | 'muted' | 'emphasis' | 'danger';
  testID?: string;
}) {
  return (
    <View style={styles.row} testID={testID}>
      <Text
        style={[
          styles.rowLabel,
          tone === 'emphasis' && styles.emphasisLabel,
          tone === 'muted' && styles.muted,
        ]}>
        {label}
      </Text>
      <Text
        style={[
          styles.rowValue,
          tone === 'emphasis' && styles.emphasisValue,
          tone === 'danger' && styles.dangerValue,
          tone === 'muted' && styles.muted,
        ]}>
        {value}
      </Text>
    </View>
  );
}

export function PaymentBillBreakdownCard({
  breakdown,
  amountToPayLabel = 'Amount to Pay',
  testID = 'payment-bill-breakdown',
}: PaymentBillBreakdownCardProps) {
  if (!breakdown.pricingAvailable || breakdown.netTotalPaise == null) {
    return (
      <View style={styles.card} testID={testID}>
        <Text style={styles.title}>Price breakup</Text>
        <Text style={styles.unavailable} testID={`${testID}-unavailable`}>
          {breakdown.pricingUnavailableMessage ?? 'Pricing unavailable — contact support'}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.card} testID={testID}>
      <Text style={styles.title}>Price breakup</Text>
      {breakdown.originalItemTotalPaise != null ? (
        <Row
          label="Original item total"
          value={formatPaise(breakdown.originalItemTotalPaise)}
          testID={`${testID}-original`}
        />
      ) : null}
      {breakdown.rejectedDeductionPaise != null && breakdown.rejectedDeductionPaise > 0 ? (
        <Row
          label="Rejected items deduction"
          value={`−${formatPaise(breakdown.rejectedDeductionPaise)}`}
          tone="danger"
          testID={`${testID}-rejected`}
        />
      ) : null}
      {breakdown.deliveryFeePaise != null && breakdown.deliveryFeePaise > 0 ? (
        <Row label="Delivery fee" value={formatPaise(breakdown.deliveryFeePaise)} />
      ) : null}
      {breakdown.packagingFeePaise != null && breakdown.packagingFeePaise > 0 ? (
        <Row label="Packaging fee" value={formatPaise(breakdown.packagingFeePaise)} />
      ) : null}
      {breakdown.taxPaise != null && breakdown.taxPaise > 0 ? (
        <Row label="Tax" value={formatPaise(breakdown.taxPaise)} />
      ) : null}
      {breakdown.discountPaise != null && breakdown.discountPaise > 0 ? (
        <Row
          label="Discount"
          value={`−${formatPaise(breakdown.discountPaise)}`}
          tone="muted"
        />
      ) : null}
      <View style={styles.divider} />
      <Row
        label="Net total"
        value={formatPaise(breakdown.netTotalPaise)}
        tone="emphasis"
        testID={`${testID}-net`}
      />
      {breakdown.dueAmountPaise != null ? (
        <Row
          label={amountToPayLabel}
          value={formatPaise(breakdown.dueAmountPaise)}
          tone="emphasis"
          testID={`${testID}-due`}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: space.lg,
    gap: space.sm,
    ...shadow.card,
  },
  title: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.ink,
    marginBottom: space.xs,
  },
  unavailable: {
    fontFamily: fonts.medium,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.danger,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: space.md,
  },
  rowLabel: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
  },
  rowValue: {
    fontFamily: fonts.medium,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.ink,
  },
  emphasisLabel: {
    fontFamily: fonts.semibold,
    color: colors.ink,
  },
  emphasisValue: {
    fontFamily: fonts.bold,
    fontSize: typeScale.title.size,
    lineHeight: typeScale.title.line,
    color: colors.ink,
  },
  dangerValue: {
    color: colors.danger,
  },
  muted: {
    color: colors.textSecondary,
  },
  divider: {
    height: 1,
    backgroundColor: colors.borderSubtle,
    marginVertical: space.xs,
  },
});
