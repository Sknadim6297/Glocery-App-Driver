import { StyleSheet, Text, View } from 'react-native';

import {
  DEMO_BONUS_MILESTONES,
  DEMO_JOINING_BONUS,
  type BonusMilestone,
} from '@/constants/partnerGrowthDemo';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';

const CHARCOAL = '#1C1C1C';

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
          <View style={{ flex: 1 }}>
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

      <View style={styles.snapshotRow}>
        <Snap label="Paid" value={DEMO_JOINING_BONUS.paidSoFar} />
        <Snap label="Remaining trips" value={`${remaining}`} />
        <Snap label="Days left" value={`${DEMO_JOINING_BONUS.daysLeft}`} />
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

function Snap({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.snap}>
      <Text style={styles.snapLabel}>{label}</Text>
      <Text style={styles.snapValue}>{value}</Text>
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
        <Text style={[styles.checkMark, item.done && styles.checkMarkDone]}>
          {item.done ? '✓' : ''}
        </Text>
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
    backgroundColor: colors.ink,
    borderRadius: radii.md,
    padding: space.lg,
    gap: space.sm,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
  },
  eyebrow: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: 'rgba(255,255,255,0.55)',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  title: {
    marginTop: 2,
    fontFamily: fonts.extrabold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.white,
  },
  statusPill: {
    backgroundColor: colors.primary,
    borderRadius: radii.pill,
    paddingHorizontal: space.md,
    paddingVertical: 6,
  },
  statusText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.micro.size,
    color: colors.ink,
  },
  totalLabel: {
    marginTop: space.sm,
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: 'rgba(255,255,255,0.55)',
  },
  totalValue: {
    fontFamily: fonts.extrabold,
    fontSize: 34,
    lineHeight: 40,
    color: colors.primary,
  },
  heroMeta: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: 'rgba(255,255,255,0.7)',
  },
  progressBlock: {
    marginTop: space.sm,
    backgroundColor: 'rgba(255,255,255,0.06)',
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
    color: colors.white,
  },
  progressCount: {
    fontFamily: fonts.bold,
    fontSize: typeScale.caption.size,
    color: colors.primary,
  },
  track: {
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.12)',
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    backgroundColor: colors.primary,
    borderRadius: 4,
  },
  progressHint: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: 'rgba(255,255,255,0.65)',
  },
  snapshotRow: {
    flexDirection: 'row',
    gap: space.sm,
  },
  snap: {
    flex: 1,
    backgroundColor: colors.white,
    borderRadius: radii.xs,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: space.md,
    gap: 4,
  },
  snapLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
  },
  snapValue: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.label.size,
    color: CHARCOAL,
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
  milestone: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: 96,
  },
  rowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E6E6E6',
  },
  check: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  checkDone: {
    backgroundColor: colors.onlineWash,
  },
  checkTodo: {
    backgroundColor: colors.softBackground,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  checkMark: {
    fontFamily: fonts.extrabold,
    fontSize: 14,
    color: 'transparent',
  },
  checkMarkDone: {
    color: colors.onlineTitle,
  },
  milestoneCopy: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  milestoneTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: CHARCOAL,
  },
  milestoneDetail: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  miniTrack: {
    marginTop: 4,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.softBackground,
    overflow: 'hidden',
  },
  miniFill: {
    height: '100%',
    backgroundColor: colors.primary,
    borderRadius: 3,
  },
  milestoneProgress: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
  },
  milestoneReward: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.label.size,
    color: CHARCOAL,
    marginTop: 2,
  },
  footnote: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
});
