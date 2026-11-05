import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  SUPPORT_CATEGORIES,
  SUPPORT_DESK,
  SUPPORT_FAQS,
  type SupportCategoryId,
} from '@/constants/supportDemo';
import { buildTelUrl, isValidPhone } from '@/constants/dashboardDemo';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';

const CHARCOAL = '#1C1C1C';

type SupportPanelProps = {
  storeName?: string;
};

/**
 * Help & Support desk — professional partner assistance UI.
 * Call Support only when a verified phone is configured.
 */
export function SupportPanel({ storeName }: SupportPanelProps) {
  const [category, setCategory] = useState<SupportCategoryId | 'all'>('all');
  const [openFaqId, setOpenFaqId] = useState<string | null>(SUPPORT_FAQS[0]?.id ?? null);
  const [ticketHint, setTicketHint] = useState<string | null>(null);
  const [callHint, setCallHint] = useState<string | null>(null);

  const canCall = isValidPhone(SUPPORT_DESK.phone);

  const faqs = useMemo(() => {
    if (category === 'all') return SUPPORT_FAQS;
    return SUPPORT_FAQS.filter((item) => item.category === category);
  }, [category]);

  async function onCallSupport() {
    setCallHint(null);
    if (!canCall || !SUPPORT_DESK.phone) {
      setCallHint('Support phone number is unavailable. Use a request below or visit your store desk.');
      return;
    }
    const url = buildTelUrl(SUPPORT_DESK.phone);
    if (!url) {
      setCallHint('Support phone number is unavailable.');
      return;
    }
    try {
      const canOpen = await Linking.canOpenURL(url);
      if (!canOpen) {
        setCallHint('Could not open the phone dialer.');
        return;
      }
      await Linking.openURL(url);
    } catch {
      setCallHint('Could not open the phone dialer.');
    }
  }

  function onRaiseRequest(label: string) {
    setTicketHint(
      `Request noted: ${label}. Share details with your store desk during the next check-in if needed.`,
    );
  }

  return (
    <View style={styles.root} testID="support-panel">
      <View style={styles.hero}>
        <Text style={styles.heroEyebrow}>{SUPPORT_DESK.title}</Text>
        <Text style={styles.heroTitle}>We’re here for your shift</Text>
        <Text style={styles.heroBody}>
          Delivery issues, duty help, payments and account guidance for MayapurBazaar partners.
        </Text>
        {storeName ? (
          <Text style={styles.heroStore} numberOfLines={1}>
            Assigned store · {storeName}
          </Text>
        ) : null}

        <View style={styles.hoursRow}>
          <View style={styles.hoursBlock}>
            <Text style={styles.hoursLabel}>Desk hours</Text>
            <Text style={styles.hoursValue}>{SUPPORT_DESK.hours}</Text>
          </View>
          <View style={styles.hoursRule} />
          <View style={styles.hoursBlock}>
            <Text style={styles.hoursLabel}>Response</Text>
            <Text style={styles.hoursValue}>{SUPPORT_DESK.responseHint}</Text>
          </View>
        </View>
      </View>

      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={canCall ? 'Call support' : 'Support number unavailable'}
          accessibilityState={{ disabled: !canCall }}
          disabled={!canCall}
          onPress={onCallSupport}
          style={({ pressed }) => [
            styles.actionPrimary,
            !canCall && styles.actionPrimaryDisabled,
            pressed && canCall && styles.pressed,
          ]}
          testID="support-call">
          <Text style={[styles.actionPrimaryText, !canCall && styles.actionPrimaryTextDisabled]}>
            {canCall ? 'Call Support' : 'Number unavailable'}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open FAQs and guidelines"
          onPress={() => router.push('/faq')}
          style={({ pressed }) => [styles.actionSecondary, pressed && styles.pressed]}
          testID="support-open-faq">
          <Text style={styles.actionSecondaryText}>FAQs & Guidelines</Text>
        </Pressable>
      </View>

      {callHint ? (
        <Text style={styles.hint} testID="support-call-hint">
          {callHint}
        </Text>
      ) : null}

      <Text style={styles.sectionTitle}>Quick help</Text>
      <View style={styles.categoryGrid}>
        {SUPPORT_CATEGORIES.map((item) => {
          const active = category === item.id;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={item.label}
              onPress={() => setCategory(active ? 'all' : item.id)}
              style={({ pressed }) => [
                styles.categoryCard,
                active && styles.categoryCardActive,
                pressed && styles.pressed,
              ]}
              testID={`support-category-${item.id}`}>
              <Text style={[styles.categoryLabel, active && styles.categoryLabelActive]}>
                {item.label}
              </Text>
              <Text style={styles.categoryDesc} numberOfLines={2}>
                {item.description}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.requestCard}>
        <Text style={styles.requestTitle}>Raise a request</Text>
        <Text style={styles.requestBody}>
          Choose a topic. Your store desk can follow up during the shift.
        </Text>
        <View style={styles.requestRow}>
          {[
            'Delivery stuck',
            'COD dispute',
            'App not refreshing',
            'Account access',
          ].map((label) => (
            <Pressable
              key={label}
              accessibilityRole="button"
              accessibilityLabel={`Raise request: ${label}`}
              onPress={() => onRaiseRequest(label)}
              style={({ pressed }) => [styles.requestChip, pressed && styles.pressed]}
              testID={`support-request-${label.replace(/\s+/g, '-').toLowerCase()}`}>
              <Text style={styles.requestChipText}>{label}</Text>
            </Pressable>
          ))}
        </View>
        {ticketHint ? (
          <Text style={styles.ticketHint} testID="support-ticket-hint">
            {ticketHint}
          </Text>
        ) : null}
      </View>

      <View style={styles.faqHeader}>
        <Text style={styles.sectionTitle}>Common questions</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Show all FAQs"
          onPress={() => setCategory('all')}
          hitSlop={8}>
          <Text style={styles.showAll}>{category === 'all' ? `${faqs.length} topics` : 'Show all'}</Text>
        </Pressable>
      </View>

      <View style={styles.faqList}>
        {faqs.map((item, index) => {
          const open = openFaqId === item.id;
          return (
            <View
              key={item.id}
              style={[styles.faqItem, index < faqs.length - 1 && styles.faqBorder]}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
                accessibilityLabel={item.question}
                onPress={() => setOpenFaqId(open ? null : item.id)}
                style={({ pressed }) => [styles.faqQuestionRow, pressed && styles.pressed]}
                testID={`support-faq-${item.id}`}>
                <Text style={styles.faqQuestion}>{item.question}</Text>
                <Text style={styles.faqChevron}>{open ? '−' : '+'}</Text>
              </Pressable>
              {open ? <Text style={styles.faqAnswer}>{item.answer}</Text> : null}
            </View>
          );
        })}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Go to settings"
        onPress={() => router.push('/settings')}
        style={({ pressed }) => [styles.linkRow, pressed && styles.pressed]}
        testID="support-settings">
        <Text style={styles.linkLabel}>App settings</Text>
        <Text style={styles.linkArrow}>›</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: space.md,
  },
  hero: {
    backgroundColor: colors.ink,
    borderRadius: radii.md,
    padding: space.lg,
    gap: space.sm,
  },
  heroEyebrow: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: 'rgba(255,255,255,0.55)',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  heroTitle: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.title.size,
    lineHeight: typeScale.title.line,
    color: colors.white,
  },
  heroBody: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: 'rgba(255,255,255,0.72)',
  },
  heroStore: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.primary,
  },
  hoursRow: {
    marginTop: space.sm,
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: radii.xs,
    paddingVertical: space.md,
  },
  hoursBlock: {
    flex: 1,
    paddingHorizontal: space.md,
    gap: 4,
  },
  hoursRule: {
    width: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  hoursLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: 'rgba(255,255,255,0.5)',
  },
  hoursValue: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.white,
  },
  actions: {
    flexDirection: 'row',
    gap: space.sm,
  },
  actionPrimary: {
    flex: 1.15,
    minHeight: 48,
    borderRadius: radii.xs,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.md,
  },
  actionPrimaryDisabled: {
    backgroundColor: colors.softBackground,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  actionPrimaryText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.ink,
  },
  actionPrimaryTextDisabled: {
    color: colors.textSecondary,
    fontFamily: fonts.semibold,
  },
  actionSecondary: {
    flex: 1,
    minHeight: 48,
    borderRadius: radii.xs,
    backgroundColor: colors.white,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.md,
  },
  actionSecondaryText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: CHARCOAL,
  },
  hint: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.primaryInk,
  },
  sectionTitle: {
    marginTop: space.xs,
    fontFamily: fonts.extrabold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: CHARCOAL,
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  categoryCard: {
    width: '48%',
    flexGrow: 1,
    minWidth: '46%',
    backgroundColor: colors.white,
    borderRadius: radii.xs,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: space.md,
    gap: 4,
    minHeight: 88,
  },
  categoryCardActive: {
    backgroundColor: '#FFF8D6',
    borderColor: colors.primaryDark,
  },
  categoryLabel: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: CHARCOAL,
  },
  categoryLabelActive: {
    color: colors.primaryInk,
  },
  categoryDesc: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  requestCard: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: space.lg,
    gap: space.sm,
  },
  requestTitle: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.label.size,
    color: CHARCOAL,
  },
  requestBody: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  requestRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
    marginTop: space.xs,
  },
  requestChip: {
    minHeight: 36,
    paddingHorizontal: space.md,
    borderRadius: radii.pill,
    backgroundColor: colors.softBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  requestChipText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: CHARCOAL,
  },
  ticketHint: {
    marginTop: space.xs,
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.onlineTitle,
  },
  faqHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: space.md,
  },
  showAll: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.primaryInk,
    marginBottom: 2,
  },
  faqList: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  faqItem: {
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  faqBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E6E6E6',
  },
  faqQuestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 44,
  },
  faqQuestion: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: CHARCOAL,
  },
  faqChevron: {
    fontFamily: fonts.extrabold,
    fontSize: 20,
    color: colors.textSecondary,
    width: 20,
    textAlign: 'center',
  },
  faqAnswer: {
    marginTop: space.sm,
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
  },
  linkRow: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.white,
    borderRadius: radii.xs,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: space.lg,
  },
  linkLabel: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    color: CHARCOAL,
  },
  linkArrow: {
    fontFamily: fonts.extrabold,
    fontSize: 22,
    color: colors.textSecondary,
  },
  pressed: {
    opacity: 0.86,
  },
});
