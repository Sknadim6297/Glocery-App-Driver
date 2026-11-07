import { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radii, space, typeScale } from '@/constants/theme';

type WaitingForOrdersCardProps = {
  testID?: string;
};

/**
 * Checked-in empty-feed state — stay at store until a local demo assignment arrives.
 * Does not replace Running Orders; parents keep that section separate.
 */
export function WaitingForOrdersCard({
  testID = 'waiting-for-orders',
}: WaitingForOrdersCardProps) {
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
      <Animated.View style={[styles.mark, { opacity: pulse }]}>
        <ActivityIndicator color={colors.primaryInk} />
      </Animated.View>
      <Text style={styles.heading}>Waiting for Orders</Text>
      <Text style={styles.message}>
        Please stay at your assigned store. You will receive an order soon.
      </Text>
      <Text style={styles.status}>Waiting for new assignments...</Text>
      <Text style={styles.demoNote}>Local demo assignment — not a live admin dispatch.</Text>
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
  mark: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.softYellow,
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
  demoNote: {
    fontFamily: fonts.regular,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
