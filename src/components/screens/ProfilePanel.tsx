import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, headerGradient, radii, shadow, space, typeScale } from '@/constants/theme';

const MENU_ITEMS: {
  key: string;
  label: string;
  icon: 'user' | 'gift' | 'bell' | 'logout';
  danger?: boolean;
}[] = [
  { key: 'settings', label: 'Profile Setting', icon: 'user' },
  { key: 'share', label: 'Share & Earn', icon: 'gift' },
  { key: 'notifications', label: 'Notification Setting', icon: 'bell' },
  { key: 'logout', label: 'Log Out', icon: 'logout', danger: true },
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
 * Premium driver profile — Slate Dispatch.
 * Brass hero banner, monogram avatar, clean menu rows. UI preview only.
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
        <LinearGradient colors={[...headerGradient]} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={styles.banner}>
          <View style={styles.bannerGlow} />
          <View style={styles.bannerMark}>
            <Text style={styles.bannerMarkText}>MB</Text>
          </View>
          <Text style={styles.bannerRole}>Delivery partner</Text>
        </LinearGradient>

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
          <View style={styles.statAccent} />
          <Text style={styles.statValue}>{joiningDays}</Text>
          <Text style={styles.statLabel}>Joining Day</Text>
        </View>
        <View style={styles.statCard}>
          <View style={styles.statAccent} />
          <Text style={styles.statValue}>{totalOrders}</Text>
          <Text style={styles.statLabel}>Total Orders</Text>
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
  const tone = danger ? colors.danger : colors.primaryInk;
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
    marginBottom: 28,
  },
  banner: {
    height: 128,
    borderRadius: radii.lg,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.fab,
  },
  bannerGlow: {
    position: 'absolute',
    top: -30,
    right: -20,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  bannerMark: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(11, 18, 32, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.sm,
  },
  bannerMarkText: {
    fontFamily: fonts.extrabold,
    fontSize: 14,
    color: colors.ink,
    letterSpacing: 0.5,
  },
  bannerRole: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.primaryInk,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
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
    fontFamily: fonts.extrabold,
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
    fontFamily: fonts.extrabold,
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
    gap: space.sm,
  },
  statCard: {
    flex: 1,
    backgroundColor: colors.white,
    borderRadius: radii.md,
    paddingVertical: space.lg,
    paddingHorizontal: space.md,
    alignItems: 'center',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    ...shadow.soft,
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
    fontFamily: fonts.extrabold,
    fontSize: 28,
    lineHeight: 34,
    color: colors.primaryInk,
  },
  statLabel: {
    marginTop: 2,
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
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
    paddingVertical: space.md,
    paddingHorizontal: space.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    ...shadow.soft,
  },
  menuRowPressed: {
    opacity: 0.88,
  },
  menuIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.softYellow,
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
