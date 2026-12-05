import { StyleSheet, Text, View } from 'react-native';

import { OfferRadarTimer } from '@/components/orders/OfferRadarTimer';
import { ActionButton } from '@/components/ui/ActionButton';
import type { DemoOrderRequest } from '@/constants/dashboardDemo';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';
import { formatOfferDropoffPreview } from '@/orders/mockDeliveryServices';

type OrderOfferCardProps = {
  order: DemoOrderRequest;
  onAccept?: () => void;
  onDecline?: () => void;
  acceptDisabled?: boolean;
  declineDisabled?: boolean;
  showActions?: boolean;
  /** Hide radar when the host already shows a large countdown (e.g. incoming sheet). */
  hideTimer?: boolean;
  compact?: boolean;
  testID?: string;
};

/**
 * Shared delivery-order card — route rail, payout, meta.
 * Accept / Decline open Active Delivery or remove the offer (demo state).
 */
export function OrderOfferCard({
  order,
  onAccept,
  onDecline,
  acceptDisabled = false,
  declineDisabled = false,
  showActions = true,
  hideTimer = false,
  compact = false,
  testID,
}: OrderOfferCardProps) {
  const cardTestId = testID ?? `order-offer-${order.id}`;
  const storeAssigned = order.storeAssigned === true;
  const showRadar =
    !hideTimer && order.offerDeadlineAt != null && order.offerDeadlineAt > 0;

  return (
    <View style={[styles.card, compact && styles.cardCompact]} testID={cardTestId}>
      <View style={styles.top}>
        <View style={styles.idBlock}>
          <Text style={styles.idLabel}>{storeAssigned ? 'Assigned order' : 'Order'}</Text>
          <Text style={styles.idValue}>#{order.id}</Text>
          {order.payout ? (
            <Text style={styles.payout} testID={`${cardTestId}-payout`}>
              {order.payout}
            </Text>
          ) : null}
        </View>
        {showRadar ? (
          <OfferRadarTimer
            deadlineAt={order.offerDeadlineAt}
            compact={compact}
            testID={`${cardTestId}-radar`}
          />
        ) : storeAssigned ? (
          <View style={styles.assignedChip} testID={`${cardTestId}-assigned-badge`}>
            <Text style={styles.assignedChipText}>Assigned</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.timeline}>
        <View style={styles.rail}>
          <View style={styles.dotPickup} />
          <View style={styles.railLine} />
          <View style={styles.dotDrop} />
        </View>
        <View style={styles.stops}>
          <View style={styles.stop}>
            <Text style={styles.stopLabel}>Pickup</Text>
            <Text style={styles.stopTitle} numberOfLines={1}>
              {order.pickup}
            </Text>
            {order.pickupAddress ? (
              <Text style={styles.stopAddress} numberOfLines={compact ? 1 : 2}>
                {order.pickupAddress}
              </Text>
            ) : null}
          </View>
          <View style={styles.stop}>
            <Text style={styles.stopLabel}>Drop-off</Text>
            <Text
              style={styles.stopTitle}
              numberOfLines={2}
              testID={`${cardTestId}-dropoff-preview`}>
              {formatOfferDropoffPreview(order)}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.meta}>
        <Text style={styles.metaChip}>
          {order.itemCount} {order.itemCount === 1 ? 'item' : 'items'}
        </Text>
        <Text style={styles.metaChip}>{order.payment}</Text>
        {order.distance ? (
          <Text style={styles.metaChip} testID={`${cardTestId}-distance`}>
            {order.distance}
          </Text>
        ) : null}
        {order.eta ? <Text style={styles.metaChip}>{order.eta}</Text> : null}
      </View>

      {showActions && onAccept && onDecline ? (
        <View style={styles.actions}>
          <ActionButton
            label="Decline"
            variant="ghost"
            flex
            disabled={declineDisabled}
            onPress={onDecline}
            accessibilityLabel={`Decline order ${order.id}`}
            testID={`${cardTestId}-decline`}
          />
          <ActionButton
            label="Accept"
            variant="primary"
            flex
            disabled={acceptDisabled}
            onPress={onAccept}
            accessibilityLabel={`Accept order ${order.id}`}
            testID={`${cardTestId}-accept`}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    padding: space.lg,
    gap: space.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  cardCompact: {
    padding: space.md,
    gap: space.sm,
  },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: space.md,
  },
  idBlock: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  idLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
  },
  idValue: {
    fontFamily: fonts.bold,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.text,
  },
  payout: {
    marginTop: 2,
    fontFamily: fonts.bold,
    fontSize: typeScale.titleSm.size,
    lineHeight: typeScale.titleSm.line,
    color: colors.text,
  },
  assignedChip: {
    backgroundColor: colors.softBackground,
    paddingHorizontal: space.sm,
    paddingVertical: 4,
    borderRadius: radii.xs,
  },
  assignedChipText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.pending,
  },
  timeline: {
    flexDirection: 'row',
    gap: space.md,
  },
  rail: {
    width: 14,
    alignItems: 'center',
    paddingTop: 4,
  },
  dotPickup: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.primary,
    borderWidth: 2,
    borderColor: colors.primaryInk,
  },
  railLine: {
    flex: 1,
    width: 2,
    minHeight: 28,
    marginVertical: 4,
    backgroundColor: colors.border,
    borderRadius: 1,
  },
  dotDrop: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.ink,
  },
  stops: {
    flex: 1,
    minWidth: 0,
    gap: space.md,
  },
  stop: {
    gap: 2,
  },
  stopLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
  },
  stopTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
  },
  stopAddress: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  meta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  metaChip: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
    backgroundColor: colors.softBackground,
    paddingHorizontal: space.sm,
    paddingVertical: 4,
    borderRadius: radii.xs,
    overflow: 'hidden',
  },
  actions: {
    flexDirection: 'row',
    gap: space.sm,
    marginTop: space.xs,
  },
});
