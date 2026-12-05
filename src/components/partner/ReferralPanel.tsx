import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useState } from 'react';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';

import {
  DEMO_REFERRAL_INVITES,
  DEMO_REFERRAL_SUMMARY,
  REFERRAL_STATUS_LABELS,
  type ReferralInvite,
  type ReferralStatus,
} from '@/constants/partnerGrowthDemo';
import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';

/** Partner referral desk — share code + invite status. */
export function ReferralPanel() {
  const [shareHint, setShareHint] = useState<string | null>(null);

  async function onShareCode() {
    setShareHint(null);
    try {
      const result = await Share.share({
        message: `Join MayapurBazaar Driver with my referral code ${DEMO_REFERRAL_SUMMARY.code}. Complete onboarding to unlock partner rewards.`,
      });
      if (result.action === Share.sharedAction) {
        setShareHint('Referral message opened in your share sheet.');
      }
    } catch {
      setShareHint('Could not open the share sheet on this device.');
    }
  }

  return (
    <View style={styles.root} testID="referral-panel">
      <View style={styles.hero}>
        <View style={styles.heroTop}>
          <View style={styles.heroBadge}>
            <MaterialCommunityIcons name="account-multiple-plus-outline" size={16} color={colors.ink} />
          </View>
          <View style={styles.heroCopy}>
            <Text style={styles.eyebrow}>Invite & earn</Text>
            <Text style={styles.title}>Refer a partner</Text>
          </View>
        </View>
        <Text style={styles.subtitle}>
          Share your code. Earn {DEMO_REFERRAL_SUMMARY.rewardPerJoin} when an invited partner joins
          and completes onboarding.
        </Text>

        <View style={styles.codeCard}>
          <Text style={styles.codeLabel}>Your referral code</Text>
          <Text style={styles.codeValue} selectable>
            {DEMO_REFERRAL_SUMMARY.code}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Share referral code"
          onPress={() => void onShareCode()}
          style={({ pressed }) => [styles.sharePill, pressed && styles.pressed]}
          testID="referral-share">
          <MaterialCommunityIcons name="share-variant-outline" size={16} color={colors.ink} />
          <Text style={styles.sharePillText}>Share invite</Text>
        </Pressable>
        {shareHint ? (
          <Text style={styles.shareHint} testID="referral-share-hint">
            {shareHint}
          </Text>
        ) : null}
      </View>

      <View style={styles.metaChips}>
        <MetaChip label="Invited" value={`${DEMO_REFERRAL_SUMMARY.invited}`} />
        <MetaChip label="Joined" value={`${DEMO_REFERRAL_SUMMARY.joined}`} />
        <MetaChip label="Earned" value={DEMO_REFERRAL_SUMMARY.earned} highlight />
      </View>

      <View style={styles.pendingCard}>
        <Text style={styles.pendingLabel}>Pending reward</Text>
        <Text style={styles.pendingValue}>{DEMO_REFERRAL_SUMMARY.pendingReward}</Text>
        <Text style={styles.pendingHint}>Released after invitees finish onboarding checks.</Text>
      </View>

      <Text style={styles.sectionTitle}>Your invites</Text>
      <View style={styles.list}>
        {DEMO_REFERRAL_INVITES.map((invite, index) => (
          <InviteRow
            key={invite.id}
            invite={invite}
            showDivider={index < DEMO_REFERRAL_INVITES.length - 1}
          />
        ))}
      </View>

      <Text style={styles.footnote}>
        Referral rewards are confirmed by store operations. Do not share private customer numbers —
        only your partner invite code.
      </Text>
    </View>
  );
}

function MetaChip({
  label,
  value,
  highlight = false,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <View style={[styles.metaChip, highlight && styles.metaChipHighlight]}>
      <Text style={[styles.metaChipValue, highlight && styles.metaChipValueHighlight]}>{value}</Text>
      <Text style={styles.metaChipLabel}>{label}</Text>
    </View>
  );
}

function InviteRow({
  invite,
  showDivider,
}: {
  invite: ReferralInvite;
  showDivider: boolean;
}) {
  return (
    <View
      style={[styles.inviteRow, showDivider && styles.rowBorder]}
      testID={`referral-row-${invite.id}`}>
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{invite.name.slice(0, 1)}</Text>
      </View>
      <View style={styles.inviteCopy}>
        <Text style={styles.inviteName}>{invite.name}</Text>
        <Text style={styles.invitePhone}>{invite.phoneMasked}</Text>
        <Text style={styles.inviteDate}>Updated {invite.updatedOn}</Text>
      </View>
      <View style={styles.inviteRight}>
        <StatusChip status={invite.status} />
        <Text style={styles.inviteReward}>{invite.reward}</Text>
      </View>
    </View>
  );
}

function StatusChip({ status }: { status: ReferralStatus }) {
  return (
    <View
      style={[
        styles.chip,
        status === 'joined' && styles.chipJoined,
        status === 'pending' && styles.chipPending,
        status === 'expired' && styles.chipExpired,
      ]}>
      <Text
        style={[
          styles.chipText,
          status === 'joined' && styles.chipTextJoined,
          status === 'pending' && styles.chipTextPending,
          status === 'expired' && styles.chipTextExpired,
        ]}>
        {REFERRAL_STATUS_LABELS[status]}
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
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.ink,
  },
  subtitle: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  codeCard: {
    backgroundColor: colors.softBackground,
    borderRadius: radii.xs,
    padding: space.md,
    gap: 4,
  },
  codeLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
  },
  codeValue: {
    fontFamily: fonts.bold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.ink,
    letterSpacing: 1,
  },
  sharePill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: space.md,
    borderRadius: radii.pill,
    backgroundColor: colors.primary,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.primaryDark,
    alignSelf: 'flex-start',
  },
  sharePillText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.caption.size,
    color: colors.ink,
  },
  shareHint: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.primaryInk,
  },
  metaChips: {
    flexDirection: 'row',
    gap: space.sm,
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
    fontFamily: fonts.bold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.ink,
  },
  metaChipValueHighlight: {
    color: colors.onlineTitle,
  },
  metaChipLabel: {
    fontFamily: fonts.medium,
    fontSize: 10,
    lineHeight: 12,
    color: colors.textSecondary,
  },
  pendingCard: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    padding: space.md,
    gap: 4,
  },
  pendingLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  pendingValue: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.ink,
  },
  pendingHint: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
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
  inviteRow: {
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
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.softYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: fonts.bold,
    fontSize: 14,
    color: colors.primaryInk,
  },
  inviteCopy: { flex: 1, minWidth: 0, gap: 2 },
  inviteName: {
    fontFamily: fonts.bold,
    fontSize: typeScale.caption.size,
    color: colors.ink,
  },
  invitePhone: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
  },
  inviteDate: {
    fontFamily: fonts.regular,
    fontSize: 10,
    color: colors.textSecondary,
  },
  inviteRight: { alignItems: 'flex-end', gap: 4 },
  inviteReward: {
    fontFamily: fonts.bold,
    fontSize: typeScale.caption.size,
    color: colors.ink,
  },
  chip: {
    borderRadius: radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  chipJoined: { backgroundColor: colors.onlineWash },
  chipPending: { backgroundColor: colors.softYellow },
  chipExpired: { backgroundColor: colors.softBackground },
  chipText: { fontFamily: fonts.semibold, fontSize: 10 },
  chipTextJoined: { color: colors.onlineTitle },
  chipTextPending: { color: colors.primaryInk },
  chipTextExpired: { color: colors.textSecondary },
  footnote: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  pressed: {
    opacity: 0.88,
  },
});
