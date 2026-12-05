import { Feather } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, space, typeScale } from '@/constants/theme';

export type ProgressTimelineStep = {
  key: string;
  label: string;
  /** completed | active (in progress) | upcoming */
  state: 'done' | 'active' | 'upcoming';
  icon: keyof typeof Feather.glyphMap;
};

type ProgressTimelineProps = {
  steps: ProgressTimelineStep[];
  testID?: string;
};

/**
 * Quiet vertical progress for registration / approval journeys.
 */
export function ProgressTimeline({ steps, testID }: ProgressTimelineProps) {
  return (
    <View style={styles.list} testID={testID} accessibilityRole="summary">
      {steps.map((step, index) => {
        const isLast = index === steps.length - 1;
        const tone =
          step.state === 'done' ? 'done' : step.state === 'active' ? 'active' : 'upcoming';
        return (
          <View key={step.key} style={styles.row}>
            <View style={styles.rail}>
              <View
                style={[
                  styles.iconWrap,
                  tone === 'done' && styles.iconWrapDone,
                  tone === 'active' && styles.iconWrapActive,
                  tone === 'upcoming' && styles.iconWrapUpcoming,
                ]}>
                <Feather
                  name={step.icon}
                  size={16}
                  color={
                    tone === 'done'
                      ? colors.success
                      : tone === 'active'
                        ? colors.pending
                        : colors.textSecondary
                  }
                />
              </View>
              {!isLast ? (
                <View
                  style={[
                    styles.connector,
                    step.state === 'done' ? styles.connectorDone : styles.connectorMuted,
                  ]}
                />
              ) : null}
            </View>
            <Text
              style={[
                styles.label,
                tone === 'done' && styles.labelDone,
                tone === 'active' && styles.labelActive,
                tone === 'upcoming' && styles.labelUpcoming,
              ]}
              numberOfLines={2}>
              {step.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 0,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
    minHeight: 48,
  },
  rail: {
    width: 32,
    alignItems: 'center',
  },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  iconWrapDone: {
    backgroundColor: colors.onlineWash,
    borderColor: colors.onlineWash,
  },
  iconWrapActive: {
    backgroundColor: colors.softYellow,
    borderColor: '#F0E0A8',
  },
  iconWrapUpcoming: {
    backgroundColor: colors.softBackground,
    borderColor: colors.border,
  },
  connector: {
    width: 2,
    flex: 1,
    minHeight: 16,
    marginVertical: space.xs,
    borderRadius: 1,
  },
  connectorDone: {
    backgroundColor: colors.success,
    opacity: 0.35,
  },
  connectorMuted: {
    backgroundColor: colors.border,
  },
  label: {
    flex: 1,
    paddingTop: 6,
    paddingBottom: space.md,
    fontFamily: fonts.medium,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
  },
  labelDone: {
    color: colors.success,
  },
  labelActive: {
    color: colors.text,
    fontFamily: fonts.semibold,
  },
  labelUpcoming: {
    color: colors.textSecondary,
  },
});
