import { Feather } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';
import { useAppSettings } from '@/context/AppSettingsContext';

/** FAQs & Guidelines — localized partner guidance content. */
export default function FaqScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const compact = width < 360;
  const { copy } = useAppSettings();
  const [openId, setOpenId] = useState<string | null>(copy.faqs[0]?.id ?? null);

  return (
    <DriverScreenLayout title={copy.faq.screenTitle}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          compact && styles.contentCompact,
          { paddingBottom: Math.max(insets.bottom, space.lg) + space.xl },
        ]}
        showsVerticalScrollIndicator={false}
        testID="faq-screen">
        <View style={styles.intro}>
          <Text style={styles.introTitle}>{copy.faq.introTitle}</Text>
          <Text style={styles.introBody}>{copy.faq.introBody}</Text>
        </View>

        <Text style={styles.sectionTitle}>{copy.faq.guidelinesTitle}</Text>
        <View style={styles.list}>
          {copy.guidelines.map((item, index) => (
            <View
              key={item.id}
              style={[styles.guideline, index < copy.guidelines.length - 1 && styles.border]}
              testID={`faq-guideline-${item.id}`}>
              <Text style={styles.guidelineTitle}>{item.title}</Text>
              <Text style={styles.guidelineBody}>{item.body}</Text>
            </View>
          ))}
        </View>

        <Text style={styles.sectionTitle}>{copy.faq.questionsTitle}</Text>
        <View style={styles.list}>
          {copy.faqs.map((item, index) => {
            const open = openId === item.id;
            return (
              <View
                key={item.id}
                style={[styles.item, index < copy.faqs.length - 1 && styles.border]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: open }}
                  accessibilityLabel={item.question}
                  onPress={() => setOpenId(open ? null : item.id)}
                  style={({ pressed }) => [styles.questionRow, pressed && styles.pressed]}
                  testID={`faq-item-${item.id}`}>
                  <Text style={styles.question}>{item.question}</Text>
                  <Feather
                    name={open ? 'minus' : 'plus'}
                    size={18}
                    color={colors.textSecondary}
                  />
                </Pressable>
                {open ? <Text style={styles.answer}>{item.answer}</Text> : null}
              </View>
            );
          })}
        </View>
      </ScrollView>
    </DriverScreenLayout>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  content: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    gap: space.md,
  },
  contentCompact: {
    paddingHorizontal: space.md,
  },
  intro: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    padding: space.lg,
    gap: space.xs,
    ...shadow.soft,
  },
  introTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.ink,
  },
  introBody: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
  },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.ink,
    marginTop: space.xs,
  },
  list: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    overflow: 'hidden',
  },
  guideline: {
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    gap: space.xs,
  },
  guidelineTitle: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.ink,
  },
  guidelineBody: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
  },
  item: {
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  border: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
  },
  questionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 44,
  },
  question: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.ink,
  },
  answer: {
    marginTop: space.sm,
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
  },
  pressed: {
    opacity: 0.86,
  },
});
