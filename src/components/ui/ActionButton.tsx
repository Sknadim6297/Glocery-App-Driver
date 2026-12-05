import { ActivityIndicator, Pressable, StyleSheet, Text, type ViewStyle } from 'react-native';

import { colors, fonts, radii, space, typeScale } from '@/constants/theme';

type ActionButtonVariant = 'primary' | 'secondary' | 'ghost';

type ActionButtonProps = {
  label: string;
  onPress: () => void;
  variant?: ActionButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  /** Stretch equally in a horizontal action row. */
  flex?: boolean;
  accessibilityLabel?: string;
  testID?: string;
  style?: ViewStyle;
};

/**
 * Shared operational CTA — primary yellow, secondary outline, ghost surface.
 * Prefer this over one-off Accept/Decline Pressables in order flows.
 */
export function ActionButton({
  label,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  flex = false,
  accessibilityLabel,
  testID,
  style,
}: ActionButtonProps) {
  const inactive = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      disabled={inactive}
      testID={testID}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        variant === 'primary' && styles.primary,
        variant === 'secondary' && styles.secondary,
        variant === 'ghost' && styles.ghost,
        flex && styles.flex,
        inactive && styles.inactive,
        pressed && !inactive && styles.pressed,
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={variant === 'primary' ? colors.ink : colors.primaryInk} />
      ) : (
        <Text
          style={[
            styles.label,
            variant === 'primary' && styles.labelPrimary,
            variant === 'secondary' && styles.labelSecondary,
            variant === 'ghost' && styles.labelGhost,
            inactive && variant === 'primary' && styles.labelPrimaryDisabled,
          ]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.lg,
  },
  flex: {
    flex: 1,
  },
  primary: {
    backgroundColor: colors.primary,
  },
  secondary: {
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  ghost: {
    backgroundColor: colors.softBackground,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  label: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
  },
  labelPrimary: {
    color: colors.text,
  },
  labelPrimaryDisabled: {
    color: colors.textSecondary,
  },
  labelSecondary: {
    color: colors.text,
    fontFamily: fonts.semibold,
  },
  labelGhost: {
    color: colors.text,
    fontFamily: fonts.semibold,
  },
  pressed: {
    opacity: 0.88,
  },
  inactive: {
    opacity: 0.55,
  },
});
