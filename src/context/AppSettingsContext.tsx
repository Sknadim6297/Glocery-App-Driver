import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type Context,
  type ReactNode,
} from 'react';

import {
  DEFAULT_APP_LANGUAGE,
  DEFAULT_NOTIFICATION_PREFERENCES,
  formatTicketTime,
  getLanguageOption,
  type AppLanguageId,
  type NotificationPreferences,
  type SupportTicket,
} from '@/constants/appSettings';
import { getSettingsCopy } from '@/constants/settingsCopy';

type AppSettingsContextValue = {
  language: AppLanguageId;
  languageLabel: string;
  notifications: NotificationPreferences;
  supportTickets: SupportTicket[];
  copy: ReturnType<typeof getSettingsCopy>;
  setLanguage: (language: AppLanguageId) => void;
  setNotificationPref: <K extends keyof NotificationPreferences>(
    key: K,
    value: NotificationPreferences[K],
  ) => void;
  raiseSupportRequest: (topic: string) => SupportTicket;
};

const SETTINGS_CONTEXT_KEY = '__MayapurBazaarDriver_AppSettingsContext';
const globalStore = globalThis as typeof globalThis & {
  [SETTINGS_CONTEXT_KEY]?: Context<AppSettingsContextValue | null>;
};
const AppSettingsContext =
  globalStore[SETTINGS_CONTEXT_KEY] ?? createContext<AppSettingsContextValue | null>(null);
globalStore[SETTINGS_CONTEXT_KEY] = AppSettingsContext;

export function AppSettingsProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<AppLanguageId>(DEFAULT_APP_LANGUAGE);
  const [notifications, setNotifications] = useState<NotificationPreferences>(
    DEFAULT_NOTIFICATION_PREFERENCES,
  );
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);

  const setLanguage = useCallback((next: AppLanguageId) => {
    setLanguageState(next);
  }, []);

  const setNotificationPref = useCallback(
    <K extends keyof NotificationPreferences>(key: K, value: NotificationPreferences[K]) => {
      setNotifications((prev) => ({ ...prev, [key]: value }));
    },
    [],
  );

  const raiseSupportRequest = useCallback((topic: string) => {
    const ticket: SupportTicket = {
      id: `req-${Date.now()}`,
      topic,
      createdAtLabel: formatTicketTime(),
      status: 'noted',
    };
    setSupportTickets((prev) => [ticket, ...prev].slice(0, 8));
    return ticket;
  }, []);

  const value = useMemo<AppSettingsContextValue>(
    () => ({
      language,
      languageLabel: getLanguageOption(language).nativeLabel,
      notifications,
      supportTickets,
      copy: getSettingsCopy(language),
      setLanguage,
      setNotificationPref,
      raiseSupportRequest,
    }),
    [
      language,
      notifications,
      supportTickets,
      setLanguage,
      setNotificationPref,
      raiseSupportRequest,
    ],
  );

  return <AppSettingsContext.Provider value={value}>{children}</AppSettingsContext.Provider>;
}

export function useAppSettings() {
  const ctx = useContext(AppSettingsContext);
  if (!ctx) {
    throw new Error('useAppSettings must be used within AppSettingsProvider');
  }
  return ctx;
}
