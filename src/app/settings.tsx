import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';

const ROWS: {
  id: string;
  label: string;
  hint: string;
  status: 'available' | 'soon';
  href?: '/support' | '/faq' | '/profile';
}[] = [
  {
    id: 'profile',
    label: 'Profile',
    hint: 'Partner identity and logout',
    status: 'available',
    href: '/profile',
  },
  {
    id: 'notifications',
    label: 'Notifications',
    hint: 'Alert preferences',
    status: 'soon',
  },
  {
    id: 'language',
    label: 'Language',
    hint: 'App language',
    status: 'soon',
  },
  {
    id: 'support',
    label: 'Help & support',
    hint: 'Desk hours and FAQs',
    status: 'available',
    href: '/support',
  },
  {
    id: 'faq',
    label: 'FAQs & guidelines',
    hint: 'Duty and delivery guidance',
    status: 'available',
    href: '/faq',
  },
];

/** Settings — available destinations + clearly marked coming-soon rows. */
export default function SettingsScreen() {
  return (
    <DriverScreenLayout title="Settings">
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        testID="settings-screen">
        <Text style={styles.intro}>
          Manage account shortcuts. Preferences marked Coming soon are not wired yet.
        </Text>

        <View style={styles.list}>
          {ROWS.map((row, index) => {
            const soon = row.status === 'soon';
            return (
              <Pressable
                key={row.id}
                accessibilityRole="button"
                accessibilityState={{ disabled: soon }}
                accessibilityLabel={soon ? `${row.label}, coming soon` : row.label}
                disabled={soon}
                onPress={() => {
                  if (row.href) router.push(row.href);
                }}
                style={({ pressed }) => [
                  styles.row,
                  index < ROWS.length - 1 && styles.rowBorder,
                  pressed && !soon && styles.pressed,
                ]}
                testID={`settings-row-${row.id}`}>
                <View style={styles.rowCopy}>
                  <Text style={styles.rowLabel}>{row.label}</Text>
                  <Text style={styles.rowHint}>{row.hint}</Text>
                </View>
                {soon ? (
                  <Text style={styles.soonChip}>Coming soon</Text>
                ) : (
                  <Text style={styles.chevron}>›</Text>
                )}
              </Pressable>
            );
          })}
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
    borderWidth: 1,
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
  soonChip: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.micro.size,
    color: colors.primaryInk,
    backgroundColor: colors.softYellow,
    overflow: 'hidden',
    paddingHorizontal: space.sm,
    paddingVertical: 4,
    borderRadius: radii.xs,
  },
  chevron: {
    fontFamily: fonts.medium,
    fontSize: 24,
    color: colors.textSecondary,
  },
  pressed: {
    opacity: 0.88,
  },
});
