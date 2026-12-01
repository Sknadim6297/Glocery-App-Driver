import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { INCOMING_ORDER_ALERT_MS } from '@/constants/incomingOrderAlert';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';
import {
  offerProgress,
  remainingOfferSeconds,
} from '@/orders/incomingOrderAlertLogic';

type OfferRadarTimerProps = {
  deadlineAt?: number;
  /** Total window used for the progress bar (defaults to 20s alert window). */
  windowMs?: number;
  compact?: boolean;
  testID?: string;
};

/**
 * Shared offer radar timer — same absolute deadline for popup, dashboard, and New Orders.
 */
export function OfferRadarTimer({
  deadlineAt,
  windowMs = INCOMING_ORDER_ALERT_MS,
  compact = false,
  testID,
}: OfferRadarTimerProps) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (deadlineAt == null || deadlineAt <= 0) return;
    const tick = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(tick);
  }, [deadlineAt]);

  if (deadlineAt == null || deadlineAt <= 0) {
    return null;
  }

  const seconds = remainingOfferSeconds(deadlineAt, now);
  const progress = offerProgress(deadlineAt, windowMs, now);
  const urgent = seconds <= 5;

  return (
    <View
      style={[styles.wrap, compact && styles.wrapCompact, urgent && styles.wrapUrgent]}
      testID={testID}
      accessibilityLabel={`Offer expires in ${seconds} seconds`}>
      <View style={styles.radar}>
        <View style={[styles.radarRing, urgent && styles.radarRingUrgent]} />
        <View
          style={[
            styles.radarFill,
            urgent && styles.radarFillUrgent,
            { width: `${Math.round(progress * 100)}%` },
          ]}
        />
      </View>
      <Text style={[styles.seconds, compact && styles.secondsCompact, urgent && styles.secondsUrgent]}>
        {seconds}s
      </Text>
      {!compact ? <Text style={styles.caption}>Radar</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: space.xs,
    minWidth: 72,
    alignItems: 'flex-end',
  },
  wrapCompact: {
    minWidth: 56,
  },
  wrapUrgent: {
    opacity: 1,
  },
  radar: {
    width: '100%' as const,
    height: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.borderSubtle,
    overflow: 'hidden' as const,
    position: 'relative' as const,
  },
  radarRing: {
    ...StyleSheet.absoluteFill,
    borderRadius: radii.pill,
  },
  radarRingUrgent: {
    backgroundColor: 'rgba(196, 43, 54, 0.12)',
  },
  radarFill: {
    height: '100%',
    borderRadius: radii.pill,
    backgroundColor: colors.primary,
  },
  radarFillUrgent: {
    backgroundColor: colors.danger,
  },
  seconds: {
    fontFamily: fonts.extrabold,
    fontSize: 18,
    lineHeight: 22,
    color: colors.text,
    letterSpacing: -0.3,
  },
  secondsCompact: {
    fontSize: 15,
    lineHeight: 18,
  },
  secondsUrgent: {
    color: colors.danger,
  },
  caption: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
});
