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

import { OrderOfferCard } from '@/components/orders/OrderOfferCard';
import { ActionButton } from '@/components/ui/ActionButton';
import { INCOMING_ORDER_ALERT_MS } from '@/constants/incomingOrderAlert';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';
import type { IncomingAlertOrder } from '@/orders/incomingOrderAlertLogic';
import {
  isPopupOnlyOrder,
  remainingOfferSeconds,
} from '@/orders/incomingOrderAlertLogic';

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
 * Incoming order alert sheet — Accept / Decline (same actions as New Orders cards).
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
  const timed = deadlineAt > 0;
  const urgent = timed && secondsLeft <= URGENT_SECONDS;
  const storeAssigned = order?.storeAssigned === true;

  useEffect(() => {
    if (!show) return;

    translateY.setValue(420);
    progress.stopAnimation();

    const remaining = timed ? Math.max(0, deadlineAt - Date.now()) : 0;
    if (timed) {
      progress.setValue(remaining / INCOMING_ORDER_ALERT_MS);
    } else {
      progress.setValue(0);
    }

    const animations: Animated.CompositeAnimation[] = [
      Animated.timing(translateY, {
        toValue: 0,
        duration: 320,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ];

    if (timed && remaining > 0) {
      animations.push(
        Animated.timing(progress, {
          toValue: 0,
          duration: remaining,
          easing: Easing.linear,
          useNativeDriver: false,
        }),
      );
    }

    Animated.parallel(animations).start();

    if (!timed) {
      return () => {
        progress.stopAnimation();
      };
    }

    const tick = setInterval(() => {
      setSecondsLeft(remainingOfferSeconds(deadlineAt));
    }, 200);

    return () => {
      clearInterval(tick);
      progress.stopAnimation();
    };
  }, [show, order?.id, presentationKey, deadlineAt, timed, translateY, progress]);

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
            <Text style={styles.liveBadge}>
              {storeAssigned ? 'Store assigned' : 'New request'}
            </Text>
            <View style={styles.headerRight}>
              {timed ? (
                <Text
                  style={[styles.countdown, urgent && styles.countdownUrgent]}
                  accessibilityLabel={`Alert expires in ${secondsLeft} seconds`}
                  testID="incoming-countdown">
                  {secondsLeft}
                  <Text style={[styles.countdownUnit, urgent && styles.countdownUrgent]}>s</Text>
                </Text>
              ) : null}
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

          {order ? (
            <OrderOfferCard
              order={order}
              hideTimer
              showActions={false}
              testID={`incoming-order-${order.id}`}
            />
          ) : null}

          <View style={styles.actions}>
            <ActionButton
              label="Decline"
              variant="ghost"
              flex
              disabled={declineDisabled}
              onPress={() => order && onDecline(order.id)}
              accessibilityLabel={`Decline ${order?.id ?? ''}`}
              testID={`incoming-decline-${order?.id}`}
            />
            <ActionButton
              label="Accept"
              variant="primary"
              flex
              disabled={acceptDisabled}
              onPress={() => order && onAccept(order.id)}
              accessibilityLabel={`Accept ${order?.id ?? ''}`}
              testID={`incoming-accept-${order?.id}`}
            />
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="View all new orders"
            onPress={onViewAll}
            style={({ pressed }) => [styles.viewAll, pressed && styles.pressed]}
            testID="incoming-view-all">
            <Text style={styles.viewAllText}>View all in New Orders</Text>
          </Pressable>

          {timed ? (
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
          ) : null}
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
    fontFamily: fonts.bold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.ink,
    backgroundColor: colors.primary,
    overflow: 'hidden',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.xs,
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
    color: colors.ink,
  },
  actions: {
    flexDirection: 'row',
    gap: space.sm,
  },
  viewAll: {
    minHeight: 48,
    borderRadius: radii.sm,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewAllText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.white,
  },
  countdown: {
    minWidth: 44,
    textAlign: 'right',
    fontFamily: fonts.bold,
    fontSize: 28,
    lineHeight: 32,
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  countdownUnit: {
    fontFamily: fonts.bold,
    fontSize: 16,
    lineHeight: 32,
    color: colors.textSecondary,
  },
  countdownUrgent: {
    color: colors.danger,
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
