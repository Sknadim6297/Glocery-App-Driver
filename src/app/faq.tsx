import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { SUPPORT_FAQS } from '@/constants/supportDemo';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';

const CHARCOAL = '#1C1C1C';

/** FAQs & Guidelines — shared partner guidance content. */
export default function FaqScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const compact = width < 360;
  const [openId, setOpenId] = useState<string | null>(SUPPORT_FAQS[0]?.id ?? null);

  return (
    <DriverScreenLayout title="FAQs & Guidelines">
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
          <Text style={styles.introTitle}>Partner guidelines</Text>
          <Text style={styles.introBody}>
            Clear answers for check-in, deliveries, COD completion and payouts.
          </Text>
        </View>

        <View style={styles.list}>
          {SUPPORT_FAQS.map((item, index) => {
            const open = openId === item.id;
            return (
              <View
                key={item.id}
                style={[styles.item, index < SUPPORT_FAQS.length - 1 && styles.border]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: open }}
                  accessibilityLabel={item.question}
                  onPress={() => setOpenId(open ? null : item.id)}
                  style={({ pressed }) => [styles.questionRow, pressed && styles.pressed]}
                  testID={`faq-item-${item.id}`}>
                  <Text style={styles.question}>{item.question}</Text>
                  <Text style={styles.chevron}>{open ? '−' : '+'}</Text>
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
    borderColor: colors.border,
    padding: space.lg,
    gap: space.xs,
  },
  introTitle: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: CHARCOAL,
  },
  introBody: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
  },
  list: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  item: {
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  border: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E6E6E6',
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
    color: CHARCOAL,
  },
  chevron: {
    fontFamily: fonts.extrabold,
    fontSize: 20,
    color: colors.textSecondary,
    width: 20,
    textAlign: 'center',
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
