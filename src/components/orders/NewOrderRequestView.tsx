import { Image } from 'expo-image';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SlideToConfirm } from '@/components/ui/SlideToConfirm';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';
import {
  buildNewOrderRequestPresentation,
} from '@/orders/newOrderRequest';

const deliveryIllustration = require('@/assets/images/orders/new-order-request.png');

type NewOrderRequestViewProps = {
  /** Opaque reset key — never display this as order content. */
  resetKey: string;
  busy?: boolean;
  canAccept?: boolean;
  canReject?: boolean;
  onAccept: () => boolean | void | Promise<boolean | void>;
  onReject: () => boolean | void | Promise<boolean | void>;
};

/**
 * Full-screen New Order Request — no order-private fields.
 * Accept / Reject use SlideToConfirm (worklet-safe).
 */
export function NewOrderRequestView({
  resetKey,
  busy = false,
  canAccept = true,
  canReject = true,
  onAccept,
  onReject,
}: NewOrderRequestViewProps) {
  const insets = useSafeAreaInsets();
  const copy = buildNewOrderRequestPresentation();
  const locked = busy;

  return (
    <View
      style={[
        styles.screen,
        {
          paddingTop: Math.max(insets.top, space.lg),
          paddingBottom: Math.max(insets.bottom, space.lg),
        },
      ]}
      testID="new-order-request-screen">
      <View style={styles.hero}>
        <View style={styles.illustrationRing} testID="new-order-request-illustration">
          <Image
            source={deliveryIllustration}
            style={styles.illustration}
            contentFit="cover"
            accessibilityLabel="Delivery rider illustration"
          />
        </View>
        <Text style={styles.title} testID="new-order-request-title">
          {copy.title}
        </Text>
        <Text style={styles.subtitle} testID="new-order-request-subtitle">
          {copy.subtitle}
        </Text>
      </View>

      <View style={styles.routeCard} testID="new-order-request-route">
        <View style={styles.rail}>
          <View style={styles.dotPickup} />
          <View style={styles.railLine} />
          <View style={styles.dotDrop} />
        </View>
        <View style={styles.routeLabels}>
          <Text style={styles.routeLabel}>{copy.pickupLabel}</Text>
          <Text style={styles.routeHint}>Store handoff</Text>
          <View style={styles.routeSpacer} />
          <Text style={styles.routeLabel}>{copy.dropoffLabel}</Text>
          <Text style={styles.routeHint}>Customer location after you accept</Text>
        </View>
      </View>

      <View style={styles.actions}>
        <SlideToConfirm
          key={`accept:${resetKey}`}
          label={copy.acceptLabel}
          resetKey={`accept:${resetKey}`}
          disabled={locked || !canAccept}
          loading={locked}
          onConfirm={onAccept}
          variant="default"
          testID="new-order-request-accept"
          accessibilityHint="Swipe all the way right to accept. Incomplete swipe cancels."
          statusMessage={
            !canAccept && !locked ? 'This request cannot be accepted right now.' : null
          }
        />
        <SlideToConfirm
          key={`reject:${resetKey}`}
          label={copy.rejectLabel}
          resetKey={`reject:${resetKey}`}
          disabled={locked || !canReject}
          loading={locked}
          onConfirm={onReject}
          variant="danger"
          testID="new-order-request-reject"
          accessibilityHint="Swipe all the way right to reject. Incomplete swipe cancels."
          statusTone="danger"
          statusMessage={
            !canReject && !locked ? 'This request cannot be rejected right now.' : null
          }
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.cream,
    paddingHorizontal: space.lg,
    justifyContent: 'space-between',
    gap: space.lg,
  },
  hero: {
    alignItems: 'center',
    gap: space.md,
    paddingTop: space.md,
  },
  illustrationRing: {
    width: 196,
    height: 196,
    borderRadius: 98,
    overflow: 'hidden',
    backgroundColor: colors.ink,
    borderWidth: 3,
    borderColor: colors.primary,
  },
  illustration: {
    width: '100%',
    height: '100%',
  },
  title: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.title.size,
    lineHeight: typeScale.title.line,
    color: colors.text,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: fonts.medium,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
    textAlign: 'center',
    maxWidth: 320,
  },
  routeCard: {
    flexDirection: 'row',
    gap: space.md,
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: space.lg,
  },
  rail: {
    width: 14,
    alignItems: 'center',
    paddingTop: 4,
  },
  dotPickup: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.primary,
    borderWidth: 2,
    borderColor: colors.primaryInk,
  },
  railLine: {
    flex: 1,
    width: 2,
    minHeight: 48,
    marginVertical: 6,
    backgroundColor: colors.border,
    borderRadius: 1,
  },
  dotDrop: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.ink,
  },
  routeLabels: {
    flex: 1,
    minWidth: 0,
  },
  routeLabel: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
  },
  routeHint: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
    marginTop: 2,
  },
  routeSpacer: {
    height: space.lg,
  },
  actions: {
    gap: space.md,
    paddingBottom: space.sm,
  },
});
