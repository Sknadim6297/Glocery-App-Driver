import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radii, space, typeScale } from '@/constants/theme';

type UploadSlotProps = {
  label: string;
  uploaded: boolean;
  onPress: () => void;
  testID?: string;
  large?: boolean;
};

/** Dashed upload target with clear selected / empty states. */
export function UploadSlot({
  label,
  uploaded,
  onPress,
  testID,
  large = false,
}: UploadSlotProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={uploaded ? `${label} selected` : `Upload ${label}`}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.box,
        large && styles.boxLarge,
        uploaded && styles.boxDone,
        pressed && styles.pressed,
      ]}>
      <View style={[styles.badge, uploaded && styles.badgeDone]}>
        <Text style={[styles.badgeText, uploaded && styles.badgeTextDone]}>
          {uploaded ? '✓' : '+'}
        </Text>
      </View>
      <Text style={[styles.title, uploaded && styles.titleDone]}>
        {uploaded ? 'Photo selected' : label}
      </Text>
      <Text style={styles.hint}>
        {uploaded ? 'Tap to replace' : 'Tap to upload'}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    minHeight: 128,
    borderRadius: radii.sm,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    paddingVertical: space.xl,
    paddingHorizontal: space.lg,
  },
  boxLarge: {
    minHeight: 220,
  },
  boxDone: {
    borderStyle: 'solid',
    borderColor: colors.primaryDark,
    backgroundColor: colors.softYellow,
  },
  badge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.softBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeDone: {
    backgroundColor: colors.primary,
  },
  badgeText: {
    fontFamily: fonts.extrabold,
    fontSize: 24,
    lineHeight: 28,
    color: colors.textSecondary,
  },
  badgeTextDone: {
    color: colors.ink,
  },
  title: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.text,
    textAlign: 'center',
  },
  titleDone: {
    fontFamily: fonts.bold,
  },
  hint: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  pressed: {
    opacity: 0.88,
  },
});
