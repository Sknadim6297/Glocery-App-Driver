import { useEffect, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { INCOMING_ORDER_ALERT_MS } from '@/constants/incomingOrderAlert';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';
import type { IncomingAlertOrder } from '@/orders/incomingOrderAlertLogic';
import {
  isPopupOnlyOrder,
  remainingOfferSeconds,
} from '@/orders/incomingOrderAlertLogic';

const CHARCOAL = '#1C1C1C';
const TOTAL_SECONDS = Math.round(INCOMING_ORDER_ALERT_MS / 1000);
const EXIT_MS = 280;
const URGENT_SECONDS = 5;

type IncomingOrderPopupProps = {
  visible: boolean;
  order: IncomingAlertOrder | null;
  presentationKey: number;
  deadlineAt: number;
  busy: boolean;
  canAccept: boolean;
  disableActionsForPopupOnly?: boolean;
  onAccept: (orderId: string) => void;
  onDecline: (orderId: string) => void;
  onDismiss: () => void;
  onViewAll: () => void;
  onExitComplete?: () => void;
  exitRequested?: boolean;
};

/**
 * Uber-style single-order incoming request sheet.
 * Countdown + progress bar follow the host's absolute deadline.
 */
export function IncomingOrderPopup({
  visible,
  order,
  presentationKey,
  deadlineAt,
  busy,
  canAccept,
  disableActionsForPopupOnly = true,
  onAccept,
  onDecline,
  onDismiss,
  onViewAll,
  onExitComplete,
  exitRequested = false,
}: IncomingOrderPopupProps) {
  const insets = useSafeAreaInsets();
  const [translateY] = useState(() => new Animated.Value(420));
  const [progress] = useState(() => new Animated.Value(1));
  const [secondsLeft, setSecondsLeft] = useState(TOTAL_SECONDS);

  const popupOnly =
    disableActionsForPopupOnly && order != null && isPopupOnlyOrder(order);
  const declineDisabled = busy || popupOnly || !order || exitRequested;
  const acceptDisabled = !canAccept || busy || popupOnly || !order || exitRequested;
  const show = visible && order != null;
  const urgent = secondsLeft <= URGENT_SECONDS;

  useEffect(() => {
    if (!show || deadlineAt <= 0) return;

    const remaining = Math.max(0, deadlineAt - Date.now());
    translateY.setValue(420);
    progress.stopAnimation();
    progress.setValue(remaining / INCOMING_ORDER_ALERT_MS);

    Animated.parallel([
      Animated.spring(translateY, {
        toValue: 0,
        useNativeDriver: true,
        friction: 9,
        tension: 68,
      }),
      Animated.timing(progress, {
        toValue: 0,
        duration: remaining,
        easing: Easing.linear,
        useNativeDriver: false,
      }),
    ]).start();

    const tick = setInterval(() => {
      setSecondsLeft(remainingOfferSeconds(deadlineAt));
    }, 200);

    return () => {
      clearInterval(tick);
      progress.stopAnimation();
    };
  }, [show, order?.id, presentationKey, deadlineAt, translateY, progress]);

  useEffect(() => {
    if (!exitRequested) return;

    progress.stopAnimation();
    const anim = Animated.timing(translateY, {
      toValue: 520,
      duration: EXIT_MS,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start(({ finished }) => {
      if (!finished) return;
      onExitComplete?.();
    });

    return () => {
      anim.stop();
    };
  }, [exitRequested, onExitComplete, progress, translateY]);

  return (
    <Modal
      visible={show}
      transparent
      animationType="none"
      onRequestClose={onDismiss}
      statusBarTranslucent>
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onDismiss}
          accessibilityLabel="Dismiss incoming order"
        />
        <Animated.View
          style={[
            styles.sheet,
            {
              paddingBottom: Math.max(insets.bottom, space.md),
              transform: [{ translateY }],
            },
          ]}
          testID="incoming-order-popup">
          <View style={styles.handle} />

          <View style={styles.header}>
            <Text style={styles.liveBadge}>NEW REQUEST</Text>
            <View style={styles.headerRight}>
              <Text
                style={[styles.countdown, urgent && styles.countdownUrgent]}
                accessibilityLabel={`Offer expires in ${secondsLeft} seconds`}
                testID="incoming-countdown">
                {secondsLeft}
                <Text style={[styles.countdownUnit, urgent && styles.countdownUrgent]}>s</Text>
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close"
                onPress={onDismiss}
                style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}
                testID="incoming-order-close">
                <Text style={styles.closeText}>✕</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.card} testID={`incoming-order-${order?.id}`}>
            <View style={styles.cardTop}>
              <Text style={styles.orderId}>#{order?.id}</Text>
              {order?.payout ? <Text style={styles.payout}>{order.payout}</Text> : null}
            </View>

            <View style={styles.timeline}>
              <View style={styles.timelineRail}>
                <View style={styles.dotPickup} />
                <View style={styles.timelineLine} />
                <View style={styles.dotDrop} />
              </View>
              <View style={styles.timelineCopy}>
                <View>
                  <Text style={styles.timelineLabel}>Pickup</Text>
                  <Text style={styles.timelineValue} numberOfLines={2}>
                    {order?.pickup}
                  </Text>
                </View>
                <View>
                  <Text style={styles.timelineLabel}>Drop-off</Text>
                  <Text style={styles.timelineValue} numberOfLines={2}>
                    {order?.dropoff}
                  </Text>
                </View>
              </View>
            </View>

            <View style={styles.meta}>
              {order ? <Text style={styles.metaText}>{order.itemCount} items</Text> : null}
              {order ? <Text style={styles.metaText}>{order.payment}</Text> : null}
              {order?.distance ? <Text style={styles.metaText}>{order.distance}</Text> : null}
              {order?.eta ? <Text style={styles.metaText}>{order.eta}</Text> : null}
            </View>
          </View>

          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Decline ${order?.id ?? ''}`}
              disabled={declineDisabled}
              onPress={() => order && onDecline(order.id)}
              style={({ pressed }) => [
                styles.declineBtn,
                declineDisabled && styles.disabled,
                pressed && !declineDisabled && styles.pressed,
              ]}
              testID={`incoming-decline-${order?.id}`}>
              <Text style={styles.declineText}>Decline</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Accept ${order?.id ?? ''}`}
              disabled={acceptDisabled}
              onPress={() => order && onAccept(order.id)}
              style={({ pressed }) => [
                styles.acceptBtn,
                acceptDisabled && styles.disabled,
                pressed && !acceptDisabled && styles.pressed,
              ]}
              testID={`incoming-accept-${order?.id}`}>
              <Text style={styles.acceptText}>Accept</Text>
            </Pressable>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="View all new orders"
            onPress={onViewAll}
            style={({ pressed }) => [styles.viewAllBtn, pressed && styles.pressed]}
            testID="incoming-view-all">
            <Text style={styles.viewAllText}>View all in New Orders</Text>
          </Pressable>

          <View
            style={[styles.progressTrack, urgent && styles.progressTrackUrgent]}
            accessibilityElementsHidden>
            <Animated.View
              style={[
                styles.progressFill,
                urgent && styles.progressFillUrgent,
                {
                  width: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0%', '100%'],
                  }),
                },
              ]}
            />
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 18, 32, 0.48)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    paddingTop: space.sm,
    paddingHorizontal: space.lg,
    gap: space.md,
    overflow: 'hidden',
  },
  handle: {
    alignSelf: 'center',
    width: 42,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    marginBottom: space.xs,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  liveBadge: {
    fontFamily: fonts.extrabold,
    fontSize: 11,
    letterSpacing: 0.7,
    color: colors.ink,
    backgroundColor: colors.primary,
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.softBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: CHARCOAL,
  },
  card: {
    borderRadius: radii.sm,
    padding: space.md,
    gap: space.md,
    backgroundColor: colors.cream,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  orderId: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.label.size,
    color: CHARCOAL,
  },
  payout: {
    fontFamily: fonts.extrabold,
    fontSize: 18,
    color: colors.primaryInk,
  },
  timeline: {
    flexDirection: 'row',
    gap: space.md,
  },
  timelineRail: {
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
  timelineLine: {
    width: 2,
    flex: 1,
    minHeight: 28,
    backgroundColor: colors.border,
    marginVertical: 4,
  },
  dotDrop: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.ink,
  },
  timelineCopy: {
    flex: 1,
    gap: space.md,
  },
  timelineLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
    marginBottom: 2,
  },
  timelineValue: {
    fontFamily: fonts.bold,
    fontSize: typeScale.body.size,
    color: CHARCOAL,
  },
  meta: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  metaText: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
    backgroundColor: colors.white,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.pill,
    overflow: 'hidden',
  },
  actions: {
    flexDirection: 'row',
    gap: space.sm,
  },
  declineBtn: {
    flex: 1,
    minHeight: 52,
    borderRadius: radii.xs,
    backgroundColor: colors.softBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  declineText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    color: colors.textSecondary,
  },
  acceptBtn: {
    flex: 1.35,
    minHeight: 52,
    borderRadius: radii.xs,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  acceptText: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.label.size,
    color: colors.ink,
  },
  countdown: {
    minWidth: 44,
    textAlign: 'right',
    fontFamily: fonts.extrabold,
    fontSize: 28,
    lineHeight: 32,
    color: CHARCOAL,
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  },
  countdownUnit: {
    fontFamily: fonts.bold,
    fontSize: 16,
    lineHeight: 32,
    color: colors.textSecondary,
    letterSpacing: 0,
  },
  countdownUrgent: {
    color: colors.danger,
  },
  disabled: {
    opacity: 0.45,
  },
  viewAllBtn: {
    minHeight: 44,
    borderRadius: radii.xs,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewAllText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.white,
  },
  progressTrack: {
    height: 4,
    marginHorizontal: -space.lg,
    backgroundColor: colors.borderSubtle,
  },
  progressTrackUrgent: {
    backgroundColor: 'rgba(196, 43, 54, 0.16)',
  },
  progressFill: {
    height: 4,
    backgroundColor: colors.primary,
  },
  progressFillUrgent: {
    backgroundColor: colors.danger,
  },
  pressed: {
    opacity: 0.88,
  },
});
