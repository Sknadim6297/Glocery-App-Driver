/**
 * Local app preferences for Settings — notifications, language, and partner guidelines.
 */

export type AppLanguageId = 'en' | 'hi' | 'bn';

export type NotificationPreferences = {
  /** Incoming new-order alerts while checked in. */
  newOrders: boolean;
  /** Duty / check-in reminders. */
  dutyReminders: boolean;
  /** Earnings and payout tips. */
  earningsUpdates: boolean;
  /** Play chime with incoming order alerts. */
  soundEnabled: boolean;
  /** Vibrate with incoming order alerts. */
  vibrationEnabled: boolean;
};

export type AppLanguageOption = {
  id: AppLanguageId;
  label: string;
  nativeLabel: string;
  description: string;
};

export type PartnerGuideline = {
  id: string;
  title: string;
  body: string;
};

export type SupportTicket = {
  id: string;
  topic: string;
  createdAtLabel: string;
  status: 'noted';
};

export type RecentAlert = {
  id: string;
  kind: 'new_order' | 'duty' | 'earnings';
  title: string;
  body: string;
  timeLabel: string;
};

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  newOrders: true,
  dutyReminders: true,
  earningsUpdates: true,
  soundEnabled: true,
  vibrationEnabled: true,
};

export const APP_LANGUAGE_OPTIONS: readonly AppLanguageOption[] = [
  {
    id: 'en',
    label: 'English',
    nativeLabel: 'English',
    description: 'Default partner app language',
  },
  {
    id: 'hi',
    label: 'Hindi',
    nativeLabel: 'हिन्दी',
    description: 'हिन्दी में मेनू और सहायता',
  },
  {
    id: 'bn',
    label: 'Bengali',
    nativeLabel: 'বাংলা',
    description: 'বাংলায় মেনু ও সহায়তা',
  },
] as const;

export const DEFAULT_APP_LANGUAGE: AppLanguageId = 'en';

export function getLanguageOption(id: AppLanguageId): AppLanguageOption {
  return APP_LANGUAGE_OPTIONS.find((item) => item.id === id) ?? APP_LANGUAGE_OPTIONS[0];
}

export function formatTicketTime(date = new Date()): string {
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const suffix = hours >= 12 ? 'PM' : 'AM';
  const hour12 = hours % 12 || 12;
  return `Today · ${hour12}:${minutes} ${suffix}`;
}
