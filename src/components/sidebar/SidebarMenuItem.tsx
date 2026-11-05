import { Pressable, StyleSheet, Text, View } from 'react-native';

import { SidebarIcon } from '@/components/sidebar/SidebarIcons';
import { colors, fonts, space } from '@/constants/theme';
import type { DriverMenuIcon } from '@/navigation/driverMenu';

type SidebarMenuItemProps = {
  label: string;
  icon: DriverMenuIcon;
  active?: boolean;
  danger?: boolean;
  showDivider?: boolean;
  onPress: () => void;
  testID?: string;
};

const CHARCOAL = '#1C1C1C';

export function SidebarMenuItem({
  label,
  icon,
  active = false,
  danger = false,
  showDivider = true,
  onPress,
  testID,
}: SidebarMenuItemProps) {
  const tone = danger ? colors.danger : CHARCOAL;

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        accessibilityLabel={label}
        onPress={onPress}
        style={({ pressed }) => [
          styles.row,
          active && styles.rowActive,
          pressed && styles.pressed,
        ]}
        testID={testID}>
        <View style={styles.iconWrap}>
          <SidebarIcon name={icon} color={tone} size={22} />
        </View>
        <Text
          style={[styles.label, danger && styles.labelDanger, active && styles.labelActive]}
          numberOfLines={1}>
          {label}
        </Text>
      </Pressable>
      {showDivider ? <View style={styles.divider} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: 14,
    paddingHorizontal: space.lg,
    backgroundColor: colors.white,
  },
  rowActive: {
    backgroundColor: '#FFF8D6',
  },
  pressed: {
    opacity: 0.86,
  },
  iconWrap: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: 15,
    lineHeight: 20,
    color: CHARCOAL,
  },
  labelActive: {
    fontFamily: fonts.semibold,
  },
  labelDanger: {
    color: colors.danger,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E6E6E6',
    marginLeft: space.lg + 28 + space.md,
  },
});
