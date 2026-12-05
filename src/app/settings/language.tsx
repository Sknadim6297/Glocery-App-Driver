import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { APP_LANGUAGE_OPTIONS, type AppLanguageId } from '@/constants/appSettings';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';
import { useAppSettings } from '@/context/AppSettingsContext';

/** App language for Settings, Help & Support, and FAQs on this device. */
export default function LanguageSettingsScreen() {
  const { copy, language, setLanguage } = useAppSettings();
  const [hint, setHint] = useState<string | null>(null);

  function onSelect(next: AppLanguageId) {
    setLanguage(next);
    setHint(copy.language.applied);
  }

  return (
    <DriverScreenLayout title={copy.language.title}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        testID="settings-language-screen">
        <Text style={styles.intro}>{copy.language.intro}</Text>

        <View style={styles.list}>
          {APP_LANGUAGE_OPTIONS.map((option, index) => {
            const selected = language === option.id;
            return (
              <Pressable
                key={option.id}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={option.label}
                onPress={() => onSelect(option.id)}
                style={({ pressed }) => [
                  styles.row,
                  index < APP_LANGUAGE_OPTIONS.length - 1 && styles.rowBorder,
                  selected && styles.rowSelected,
                  pressed && styles.pressed,
                ]}
                testID={`language-option-${option.id}`}>
                <View style={styles.rowCopy}>
                  <Text style={styles.native}>{option.nativeLabel}</Text>
                  <Text style={styles.meta}>
                    {option.label} · {option.description}
                  </Text>
                </View>
                <View style={[styles.radio, selected && styles.radioSelected]}>
                  {selected ? <View style={styles.radioDot} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.preview}>
          <Text style={styles.previewTitle}>{copy.language.previewTitle}</Text>
          <Text style={styles.previewBody}>{copy.language.previewBody}</Text>
        </View>

        {hint ? (
          <Text style={styles.hint} testID="language-hint">
            {hint}
          </Text>
        ) : null}
      </ScrollView>
    </DriverScreenLayout>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: space.lg,
    paddingBottom: space.xxl,
    gap: space.md,
  },
  intro: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  list: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
    minHeight: 68,
  },
  rowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
  },
  rowSelected: {
    backgroundColor: colors.softYellow,
  },
  rowCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  native: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.text,
  },
  meta: {
    fontFamily: fonts.regular,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioSelected: {
    borderColor: colors.primaryInk,
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.primaryInk,
  },
  preview: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    padding: space.lg,
    gap: space.xs,
  },
  previewTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  previewBody: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  hint: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.onlineTitle,
  },
  pressed: {
    opacity: 0.88,
  },
});
