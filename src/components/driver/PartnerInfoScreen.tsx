import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { StyleSheet, Text, View } from 'react-native';

import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';

type PartnerInfoScreenProps = {
  title: string;
  heading: string;
  description: string;
};

/** Lightweight destination for partner menu items without live records. */
export function PartnerInfoScreen({ title, heading, description }: PartnerInfoScreenProps) {
  return (
    <DriverScreenLayout title={title}>
      <View style={styles.wrap} testID="partner-info-screen">
        <View style={styles.card}>
          <View style={styles.badge}>
            <MaterialCommunityIcons name="information-outline" size={22} color={colors.primaryInk} />
          </View>
          <Text style={styles.comingSoon}>Coming soon</Text>
          <Text style={styles.heading}>{heading}</Text>
          <Text style={styles.description}>{description}</Text>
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
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: space.xl,
    gap: space.sm,
  },
  badge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.softYellow,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.xs,
  },
  comingSoon: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.primaryInk,
  },
  heading: {
    fontFamily: fonts.bold,
    fontSize: typeScale.title.size,
    lineHeight: typeScale.title.line,
    color: colors.text,
  },
  description: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
  },
});
