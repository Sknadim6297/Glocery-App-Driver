import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radii, space, typeScale } from '@/constants/theme';

type PreviewPlaceholderProps = {
  title: string;
  description: string;
};

/** Production-ready empty state for screens without live data yet. */
export function PreviewPlaceholder({ title, description }: PreviewPlaceholderProps) {
  return (
    <View style={styles.wrap} testID="preview-placeholder">
      <View style={styles.card}>
        <View style={styles.badge}>
          <MaterialCommunityIcons name="clock-outline" size={22} color={colors.primaryInk} />
        </View>
        <Text style={styles.comingSoon}>Coming soon</Text>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.description}>{description}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    padding: space.lg,
    justifyContent: 'center',
    backgroundColor: colors.cream,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    padding: space.xl,
    gap: space.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    alignItems: 'flex-start',
  },
  badge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.softBackground,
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
  title: {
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
