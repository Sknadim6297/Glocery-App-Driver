import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';
import { useAppSettings } from '@/context/AppSettingsContext';

type SettingsHref = '/profile' | '/settings/notifications' | '/settings/language' | '/support' | '/faq';

type SettingsRow = {
  id: string;
  label: string;
  hint: string;
  href: SettingsHref;
};

/** Settings hub — every row opens a working destination. */
export default function SettingsScreen() {
  const { copy, languageLabel, notifications } = useAppSettings();
  const enabledAlertCount = [
    notifications.newOrders,
    notifications.dutyReminders,
    notifications.earningsUpdates,
  ].filter(Boolean).length;

  const rows: SettingsRow[] = [
    {
      id: 'profile',
      label: copy.hub.profileLabel,
      hint: copy.hub.profileHint,
      href: '/profile',
    },
    {
      id: 'notifications',
      label: copy.hub.notificationsLabel,
      hint: `${enabledAlertCount}/3 · ${copy.hub.notificationsHint}`,
      href: '/settings/notifications',
    },
    {
      id: 'language',
      label: copy.hub.languageLabel,
      hint: `${languageLabel} · ${copy.hub.languageHint}`,
      href: '/settings/language',
    },
    {
      id: 'support',
      label: copy.hub.supportLabel,
      hint: copy.hub.supportHint,
      href: '/support',
    },
    {
      id: 'faq',
      label: copy.hub.faqLabel,
      hint: copy.hub.faqHint,
      href: '/faq',
    },
  ];

  return (
    <DriverScreenLayout title={copy.hub.title}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        testID="settings-screen">
        <Text style={styles.intro}>{copy.hub.intro}</Text>

        <View style={styles.list}>
          {rows.map((row, index) => (
            <Pressable
              key={row.id}
              accessibilityRole="button"
              accessibilityLabel={row.label}
              onPress={() => router.push(row.href)}
              style={({ pressed }) => [
                styles.row,
                index < rows.length - 1 && styles.rowBorder,
                pressed && styles.pressed,
              ]}
              testID={`settings-row-${row.id}`}>
              <View style={styles.rowCopy}>
                <Text style={styles.rowLabel}>{row.label}</Text>
                <Text style={styles.rowHint}>{row.hint}</Text>
              </View>
              <Feather name="chevron-right" size={18} color={colors.textSecondary} />
            </Pressable>
          ))}
        </View>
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
    minHeight: 64,
  },
  rowBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
  },
  rowCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  rowLabel: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.text,
  },
  rowHint: {
    fontFamily: fonts.regular,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
  },
  pressed: {
    opacity: 0.88,
  },
});
