import { useState } from 'react';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';

import {
  DEMO_REFERRAL_INVITES,
  DEMO_REFERRAL_SUMMARY,
  REFERRAL_STATUS_LABELS,
  type ReferralInvite,
  type ReferralStatus,
} from '@/constants/partnerGrowthDemo';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';

const CHARCOAL = '#1C1C1C';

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
        <Text style={styles.eyebrow}>Invite & earn</Text>
        <Text style={styles.title}>Refer a partner</Text>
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
          onPress={onShareCode}
          style={({ pressed }) => [styles.shareBtn, pressed && styles.pressed]}
          testID="referral-share">
          <Text style={styles.shareBtnText}>Share invite</Text>
        </Pressable>
        {shareHint ? (
          <Text style={styles.shareHint} testID="referral-share-hint">
            {shareHint}
          </Text>
        ) : null}
      </View>

      <View style={styles.summaryRow}>
        <SummaryTile label="Invited" value={`${DEMO_REFERRAL_SUMMARY.invited}`} />
        <SummaryTile label="Joined" value={`${DEMO_REFERRAL_SUMMARY.joined}`} />
        <SummaryTile label="Earned" value={DEMO_REFERRAL_SUMMARY.earned} />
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

function SummaryTile({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.summaryTile}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text style={styles.summaryValue}>{value}</Text>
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
    backgroundColor: colors.primary,
    borderRadius: radii.md,
    padding: space.lg,
    gap: space.sm,
  },
  eyebrow: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.primaryInk,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  title: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.title.size,
    lineHeight: typeScale.title.line,
    color: CHARCOAL,
  },
  subtitle: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.primaryInk,
  },
  codeCard: {
    marginTop: space.xs,
    backgroundColor: colors.white,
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
    fontFamily: fonts.extrabold,
    fontSize: 22,
    lineHeight: 28,
    color: CHARCOAL,
    letterSpacing: 1,
  },
  shareBtn: {
    minHeight: 48,
    borderRadius: radii.xs,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareBtnText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.white,
  },
  shareHint: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.primaryInk,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: space.sm,
  },
  summaryTile: {
    flex: 1,
    backgroundColor: colors.white,
    borderRadius: radii.xs,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: space.md,
    gap: 4,
  },
  summaryLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
  },
  summaryValue: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.heading.size,
    color: CHARCOAL,
  },
  pendingCard: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: space.lg,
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
    fontFamily: fonts.extrabold,
    fontSize: typeScale.title.size,
    color: CHARCOAL,
  },
  pendingHint: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  sectionTitle: {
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
  inviteRow: {
    minHeight: 84,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  rowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E6E6E6',
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.softYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: fonts.extrabold,
    fontSize: 16,
    color: colors.primaryInk,
  },
  inviteCopy: { flex: 1, minWidth: 0, gap: 2 },
  inviteName: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: CHARCOAL,
  },
  invitePhone: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  inviteDate: {
    fontFamily: fonts.regular,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
  },
  inviteRight: { alignItems: 'flex-end', gap: 6 },
  inviteReward: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.label.size,
    color: CHARCOAL,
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
  pressed: { opacity: 0.88 },
});
