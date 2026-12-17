import { StyleSheet, Text, View } from 'react-native';

import { ProductThumb } from '@/components/orders/ProductThumb';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';

type OrderProductListItem = {
  id?: string;
  name?: string;
  qty?: number;
  unit?: string;
  imageUrl?: string;
  unitPriceLabel?: string;
};

type OrderProductListProps = {
  items: OrderProductListItem[];
  paymentLabel: string;
  paymentStatusLabel?: string | null;
  orderAmountLabel?: string | null;
  orderAmountTitle?: string;
  collectAmountLabel?: string | null;
  liveMode?: boolean;
};

/** Packed lines for the active order. Prices render only when provided. */
export function OrderProductList({
  items,
  paymentLabel,
  paymentStatusLabel,
  orderAmountLabel,
  orderAmountTitle = 'Order amount',
  collectAmountLabel,
  liveMode = false,
}: OrderProductListProps) {
  const paymentMeta = [paymentLabel, paymentStatusLabel?.trim() || null, orderAmountLabel || null]
    .filter(Boolean)
    .join(' · ');
  return (
    <View style={styles.panel} testID="active-product-list">
      <View style={styles.header}>
        <Text style={styles.title}>Packed items</Text>
        <Text style={styles.meta} testID="active-payment-mode">
          {paymentMeta}
        </Text>
      </View>
      {orderAmountLabel ? (
        <Text style={styles.amount} testID="active-order-amount">
          {orderAmountTitle} {orderAmountLabel}
        </Text>
      ) : null}
      {collectAmountLabel ? (
        <Text style={styles.amount} testID="active-collect-amount">
          Amount to collect {collectAmountLabel}
        </Text>
      ) : null}
      {items.length === 0 ? (
        <Text style={styles.empty} testID="active-product-empty">
          Product details are not available yet.
        </Text>
      ) : (
        items.map((item, index) => {
          const unit = item.unit?.trim();
          const price = item.unitPriceLabel?.trim();
          return (
            <View key={`${item.id ?? 'item'}:${index}`} style={styles.row} testID={`active-product-${item.id}`}>
              <ProductThumb
                imageUrl={item.imageUrl}
                size={48}
                label={item.name ?? 'Product name unavailable'}
                liveMode={liveMode}
                testID={`active-product-thumb-${item.id}`}
              />
              <View style={styles.copy}>
                <Text style={styles.name} numberOfLines={2}>
                  {item.name ?? 'Product name unavailable'}
                </Text>
                <Text style={styles.qty}>
                  {item.qty == null
                    ? 'Quantity unavailable'
                    : `Ordered ${item.qty}${unit ? ` ${unit}` : ''}`}
                  {price ? ` · ${price}` : liveMode ? ' · Price unavailable' : ''}
                </Text>
              </View>
            </View>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingHorizontal: space.lg,
    paddingVertical: space.lg,
    gap: space.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: space.md,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
  },
  meta: {
    flexShrink: 1,
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
    textAlign: 'right',
  },
  amount: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
  },
  empty: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  copy: {
    flex: 1,
    gap: 2,
  },
  name: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.text,
  },
  qty: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
});
