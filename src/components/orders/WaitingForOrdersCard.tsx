import { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, StyleSheet, Text, View } from 'react-native';

import { isLiveDriverAuthEnabled } from '@/api/mode';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';

type WaitingForOrdersCardProps = {
  testID?: string;
  /** Optional live poll note from assignments API. */
  liveNote?: string | null;
};

/**
 * Checked-in empty-feed state — stay Online until admin assigns an order.
 */
export function WaitingForOrdersCard({
  testID = 'waiting-for-orders',
  liveNote = null,
}: WaitingForOrdersCardProps) {
  const liveAuth = isLiveDriverAuthEnabled();
  const [pulse] = useState(() => new Animated.Value(0.55));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 900,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0.55,
          duration: 900,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <View style={styles.card} testID={testID}>
      <View style={styles.onlineRow} testID={`${testID}-online`}>
        <View style={styles.onlineDot} />
        <Text style={styles.onlineLabel}>Online</Text>
      </View>
      <Animated.View style={[styles.mark, { opacity: pulse }]}>
        <ActivityIndicator color={colors.primaryInk} />
      </Animated.View>
      <Text style={styles.heading}>Waiting for Orders</Text>
      <Text style={styles.message}>
        Stay at your assigned store. New assignments appear here as soon as admin assigns you.
      </Text>
      <Text style={styles.status}>Listening for new assignments…</Text>
      {liveAuth ? (
        <Text style={styles.liveNote} testID={`${testID}-live-note`}>
          {liveNote?.trim() || 'Live assignments refresh every 20 seconds.'}
        </Text>
      ) : (
        <Text style={styles.demoNote}>Local demo assignment — not a live admin dispatch.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    padding: space.xl,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'center',
    gap: space.sm,
  },
  onlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    alignSelf: 'center',
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radii.pill,
    backgroundColor: colors.onlineWash,
  },
  onlineDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.success,
  },
  onlineLabel: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.onlineTitle,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  mark: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.softBackground,
    marginBottom: space.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: {
    fontFamily: fonts.bold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.text,
    textAlign: 'center',
  },
  message: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  status: {
    fontFamily: fonts.medium,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.onlineTitle,
    textAlign: 'center',
    marginTop: space.xs,
  },
  liveNote: {
    fontFamily: fonts.regular,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  demoNote: {
    fontFamily: fonts.regular,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
