import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { colors, fonts, space, typeScale } from '@/constants/theme';

type SettingsToggleRowProps = {
  label: string;
  hint: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
  testID?: string;
  showDivider?: boolean;
};

/** Preference row with native switch — used by Notifications settings. */
export function SettingsToggleRow({
  label,
  hint,
  value,
  onValueChange,
  testID,
  showDivider = true,
}: SettingsToggleRowProps) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={label}
      onPress={() => onValueChange(!value)}
      style={[styles.row, showDivider && styles.border]}
      testID={testID}>
      <View style={styles.copy}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.hint}>{hint}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: colors.border, true: colors.primary }}
        thumbColor={colors.white}
        ios_backgroundColor={colors.border}
        testID={testID ? `${testID}-switch` : undefined}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
    minHeight: 68,
  },
  border: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
  },
  copy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  label: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.text,
  },
  hint: {
    fontFamily: fonts.regular,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
  },
});
