import { Stack } from 'expo-router';

import { colors } from '@/constants/theme';

/** Nested settings stack — hub, notifications, language. */
export default function SettingsLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
        animation: 'slide_from_right',
        gestureEnabled: true,
      }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="notifications" />
      <Stack.Screen name="language" />
    </Stack>
  );
}
