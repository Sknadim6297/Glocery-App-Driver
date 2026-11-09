import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { StyleSheet, Text, View } from 'react-native';

import {
  DEMO_BONUS_MILESTONES,
  DEMO_JOINING_BONUS,
  type BonusMilestone,
} from '@/constants/partnerGrowthDemo';
import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';

/** Joining bonus progress — local offer review UI. */
export function JoiningBonusPanel() {
  const progress = Math.min(
    1,
    DEMO_JOINING_BONUS.tripsCompleted / DEMO_JOINING_BONUS.tripsTarget,
  );
  const remaining = Math.max(
    0,
    DEMO_JOINING_BONUS.tripsTarget - DEMO_JOINING_BONUS.tripsCompleted,
  );

  return (
    <View style={styles.root} testID="joining-bonus-panel">
      <View style={styles.hero}>
        <View style={styles.heroTop}>
          <View style={styles.heroBadge}>
            <MaterialCommunityIcons name="gift-outline" size={16} color={colors.ink} />
          </View>
          <View style={styles.heroCopy}>
            <Text style={styles.eyebrow}>Offer</Text>
            <Text style={styles.title}>{DEMO_JOINING_BONUS.offerTitle}</Text>
          </View>
          <View style={styles.statusPill}>
            <Text style={styles.statusText}>{DEMO_JOINING_BONUS.statusLabel}</Text>
          </View>
        </View>

        <Text style={styles.totalLabel}>Total reward</Text>
        <Text style={styles.totalValue}>{DEMO_JOINING_BONUS.totalReward}</Text>
        <Text style={styles.heroMeta}>
          {DEMO_JOINING_BONUS.daysLeft} days left · Paid so far {DEMO_JOINING_BONUS.paidSoFar}
        </Text>

        <View style={styles.progressBlock}>
          <View style={styles.progressHeader}>
            <Text style={styles.progressLabel}>Trip progress</Text>
            <Text style={styles.progressCount}>
              {DEMO_JOINING_BONUS.tripsCompleted}/{DEMO_JOINING_BONUS.tripsTarget}
            </Text>
          </View>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${progress * 100}%` }]} />
          </View>
          <Text style={styles.progressHint}>
            {remaining === 0
              ? 'Target reached. Store desk will confirm final payout.'
              : `${remaining} more completed deliveries to unlock the final milestone.`}
          </Text>
        </View>
      </View>

      <View style={styles.metaChips}>
        <MetaChip label="Paid" value={DEMO_JOINING_BONUS.paidSoFar} />
        <MetaChip label="Remaining trips" value={`${remaining}`} />
        <MetaChip label="Days left" value={`${DEMO_JOINING_BONUS.daysLeft}`} />
      </View>

      <Text style={styles.sectionTitle}>Milestones</Text>
      <View style={styles.list}>
        {DEMO_BONUS_MILESTONES.map((item, index) => (
          <MilestoneRow
            key={item.id}
            item={item}
            showDivider={index < DEMO_BONUS_MILESTONES.length - 1}
          />
        ))}
      </View>

      <Text style={styles.footnote}>
        Bonus progress counts completed deliveries only. Final release is confirmed by your assigned
        store after the offer window.
      </Text>
    </View>
  );
}

function MetaChip({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metaChip}>
      <Text style={styles.metaChipValue}>{value}</Text>
      <Text style={styles.metaChipLabel}>{label}</Text>
    </View>
  );
}

function MilestoneRow({
  item,
  showDivider,
}: {
  item: BonusMilestone;
  showDivider: boolean;
}) {
  const pct = Math.min(1, item.progress / item.target);

  return (
    <View
      style={[styles.milestone, showDivider && styles.rowBorder]}
      testID={`bonus-milestone-${item.id}`}>
      <View style={[styles.check, item.done ? styles.checkDone : styles.checkTodo]}>
        {item.done ? (
          <MaterialCommunityIcons name="check" size={14} color={colors.onlineTitle} />
        ) : null}
      </View>
      <View style={styles.milestoneCopy}>
        <Text style={styles.milestoneTitle}>{item.title}</Text>
        <Text style={styles.milestoneDetail}>{item.detail}</Text>
        <View style={styles.miniTrack}>
          <View style={[styles.miniFill, { width: `${pct * 100}%` }]} />
        </View>
        <Text style={styles.milestoneProgress}>
          {item.progress}/{item.target}
          {item.done ? ' · Completed' : ''}
        </Text>
      </View>
      <Text style={styles.milestoneReward}>{item.reward}</Text>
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
    alignItems: 'flex-start',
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
  statusPill: {
    backgroundColor: colors.softYellow,
    borderRadius: radii.pill,
    paddingHorizontal: space.sm,
    paddingVertical: 4,
  },
  statusText: {
    fontFamily: fonts.bold,
    fontSize: 10,
    color: colors.primaryInk,
  },
  totalLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
  },
  totalValue: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.title.size,
    lineHeight: typeScale.title.line,
    color: colors.ink,
  },
  heroMeta: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  progressBlock: {
    marginTop: space.xs,
    backgroundColor: colors.softBackground,
    borderRadius: radii.xs,
    padding: space.md,
    gap: space.sm,
  },
  progressHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressLabel: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.ink,
  },
  progressCount: {
    fontFamily: fonts.bold,
    fontSize: typeScale.caption.size,
    color: colors.primaryInk,
  },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.borderSubtle,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    backgroundColor: colors.primary,
    borderRadius: 3,
  },
  progressHint: {
    fontFamily: fonts.regular,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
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
  metaChipValue: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.ink,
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
  milestone: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    minHeight: 72,
  },
  rowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
  },
  check: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  checkDone: {
    backgroundColor: colors.onlineWash,
  },
  checkTodo: {
    backgroundColor: colors.softBackground,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
  },
  milestoneCopy: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  milestoneTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.caption.size,
    color: colors.ink,
  },
  milestoneDetail: {
    fontFamily: fonts.regular,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
  },
  miniTrack: {
    marginTop: 2,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.softBackground,
    overflow: 'hidden',
  },
  miniFill: {
    height: '100%',
    backgroundColor: colors.primary,
    borderRadius: 2,
  },
  milestoneProgress: {
    fontFamily: fonts.medium,
    fontSize: 10,
    color: colors.textSecondary,
  },
  milestoneReward: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.caption.size,
    color: colors.ink,
    marginTop: 2,
  },
  footnote: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
});
