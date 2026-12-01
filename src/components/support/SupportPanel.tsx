import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { SUPPORT_DESK, type SupportCategoryId } from '@/constants/supportDemo';
import { buildTelUrl, isValidPhone } from '@/constants/dashboardDemo';
import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';
import { useAppSettings } from '@/context/AppSettingsContext';

type SupportPanelProps = {
  storeName?: string;
};

const CATEGORY_ICONS: Record<SupportCategoryId, keyof typeof MaterialCommunityIcons.glyphMap> = {
  delivery: 'truck-delivery-outline',
  payments: 'cash-multiple',
  account: 'account-outline',
  duty: 'storefront-outline',
  app: 'cellphone',
};

/**
 * Help & Support desk — compact partner assistance UI.
 * Call Support only when a verified phone is configured.
 */
export function SupportPanel({ storeName }: SupportPanelProps) {
  const { copy, supportTickets, raiseSupportRequest } = useAppSettings();
  const [category, setCategory] = useState<SupportCategoryId | 'all'>('all');
  const [openFaqId, setOpenFaqId] = useState<string | null>(copy.faqs[0]?.id ?? null);
  const [ticketHint, setTicketHint] = useState<string | null>(null);
  const [callHint, setCallHint] = useState<string | null>(null);

  const canCall = isValidPhone(SUPPORT_DESK.phone);

  const faqs = useMemo(() => {
    if (category === 'all') return copy.faqs;
    return copy.faqs.filter((item) => item.category === category);
  }, [category, copy.faqs]);

  // Keep accordion selection valid when the filtered FAQ list changes.
  // Adjust during render (React-recommended) instead of syncing in an effect.
  const nextOpenFaqId =
    faqs.length === 0
      ? null
      : openFaqId && faqs.some((item) => item.id === openFaqId)
        ? openFaqId
        : (faqs[0]?.id ?? null);
  if (nextOpenFaqId !== openFaqId) {
    setOpenFaqId(nextOpenFaqId);
  }

  async function onCallSupport() {
    setCallHint(null);
    if (!canCall || !SUPPORT_DESK.phone) {
      setCallHint(copy.support.callUnavailableHint);
      return;
    }
    const url = buildTelUrl(SUPPORT_DESK.phone);
    if (!url) {
      setCallHint(copy.support.callUnavailableHint);
      return;
    }
    try {
      const canOpen = await Linking.canOpenURL(url);
      if (!canOpen) {
        setCallHint(copy.support.dialerFailed);
        return;
      }
      await Linking.openURL(url);
    } catch {
      setCallHint(copy.support.dialerFailed);
    }
  }

  function onRaiseRequest(label: string) {
    raiseSupportRequest(label);
    setTicketHint(copy.support.ticketNoted(label));
  }

  return (
    <View style={styles.root} testID="support-panel">
      <View style={styles.hero}>
        <View style={styles.heroTop}>
          <View style={styles.heroBadge}>
            <MaterialCommunityIcons name="headset" size={16} color={colors.ink} />
          </View>
          <View style={styles.heroCopy}>
            <Text style={styles.heroEyebrow}>{copy.support.heroEyebrow}</Text>
            <Text style={styles.heroTitle}>{copy.support.heroTitle}</Text>
          </View>
        </View>
        <Text style={styles.heroBody}>{copy.support.heroBody}</Text>
        {storeName ? (
          <View style={styles.storeChip}>
            <MaterialCommunityIcons name="storefront-outline" size={14} color={colors.primaryInk} />
            <Text style={styles.storeChipText} numberOfLines={1}>
              {storeName}
            </Text>
          </View>
        ) : null}

        <View style={styles.metaRow}>
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>{copy.support.deskHours}</Text>
            <Text style={styles.metaValue}>{SUPPORT_DESK.hours}</Text>
          </View>
          <View style={styles.metaDivider} />
          <View style={styles.metaItem}>
            <Text style={styles.metaLabel}>{copy.support.response}</Text>
            <Text style={styles.metaValue}>{SUPPORT_DESK.responseHint}</Text>
          </View>
        </View>
      </View>

      <View style={styles.actionRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={canCall ? copy.support.callSupport : copy.support.numberUnavailable}
          accessibilityState={{ disabled: !canCall }}
          disabled={!canCall}
          onPress={() => void onCallSupport()}
          style={({ pressed }) => [
            styles.actionPrimary,
            !canCall && styles.actionDisabled,
            pressed && canCall && styles.pressed,
          ]}
          testID="support-call">
          <MaterialCommunityIcons
            name="phone"
            size={16}
            color={canCall ? colors.ink : colors.textSecondary}
          />
          <Text style={[styles.actionPrimaryText, !canCall && styles.actionDisabledText]}>
            {canCall ? copy.support.callSupport : copy.support.numberUnavailable}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.support.faqs}
          onPress={() => router.push('/faq')}
          style={({ pressed }) => [styles.actionSecondary, pressed && styles.pressed]}
          testID="support-open-faq">
          <MaterialCommunityIcons name="help-circle-outline" size={16} color={colors.ink} />
          <Text style={styles.actionSecondaryText}>{copy.support.faqs}</Text>
        </Pressable>
      </View>

      {callHint ? (
        <Text style={styles.hint} testID="support-call-hint">
          {callHint}
        </Text>
      ) : null}

      <Text style={styles.sectionTitle}>{copy.support.quickHelp}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.categoryScroll}
        testID="support-category-scroll">
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: category === 'all' }}
          onPress={() => setCategory('all')}
          style={[styles.categoryChip, category === 'all' && styles.categoryChipOn]}
          testID="support-category-all">
          <Text style={[styles.categoryChipText, category === 'all' && styles.categoryChipTextOn]}>
            All
          </Text>
        </Pressable>
        {copy.categories.map((item) => {
          const active = category === item.id;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={item.label}
              onPress={() => setCategory(active ? 'all' : item.id)}
              style={({ pressed }) => [
                styles.categoryChip,
                active && styles.categoryChipOn,
                pressed && styles.pressed,
              ]}
              testID={`support-category-${item.id}`}>
              <MaterialCommunityIcons
                name={CATEGORY_ICONS[item.id]}
                size={14}
                color={active ? colors.ink : colors.textSecondary}
              />
              <Text style={[styles.categoryChipText, active && styles.categoryChipTextOn]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>{copy.support.raiseTitle}</Text>
        <Text style={styles.cardBody}>{copy.support.raiseBody}</Text>
        <View style={styles.topicWrap}>
          {copy.support.requestTopics.map((label) => (
            <Pressable
              key={label}
              accessibilityRole="button"
              accessibilityLabel={`Raise request: ${label}`}
              onPress={() => onRaiseRequest(label)}
              style={({ pressed }) => [styles.topicChip, pressed && styles.pressed]}
              testID={`support-request-${label.replace(/\s+/g, '-').toLowerCase()}`}>
              <Text style={styles.topicChipText}>{label}</Text>
            </Pressable>
          ))}
        </View>
        {ticketHint ? (
          <Text style={styles.ticketHint} testID="support-ticket-hint">
            {ticketHint}
          </Text>
        ) : null}

        <View style={styles.recentDivider} />
        <Text style={styles.recentTitle}>{copy.support.recentRequests}</Text>
        {supportTickets.length === 0 ? (
          <Text style={styles.cardBody}>{copy.support.noRequests}</Text>
        ) : (
          supportTickets.slice(0, 4).map((ticket, index) => (
            <View
              key={ticket.id}
              style={[styles.ticketRow, index > 0 && styles.ticketBorder]}
              testID={`support-ticket-${ticket.id}`}>
              <View style={styles.ticketCopy}>
                <Text style={styles.ticketTopic} numberOfLines={1}>
                  {ticket.topic}
                </Text>
                <Text style={styles.ticketMeta}>{ticket.createdAtLabel}</Text>
              </View>
              <Text style={styles.ticketStatus}>Noted</Text>
            </View>
          ))
        )}
      </View>

      <View style={styles.faqHeader}>
        <Text style={styles.sectionTitle}>{copy.support.commonQuestions}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.support.showAll}
          onPress={() => setCategory('all')}
          hitSlop={8}>
          <Text style={styles.showAll}>
            {category === 'all' ? copy.support.topicsCount(faqs.length) : copy.support.showAll}
          </Text>
        </Pressable>
      </View>

      <View style={styles.faqList}>
        {faqs.length === 0 ? (
          <Text style={styles.emptyFaq}>No questions in this topic.</Text>
        ) : (
          faqs.map((item, index) => {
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
                  <MaterialCommunityIcons
                    name={open ? 'minus' : 'plus'}
                    size={18}
                    color={colors.textSecondary}
                  />
                </Pressable>
                {open ? <Text style={styles.faqAnswer}>{item.answer}</Text> : null}
              </View>
            );
          })
        )}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.support.appSettings}
        onPress={() => router.push('/settings')}
        style={({ pressed }) => [styles.linkRow, pressed && styles.pressed]}
        testID="support-settings">
        <View style={styles.linkLeft}>
          <MaterialCommunityIcons name="cog-outline" size={18} color={colors.ink} />
          <Text style={styles.linkLabel}>{copy.support.appSettings}</Text>
        </View>
        <MaterialCommunityIcons name="chevron-right" size={20} color={colors.textSecondary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: space.lg,
  },
  hero: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    padding: space.lg,
    gap: space.sm,
    ...shadow.soft,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  heroBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  heroEyebrow: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
  },
  heroTitle: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.ink,
  },
  heroBody: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  storeChip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 28,
    paddingHorizontal: space.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.softYellow,
  },
  storeChipText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.micro.size,
    color: colors.primaryInk,
    maxWidth: 220,
  },
  metaRow: {
    marginTop: space.xs,
    flexDirection: 'row',
    backgroundColor: colors.softBackground,
    borderRadius: radii.xs,
    paddingVertical: space.sm,
  },
  metaItem: {
    flex: 1,
    paddingHorizontal: space.md,
    gap: 2,
  },
  metaDivider: {
    width: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  metaLabel: {
    fontFamily: fonts.medium,
    fontSize: 10,
    lineHeight: 12,
    color: colors.textSecondary,
  },
  metaValue: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.ink,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  actionPrimary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: space.md,
    borderRadius: radii.pill,
    backgroundColor: colors.primary,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.primaryDark,
  },
  actionPrimaryText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.caption.size,
    color: colors.ink,
  },
  actionSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: space.md,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
  },
  actionSecondaryText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.ink,
  },
  actionDisabled: {
    backgroundColor: colors.softBackground,
    borderColor: colors.borderSubtle,
  },
  actionDisabledText: {
    color: colors.textSecondary,
    fontFamily: fonts.semibold,
  },
  hint: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.primaryInk,
    marginTop: -space.sm,
  },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.ink,
  },
  categoryScroll: {
    gap: space.sm,
    paddingRight: space.sm,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 34,
    paddingHorizontal: space.md,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
  },
  categoryChipOn: {
    backgroundColor: colors.softYellow,
    borderColor: colors.primaryDark,
  },
  categoryChipText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  categoryChipTextOn: {
    color: colors.ink,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    padding: space.lg,
    gap: space.sm,
  },
  cardTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.ink,
  },
  cardBody: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  topicWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
    marginTop: space.xs,
  },
  topicChip: {
    minHeight: 32,
    paddingHorizontal: space.md,
    borderRadius: radii.pill,
    backgroundColor: colors.softBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topicChipText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.ink,
  },
  ticketHint: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.onlineTitle,
  },
  recentDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.borderSubtle,
    marginTop: space.xs,
  },
  recentTitle: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  ticketRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm,
  },
  ticketBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSubtle,
  },
  ticketCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  ticketTopic: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.ink,
  },
  ticketMeta: {
    fontFamily: fonts.regular,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
  },
  ticketStatus: {
    fontFamily: fonts.semibold,
    fontSize: 10,
    color: colors.primaryInk,
    backgroundColor: colors.softYellow,
    overflow: 'hidden',
    paddingHorizontal: space.sm,
    paddingVertical: 3,
    borderRadius: radii.pill,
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
    marginBottom: 1,
  },
  faqList: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    overflow: 'hidden',
  },
  emptyFaq: {
    padding: space.lg,
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  faqItem: {
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
  },
  faqBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
  },
  faqQuestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 40,
  },
  faqQuestion: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.ink,
  },
  faqAnswer: {
    marginTop: space.sm,
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  linkRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.white,
    borderRadius: radii.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    paddingHorizontal: space.lg,
  },
  linkLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  linkLabel: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    color: colors.ink,
  },
  pressed: {
    opacity: 0.88,
  },
});
