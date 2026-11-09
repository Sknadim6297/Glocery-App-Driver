import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';

const MENU_ITEMS: {
  key: string;
  label: string;
  icon: 'user' | 'gift' | 'bell' | 'logout';
  danger?: boolean;
}[] = [
  { key: 'settings', label: 'Profile settings', icon: 'user' },
  { key: 'share', label: 'Share & earn', icon: 'gift' },
  { key: 'notifications', label: 'Notification settings', icon: 'bell' },
  { key: 'logout', label: 'Log out', icon: 'logout', danger: true },
];

type ProfilePanelProps = {
  name?: string;
  email?: string;
  phone?: string;
  joiningDays?: string;
  totalOrders?: string;
  onLogout: () => void;
};

/**
 * Driver profile — compact white card layout with monogram and menu rows.
 * UI preview only.
 */
export function ProfilePanel({
  name = 'Ravi Das',
  email = 'ravi.driver@mayapur.in',
  phone,
  joiningDays = '15',
  totalOrders = '128',
  onLogout,
}: ProfilePanelProps) {
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  function onMenuPress(key: string) {
    if (key === 'logout') {
      onLogout();
      return;
    }
    if (key === 'settings') {
      router.push('/settings');
      return;
    }
    if (key === 'share') {
      router.push('/partner/referral');
      return;
    }
    if (key === 'notifications') {
      router.push('/settings/notifications');
    }
  }

  return (
    <View style={styles.root}>
      <View style={styles.profileCard}>
        <View style={styles.profileTop}>
          <View style={styles.avatar}>
            <Text style={styles.avatarInitials}>{initials || 'RD'}</Text>
          </View>
          <View style={styles.identity}>
            <Text style={styles.name}>{name}</Text>
            <Text style={styles.email}>{email}</Text>
            {phone ? <Text style={styles.phone}>+91 {phone}</Text> : null}
          </View>
          <View style={styles.rolePill}>
            <Text style={styles.rolePillText}>Partner</Text>
          </View>
        </View>

        <View style={styles.metaChips}>
          <View style={styles.metaChip}>
            <Text style={styles.metaChipValue}>{joiningDays}</Text>
            <Text style={styles.metaChipLabel}>joining days</Text>
          </View>
          <View style={[styles.metaChip, styles.metaChipLead]}>
            <Text style={[styles.metaChipValue, styles.metaChipValueLead]}>{totalOrders}</Text>
            <Text style={styles.metaChipLabel}>total orders</Text>
          </View>
        </View>
      </View>

      <View style={styles.menu}>
        {MENU_ITEMS.map((item) => (
          <Pressable
            key={item.key}
            accessibilityRole="button"
            accessibilityLabel={item.label}
            onPress={() => onMenuPress(item.key)}
            style={({ pressed }) => [styles.menuRow, pressed && styles.menuRowPressed]}
            testID={`profile-menu-${item.key}`}>
            <View style={[styles.menuIcon, item.danger && styles.menuIconDanger]}>
              <MenuGlyph name={item.icon} danger={Boolean(item.danger)} />
            </View>
            <Text style={[styles.menuLabel, item.danger && styles.menuLabelDanger]}>{item.label}</Text>
            <MaterialCommunityIcons
              name="chevron-right"
              size={22}
              color={item.danger ? colors.danger : colors.textSecondary}
            />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function MenuGlyph({
  name,
  danger,
}: {
  name: 'user' | 'gift' | 'bell' | 'logout';
  danger: boolean;
}) {
  const tone = danger ? colors.danger : colors.textSecondary;
  const glyph =
    name === 'user'
      ? 'account-outline'
      : name === 'gift'
        ? 'gift-outline'
        : name === 'bell'
          ? 'bell-outline'
          : 'logout';

  return (
    <MaterialCommunityIcons name={glyph} size={18} color={tone} accessibilityElementsHidden />
  );
}

const styles = StyleSheet.create({
  root: {
    gap: space.md,
  },
  profileCard: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    padding: space.lg,
    gap: space.md,
    ...shadow.soft,
  },
  profileTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontFamily: fonts.bold,
    fontSize: 18,
    lineHeight: 22,
    color: colors.brightYellow,
  },
  identity: {
    flex: 1,
    minWidth: 0,
    gap: 2,
    paddingTop: 2,
  },
  name: {
    fontFamily: fonts.bold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.text,
  },
  email: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  phone: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
  },
  rolePill: {
    backgroundColor: colors.softYellow,
    borderRadius: radii.pill,
    paddingHorizontal: space.sm,
    paddingVertical: 4,
  },
  rolePillText: {
    fontFamily: fonts.bold,
    fontSize: 10,
    color: colors.primaryInk,
  },
  metaChips: {
    flexDirection: 'row',
    gap: space.sm,
  },
  metaChip: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: space.sm,
    paddingHorizontal: space.xs,
    borderRadius: radii.xs,
    backgroundColor: colors.softBackground,
  },
  metaChipLead: {
    backgroundColor: colors.softYellow,
  },
  metaChipValue: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.ink,
  },
  metaChipValueLead: {
    color: colors.primaryInk,
  },
  metaChipLabel: {
    fontFamily: fonts.medium,
    fontSize: 10,
    lineHeight: 12,
    color: colors.textSecondary,
  },
  menu: {
    gap: space.sm,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.white,
    borderRadius: radii.md,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    minHeight: 52,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
  },
  menuRowPressed: {
    opacity: 0.88,
  },
  menuIcon: {
    width: 40,
    height: 40,
    borderRadius: radii.sm,
    backgroundColor: colors.softBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuIconDanger: {
    backgroundColor: '#FCECEE',
  },
  menuLabel: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
  },
  menuLabelDanger: {
    color: colors.danger,
  },
});
