import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { StyleSheet, Text, View } from 'react-native';

import {
  DEMO_LOGIN_HISTORY,
  DEMO_LOGIN_SUMMARY,
  type LoginHistoryEntry,
} from '@/constants/partnerGrowthDemo';
import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';

/** Device login activity — local review UI. */
export function LoginHistoryPanel({ currentPhone }: { currentPhone?: string }) {
  return (
    <View style={styles.root} testID="login-history-panel">
      <View style={styles.hero}>
        <View style={styles.heroTop}>
          <View style={styles.heroBadge}>
            <MaterialCommunityIcons name="shield-check-outline" size={16} color={colors.ink} />
          </View>
          <View style={styles.heroCopy}>
            <Text style={styles.eyebrow}>Account security</Text>
            <Text style={styles.title}>Login History</Text>
          </View>
        </View>
        <Text style={styles.subtitle}>
          Recent sign-ins for your partner account
          {currentPhone ? ` · +91 ${currentPhone}` : ''}.
        </Text>

        <View style={styles.metaChips}>
          <MetaChip label="Devices" value={`${DEMO_LOGIN_SUMMARY.devicesUsed}`} />
          <MetaChip label="Successful" value={`${DEMO_LOGIN_SUMMARY.successfulLogins}`} highlight />
          <MetaChip label="Last login" value={DEMO_LOGIN_SUMMARY.lastLoginLabel} compact />
        </View>
      </View>

      <Text style={styles.sectionTitle}>Recent activity</Text>

      <View style={styles.list}>
        {DEMO_LOGIN_HISTORY.map((entry, index) => (
          <LoginRow
            key={entry.id}
            entry={entry}
            showDivider={index < DEMO_LOGIN_HISTORY.length - 1}
          />
        ))}
      </View>

      <Text style={styles.footnote}>
        If you notice an unfamiliar successful login, change your OTP device access through store
        support. Failed attempts are shown for awareness only.
      </Text>
    </View>
  );
}

function MetaChip({
  label,
  value,
  highlight = false,
  compact = false,
}: {
  label: string;
  value: string;
  highlight?: boolean;
  compact?: boolean;
}) {
  return (
    <View style={[styles.metaChip, highlight && styles.metaChipHighlight]}>
      <Text
        style={[
          styles.metaChipValue,
          highlight && styles.metaChipValueHighlight,
          compact && styles.metaChipValueCompact,
        ]}
        numberOfLines={2}>
        {value}
      </Text>
      <Text style={styles.metaChipLabel}>{label}</Text>
    </View>
  );
}

function LoginRow({
  entry,
  showDivider,
}: {
  entry: LoginHistoryEntry;
  showDivider: boolean;
}) {
  const ok = entry.status === 'success';

  return (
    <View style={[styles.row, showDivider && styles.rowBorder]} testID={`login-row-${entry.id}`}>
      <View style={[styles.icon, ok ? styles.iconOk : styles.iconFail]}>
        <MaterialCommunityIcons
          name={ok ? 'cellphone-check' : 'cellphone-remove'}
          size={18}
          color={ok ? colors.onlineTitle : colors.danger}
        />
      </View>
      <View style={styles.copy}>
        <View style={styles.titleRow}>
          <Text style={styles.device} numberOfLines={1}>
            {entry.deviceLabel}
          </Text>
          {entry.current ? (
            <View style={styles.nowPill}>
              <Text style={styles.nowText}>Now</Text>
            </View>
          ) : null}
        </View>
        <Text style={styles.meta} numberOfLines={1}>
          {entry.locationLabel}
        </Text>
        <Text style={styles.time}>
          {entry.date} · {entry.time}
        </Text>
      </View>
      <Text style={[styles.status, ok ? styles.statusOk : styles.statusFail]}>
        {ok ? 'Success' : 'Failed'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space.md },
  hero: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    padding: space.lg,
    gap: space.sm,
    ...shadow.soft,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  heroBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  eyebrow: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
  },
  title: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.ink,
  },
  subtitle: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  metaChips: {
    flexDirection: 'row',
    gap: space.sm,
    marginTop: space.xs,
  },
  metaChip: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: space.sm,
    paddingHorizontal: space.xs,
    borderRadius: radii.xs,
    backgroundColor: colors.softBackground,
  },
  metaChipHighlight: {
    backgroundColor: colors.onlineWash,
  },
  metaChipValue: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.ink,
    textAlign: 'center',
  },
  metaChipValueHighlight: {
    color: colors.onlineTitle,
  },
  metaChipValueCompact: {
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
  },
  metaChipLabel: {
    fontFamily: fonts.medium,
    fontSize: 10,
    lineHeight: 12,
    color: colors.textSecondary,
  },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.ink,
  },
  list: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    overflow: 'hidden',
  },
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  rowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconOk: { backgroundColor: colors.onlineWash },
  iconFail: { backgroundColor: '#FDECEC' },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  device: {
    flex: 1,
    fontFamily: fonts.bold,
    fontSize: typeScale.caption.size,
    color: colors.ink,
  },
  nowPill: {
    backgroundColor: colors.softYellow,
    borderRadius: radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  nowText: {
    fontFamily: fonts.bold,
    fontSize: 10,
    color: colors.primaryInk,
  },
  meta: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
  },
  time: {
    fontFamily: fonts.regular,
    fontSize: 10,
    color: colors.textSecondary,
  },
  status: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.micro.size,
  },
  statusOk: { color: colors.onlineTitle },
  statusFail: { color: colors.danger },
  footnote: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
});
