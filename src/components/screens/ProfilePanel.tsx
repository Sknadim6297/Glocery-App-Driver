import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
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
 * Driver profile — flat brand-yellow banner, monogram avatar, quiet menu rows.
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

  return (
    <View style={styles.root}>
      <View style={styles.heroWrap}>
        <View style={styles.banner}>
          <View style={styles.bannerMark}>
            <Text style={styles.bannerMarkText}>MB</Text>
          </View>
          <Text style={styles.bannerRole}>Delivery partner</Text>
        </View>

        <View style={styles.avatarRing}>
          <View style={styles.avatar}>
            <Text style={styles.avatarInitials}>{initials || 'RD'}</Text>
          </View>
        </View>
      </View>

      <View style={styles.identity}>
        <Text style={styles.name}>{name}</Text>
        <Text style={styles.email}>{email}</Text>
        {phone ? <Text style={styles.phone}>+91 {phone}</Text> : null}
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{joiningDays}</Text>
          <Text style={styles.statLabel}>Joining day</Text>
        </View>
        <View style={[styles.statCard, styles.statCardLead]}>
          <View style={styles.statAccent} />
          <Text style={[styles.statValue, styles.statValueLead]}>{totalOrders}</Text>
          <Text style={[styles.statLabel, styles.statLabelLead]}>Total orders</Text>
        </View>
      </View>

      <View style={styles.menu}>
        {MENU_ITEMS.map((item) => (
          <Pressable
            key={item.key}
            accessibilityRole="button"
            accessibilityLabel={item.label}
            onPress={item.key === 'logout' ? onLogout : undefined}
            style={({ pressed }) => [styles.menuRow, pressed && styles.menuRowPressed]}
            testID={`profile-menu-${item.key}`}>
            <View style={[styles.menuIcon, item.danger && styles.menuIconDanger]}>
              <MenuGlyph name={item.icon} danger={Boolean(item.danger)} />
            </View>
            <Text style={[styles.menuLabel, item.danger && styles.menuLabelDanger]}>{item.label}</Text>
            <Text style={[styles.chevron, item.danger && styles.chevronDanger]}>›</Text>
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
    gap: space.lg,
  },
  heroWrap: {
    marginBottom: space.xxl - 4,
  },
  banner: {
    height: 120,
    borderRadius: radii.lg,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  bannerMark: {
    width: 44,
    height: 44,
    borderRadius: radii.sm,
    backgroundColor: 'rgba(11, 18, 32, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.sm,
  },
  bannerMarkText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.ink,
  },
  bannerRole: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.primaryInk,
  },
  avatarRing: {
    position: 'absolute',
    alignSelf: 'center',
    bottom: -36,
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.card,
  },
  avatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontFamily: fonts.bold,
    fontSize: 26,
    lineHeight: 30,
    color: colors.brightYellow,
  },
  identity: {
    alignItems: 'center',
    gap: 2,
    marginTop: space.xs,
  },
  name: {
    fontFamily: fonts.bold,
    fontSize: 24,
    lineHeight: 30,
    color: colors.text,
  },
  email: {
    fontFamily: fonts.regular,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.textSecondary,
  },
  phone: {
    marginTop: 2,
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: space.sm,
  },
  statCard: {
    flex: 1,
    backgroundColor: colors.white,
    borderRadius: radii.md,
    paddingVertical: space.lg,
    paddingHorizontal: space.md,
    alignItems: 'flex-start',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  statCardLead: {
    flex: 1.25,
    borderColor: colors.border,
  },
  statAccent: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 3,
    backgroundColor: colors.primary,
  },
  statValue: {
    fontFamily: fonts.bold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.text,
  },
  statValueLead: {
    fontSize: 28,
    lineHeight: 34,
    color: colors.primaryInk,
    paddingLeft: space.sm,
  },
  statLabel: {
    marginTop: 2,
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  statLabelLead: {
    paddingLeft: space.sm,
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
    paddingVertical: space.md,
    paddingHorizontal: space.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  menuRowPressed: {
    opacity: 0.88,
  },
  menuIcon: {
    width: 44,
    height: 44,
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
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.text,
  },
  menuLabelDanger: {
    color: colors.danger,
  },
  chevron: {
    fontFamily: fonts.medium,
    fontSize: 26,
    lineHeight: 28,
    color: colors.textSecondary,
    marginTop: -2,
  },
  chevronDanger: {
    color: colors.danger,
  },
});
