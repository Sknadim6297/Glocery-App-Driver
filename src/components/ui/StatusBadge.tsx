import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radii, space, typeScale } from '@/constants/theme';

type StatusBadgeTone = 'pending' | 'success' | 'danger' | 'neutral';

type StatusBadgeProps = {
  label: string;
  tone?: StatusBadgeTone;
  testID?: string;
};

export function StatusBadge({ label, tone = 'neutral', testID }: StatusBadgeProps) {
  return (
    <View
      style={[
        styles.badge,
        tone === 'pending' && styles.pending,
        tone === 'success' && styles.success,
        tone === 'danger' && styles.danger,
        tone === 'neutral' && styles.neutral,
      ]}
      testID={testID}
      accessibilityRole="text">
      <View
        style={[
          styles.dot,
          tone === 'pending' && { backgroundColor: colors.pending },
          tone === 'success' && { backgroundColor: colors.success },
          tone === 'danger' && { backgroundColor: colors.danger },
          tone === 'neutral' && { backgroundColor: colors.textSecondary },
        ]}
      />
      <Text
        style={[
          styles.label,
          tone === 'pending' && { color: colors.pending },
          tone === 'success' && { color: colors.success },
          tone === 'danger' && { color: colors.danger },
          tone === 'neutral' && { color: colors.textSecondary },
        ]}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radii.xs,
    borderWidth: 1,
  },
  pending: {
    backgroundColor: colors.softYellow,
    borderColor: '#F0E0A8',
  },
  success: {
    backgroundColor: colors.onlineWash,
    borderColor: '#C8E8DA',
  },
  danger: {
    backgroundColor: '#FCECEC',
    borderColor: '#F0C8C8',
  },
  neutral: {
    backgroundColor: colors.softBackground,
    borderColor: colors.border,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  label: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
  },
});
