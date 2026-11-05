import { StyleSheet, Text, View } from 'react-native';

import {
  DEMO_LOGIN_HISTORY,
  DEMO_LOGIN_SUMMARY,
  type LoginHistoryEntry,
} from '@/constants/partnerGrowthDemo';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';

const CHARCOAL = '#1C1C1C';

/** Device login activity — local review UI. */
export function LoginHistoryPanel({ currentPhone }: { currentPhone?: string }) {
  return (
    <View style={styles.root} testID="login-history-panel">
      <View style={styles.hero}>
        <Text style={styles.eyebrow}>Account security</Text>
        <Text style={styles.title}>Login History</Text>
        <Text style={styles.subtitle}>
          Recent sign-ins for your partner account
          {currentPhone ? ` · +91 ${currentPhone}` : ''}.
        </Text>

        <View style={styles.stats}>
          <Stat label="Devices" value={`${DEMO_LOGIN_SUMMARY.devicesUsed}`} />
          <View style={styles.statRule} />
          <Stat label="Successful" value={`${DEMO_LOGIN_SUMMARY.successfulLogins}`} />
          <View style={styles.statRule} />
          <Stat label="Last login" value={DEMO_LOGIN_SUMMARY.lastLoginLabel} compact />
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

function Stat({
  label,
  value,
  compact = false,
}: {
  label: string;
  value: string;
  compact?: boolean;
}) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, compact && styles.statValueCompact]} numberOfLines={2}>
        {value}
      </Text>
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
        <View style={[styles.iconDot, ok ? styles.dotOk : styles.dotFail]} />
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
    backgroundColor: colors.ink,
    borderRadius: radii.md,
    padding: space.lg,
    gap: space.sm,
  },
  eyebrow: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: 'rgba(255,255,255,0.55)',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  title: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.title.size,
    lineHeight: typeScale.title.line,
    color: colors.white,
  },
  subtitle: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: 'rgba(255,255,255,0.7)',
  },
  stats: {
    marginTop: space.sm,
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: radii.xs,
    paddingVertical: space.md,
  },
  stat: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
  },
  statRule: {
    width: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  statLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: 'rgba(255,255,255,0.5)',
  },
  statValue: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.white,
    textAlign: 'center',
  },
  statValueCompact: {
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
  },
  sectionTitle: {
    marginTop: space.xs,
    fontFamily: fonts.extrabold,
    fontSize: typeScale.heading.size,
    color: CHARCOAL,
  },
  list: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  row: {
    minHeight: 84,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  rowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E6E6E6',
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  iconOk: { backgroundColor: colors.onlineWash },
  iconFail: { backgroundColor: '#FDECEC' },
  iconDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  dotOk: { backgroundColor: colors.onlineTitle },
  dotFail: { backgroundColor: colors.danger },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  device: {
    flex: 1,
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: CHARCOAL,
  },
  nowPill: {
    backgroundColor: colors.primary,
    borderRadius: radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  nowText: {
    fontFamily: fonts.bold,
    fontSize: 10,
    color: colors.ink,
  },
  meta: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  time: {
    fontFamily: fonts.regular,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
    marginTop: 2,
  },
  status: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    marginTop: 4,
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
