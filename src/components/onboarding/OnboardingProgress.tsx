import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, layout, space, typeScale } from '@/constants/theme';

const TOTAL_STEPS = 4;

type OnboardingProgressProps = {
  step: number;
  label?: string;
};

/** Compact 4-step progress for driver signup. */
export function OnboardingProgress({ step, label }: OnboardingProgressProps) {
  const safeStep = Math.min(Math.max(step, 1), TOTAL_STEPS);
  const title = label ?? `Step ${safeStep} of ${TOTAL_STEPS}`;

  return (
    <View
      style={styles.wrap}
      accessibilityRole="progressbar"
      accessibilityValue={{ now: safeStep, min: 1, max: TOTAL_STEPS }}>
      <Text style={styles.label}>{title}</Text>
      <View style={styles.track}>
        {Array.from({ length: TOTAL_STEPS }, (_, index) => {
          const active = index + 1 <= safeStep;
          return (
            <View
              key={`step-${index + 1}`}
              style={[styles.segment, active && styles.segmentActive]}
            />
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: space.sm,
    paddingHorizontal: layout.pagePadding,
    paddingTop: space.md,
    paddingBottom: space.xs,
    maxWidth: layout.maxContentWidth,
    width: '100%',
    alignSelf: 'center',
  },
  label: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  track: {
    flexDirection: 'row',
    gap: space.sm,
  },
  segment: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
  },
  segmentActive: {
    backgroundColor: colors.primary,
  },
});
