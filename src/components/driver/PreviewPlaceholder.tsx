import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';

type PreviewPlaceholderProps = {
  title: string;
  description: string;
};

/** Neutral empty / unavailable state for screens without live data yet. */
export function PreviewPlaceholder({ title, description }: PreviewPlaceholderProps) {
  return (
    <View style={styles.wrap} testID="preview-placeholder">
      <View style={styles.card}>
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
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    padding: space.xl,
    gap: space.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    ...shadow.card,
  },
  title: {
    fontFamily: fonts.extrabold,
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
