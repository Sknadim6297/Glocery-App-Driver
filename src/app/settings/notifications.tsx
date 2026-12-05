import * as Linking from 'expo-linking';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { SettingsToggleRow } from '@/components/settings/SettingsToggleRow';
import { ActionButton } from '@/components/ui/ActionButton';
import type { NotificationPreferences, RecentAlert } from '@/constants/appSettings';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';
import { useAppSettings } from '@/context/AppSettingsContext';

function alertAllowed(alert: RecentAlert, prefs: NotificationPreferences): boolean {
  if (alert.kind === 'new_order') return prefs.newOrders;
  if (alert.kind === 'duty') return prefs.dutyReminders;
  return prefs.earningsUpdates;
}

/** Notification preferences + recent local alerts. */
export default function NotificationsSettingsScreen() {
  const { copy, notifications, setNotificationPref } = useAppSettings();
  const [hint, setHint] = useState<string | null>(null);

  const visibleAlerts = useMemo(
    () => copy.sampleAlerts.filter((item) => alertAllowed(item, notifications)),
    [copy.sampleAlerts, notifications],
  );

  function updatePref<K extends keyof NotificationPreferences>(
    key: K,
    value: NotificationPreferences[K],
  ) {
    setNotificationPref(key, value);
    setHint(copy.notifications.saved);
  }

  async function onOpenSystemSettings() {
    try {
      await Linking.openSettings();
      setHint(copy.notifications.systemOpened);
    } catch {
      setHint(copy.notifications.systemFailed);
    }
  }

  return (
    <DriverScreenLayout title={copy.notifications.title}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        testID="settings-notifications-screen">
        <Text style={styles.intro}>{copy.notifications.intro}</Text>

        <Text style={styles.sectionTitle}>{copy.notifications.prefsTitle}</Text>
        <View style={styles.card}>
          <SettingsToggleRow
            label={copy.notifications.newOrdersLabel}
            hint={copy.notifications.newOrdersHint}
            value={notifications.newOrders}
            onValueChange={(next) => updatePref('newOrders', next)}
            testID="notif-new-orders"
          />
          <SettingsToggleRow
            label={copy.notifications.dutyLabel}
            hint={copy.notifications.dutyHint}
            value={notifications.dutyReminders}
            onValueChange={(next) => updatePref('dutyReminders', next)}
            testID="notif-duty"
          />
          <SettingsToggleRow
            label={copy.notifications.earningsLabel}
            hint={copy.notifications.earningsHint}
            value={notifications.earningsUpdates}
            onValueChange={(next) => updatePref('earningsUpdates', next)}
            testID="notif-earnings"
          />
          <SettingsToggleRow
            label={copy.notifications.soundLabel}
            hint={copy.notifications.soundHint}
            value={notifications.soundEnabled}
            onValueChange={(next) => updatePref('soundEnabled', next)}
            testID="notif-sound"
          />
          <SettingsToggleRow
            label={copy.notifications.vibrationLabel}
            hint={copy.notifications.vibrationHint}
            value={notifications.vibrationEnabled}
            onValueChange={(next) => updatePref('vibrationEnabled', next)}
            testID="notif-vibration"
            showDivider={false}
          />
        </View>

        <View style={styles.systemCard}>
          <Text style={styles.systemTitle}>{copy.notifications.systemTitle}</Text>
          <Text style={styles.systemBody}>{copy.notifications.systemBody}</Text>
          <ActionButton
            label={copy.notifications.openSystem}
            variant="secondary"
            onPress={() => void onOpenSystemSettings()}
            testID="notif-open-system"
          />
        </View>

        <Text style={styles.sectionTitle}>{copy.notifications.recentTitle}</Text>
        <View style={styles.card}>
          {visibleAlerts.length === 0 ? (
            <Text style={styles.empty}>{copy.notifications.recentEmpty}</Text>
          ) : (
            visibleAlerts.map((alert, index) => (
              <View
                key={alert.id}
                style={[
                  styles.alertRow,
                  index < visibleAlerts.length - 1 && styles.alertBorder,
                ]}
                testID={`notif-alert-${alert.id}`}>
                <View style={styles.alertCopy}>
                  <Text style={styles.alertTitle}>{alert.title}</Text>
                  <Text style={styles.alertBody}>{alert.body}</Text>
                </View>
                <Text style={styles.alertTime}>{alert.timeLabel}</Text>
              </View>
            ))
          )}
        </View>

        {hint ? (
          <Text style={styles.hint} testID="notif-hint">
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
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.ink,
    marginTop: space.xs,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    overflow: 'hidden',
  },
  systemCard: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    padding: space.lg,
    gap: space.sm,
  },
  systemTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  systemBody: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  empty: {
    padding: space.lg,
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  alertRow: {
    flexDirection: 'row',
    gap: space.md,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
  },
  alertBorder: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderSubtle,
  },
  alertCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  alertTitle: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  alertBody: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  alertTime: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
  },
  hint: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.onlineTitle,
  },
});
