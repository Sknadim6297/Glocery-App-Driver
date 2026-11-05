import { StyleSheet, Text, View } from 'react-native';

import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { colors, fonts, space, typeScale } from '@/constants/theme';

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
        <Text style={styles.heading}>{heading}</Text>
        <Text style={styles.description}>{description}</Text>
      </View>
    </DriverScreenLayout>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    paddingHorizontal: space.lg,
    paddingTop: space.xl,
    gap: space.sm,
    backgroundColor: colors.white,
  },
  heading: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: '#1C1C1C',
  },
  description: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
  },
});
