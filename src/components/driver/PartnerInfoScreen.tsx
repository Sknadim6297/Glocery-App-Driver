import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { StyleSheet, Text, View } from 'react-native';

import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';

type PartnerInfoStat = {
  label: string;
  value: string;
};

type PartnerInfoScreenProps = {
  title: string;
  heading: string;
  description: string;
  stats?: PartnerInfoStat[];
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
};

/** Lightweight destination for partner menu items without live records. */
export function PartnerInfoScreen({
  title,
  heading,
  description,
  stats,
  icon = 'information-outline',
}: PartnerInfoScreenProps) {
  return (
    <DriverScreenLayout title={title}>
      <View style={styles.wrap} testID="partner-info-screen">
        <View style={styles.card}>
          <View style={styles.cardTop}>
            <View style={styles.badge}>
              <MaterialCommunityIcons name={icon} size={20} color={colors.ink} />
            </View>
            <View style={styles.cardCopy}>
              <Text style={styles.eyebrow}>Partner desk</Text>
              <Text style={styles.heading}>{heading}</Text>
            </View>
          </View>
          <Text style={styles.description}>{description}</Text>

          {stats && stats.length > 0 ? (
            <View style={styles.statsRow}>
              {stats.map((item) => (
                <View key={item.label} style={styles.statChip}>
                  <Text style={styles.statValue} numberOfLines={1}>
                    {item.value}
                  </Text>
                  <Text style={styles.statLabel}>{item.label}</Text>
                </View>
              ))}
            </View>
          ) : null}

          <View style={styles.noteRow}>
            <MaterialCommunityIcons name="clock-outline" size={14} color={colors.textSecondary} />
            <Text style={styles.noteText}>Live data will sync when your store enables this desk.</Text>
          </View>
        </View>
      </View>
    </DriverScreenLayout>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    paddingHorizontal: space.lg,
    paddingTop: space.lg,
    backgroundColor: colors.cream,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    padding: space.lg,
    gap: space.sm,
    ...shadow.soft,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  badge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  eyebrow: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
  },
  heading: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.text,
  },
  description: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  statsRow: {
    flexDirection: 'row',
    gap: space.sm,
    marginTop: space.xs,
  },
  statChip: {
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
  statValue: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.ink,
    textAlign: 'center',
  },
  statLabel: {
    fontFamily: fonts.medium,
    fontSize: 10,
    lineHeight: 12,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: space.xs,
    paddingTop: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSubtle,
  },
  noteText: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
  },
});
