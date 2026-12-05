import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_500Medium } from '@expo-google-fonts/dm-sans/500Medium';
import { DMSans_600SemiBold } from '@expo-google-fonts/dm-sans/600SemiBold';
import { DMSans_700Bold } from '@expo-google-fonts/dm-sans/700Bold';
import { Inter_800ExtraBold } from '@expo-google-fonts/inter/800ExtraBold';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DriverAuthBootstrap } from '@/components/auth/DriverAuthBootstrap';
import { colors, fonts } from '@/constants/theme';
import { AppSettingsProvider } from '@/context/AppSettingsContext';
import { CodLedgerProvider } from '@/context/CodLedgerContext';
import { DemoDutyProvider } from '@/context/DemoDutyContext';
import { DemoOrdersProvider } from '@/context/DemoOrdersContext';
import { DemoSessionProvider } from '@/context/DemoSessionContext';
import { DriverDrawerProvider } from '@/context/DriverDrawerContext';
import { IncomingOrderAlertProvider } from '@/context/IncomingOrderAlertContext';
import { RegistrationDocumentsProvider } from '@/context/RegistrationDocumentsContext';
import { RegistrationDraftProvider } from '@/context/RegistrationDraftContext';
import { DriverLocationController } from '@/components/realtime/DriverLocationController';
import { DriverPushController } from '@/components/realtime/DriverPushController';

SplashScreen.preventAutoHideAsync();

const navigationTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.primaryInk,
    background: colors.background,
    card: colors.background,
    text: colors.text,
    border: colors.border,
    notification: colors.danger,
  },
};

export default function RootLayout() {
  const [loaded, error] = useFonts({
    [fonts.regular]: DMSans_400Regular,
    [fonts.medium]: DMSans_500Medium,
    [fonts.semibold]: DMSans_600SemiBold,
    [fonts.bold]: DMSans_700Bold,
    [fonts.extrabold]: Inter_800ExtraBold,
  });

  useEffect(() => {
    if (loaded || error) {
      SplashScreen.hideAsync();
    }
  }, [loaded, error]);

  // Always mount session/duty providers so screens never render outside context
  // (including during font load and Fast Refresh remounts).
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider value={navigationTheme}>
          <AppSettingsProvider>
            <DemoSessionProvider>
              <DemoDutyProvider>
                <DriverAuthBootstrap>
                <CodLedgerProvider>
                  <RegistrationDraftProvider>
                  <RegistrationDocumentsProvider>
                    <DemoOrdersProvider>
                      <DriverDrawerProvider>
                        <IncomingOrderAlertProvider>
                          <DriverLocationController />
                          <DriverPushController />
                          {loaded || error ? (
                            <Stack
                              screenOptions={{
                                headerShown: false,
                                contentStyle: { backgroundColor: colors.background },
                                animation: 'slide_from_right',
                                gestureEnabled: true,
                              }}>
                              <Stack.Screen name="index" options={{ animation: 'none' }} />
                              <Stack.Screen name="welcome" options={{ animation: 'fade' }} />
                              <Stack.Screen name="login" options={{ animation: 'slide_from_bottom' }} />
                              <Stack.Screen name="otp" options={{ animation: 'slide_from_right' }} />
                              <Stack.Screen name="basic-details" options={{ animation: 'slide_from_right' }} />
                              <Stack.Screen name="address-details" options={{ animation: 'slide_from_right' }} />
                              <Stack.Screen name="onboarding/documents" options={{ animation: 'slide_from_right' }} />
                              <Stack.Screen name="profile-upload" options={{ animation: 'slide_from_right' }} />
                              <Stack.Screen name="approval/status" options={{ animation: 'fade', gestureEnabled: false }} />
                              <Stack.Screen name="approval/welcome" options={{ animation: 'fade', gestureEnabled: false }} />
                              <Stack.Screen name="duty/check-in" options={{ animation: 'fade', gestureEnabled: false }} />
                              <Stack.Screen name="dashboard" options={{ animation: 'fade', gestureEnabled: false }} />
                              <Stack.Screen name="orders/new" options={{ animation: 'slide_from_right' }} />
                              <Stack.Screen
                                name="orders/request"
                                options={{
                                  animation: 'slide_from_bottom',
                                  gestureEnabled: false,
                                  headerShown: false,
                                }}
                              />
                              <Stack.Screen name="orders/history" options={{ animation: 'slide_from_right' }} />
                              <Stack.Screen name="delivery/active" options={{ animation: 'slide_from_right' }} />
                              <Stack.Screen name="delivery/back-to-store" options={{ animation: 'slide_from_right', gestureEnabled: false }} />
                              <Stack.Screen name="earnings" options={{ animation: 'slide_from_right' }} />
                              <Stack.Screen name="profile" options={{ animation: 'slide_from_right' }} />
                              <Stack.Screen name="vehicle" options={{ animation: 'slide_from_right' }} />
                              <Stack.Screen name="documents" options={{ animation: 'slide_from_right' }} />
                              <Stack.Screen name="attendance" options={{ animation: 'slide_from_right' }} />
                              <Stack.Screen name="payouts" options={{ animation: 'slide_from_right' }} />
                              <Stack.Screen name="support" options={{ animation: 'slide_from_right' }} />
                              <Stack.Screen name="settings" options={{ animation: 'slide_from_right' }} />
                              <Stack.Screen name="faq" options={{ animation: 'slide_from_right' }} />
                              <Stack.Screen name="partner/referral" options={{ animation: 'slide_from_right' }} />
                              <Stack.Screen name="partner/joining-bonus" options={{ animation: 'slide_from_right' }} />
                              <Stack.Screen name="partner/asset-wallet" options={{ animation: 'slide_from_right' }} />
                              <Stack.Screen name="partner/training" options={{ animation: 'slide_from_right' }} />
                              <Stack.Screen name="partner/login-history" options={{ animation: 'slide_from_right' }} />
                              <Stack.Screen name="partner/performance" options={{ animation: 'slide_from_right' }} />
                              <Stack.Screen name="partner/cod-settlement" options={{ animation: 'slide_from_right' }} />
                              <Stack.Screen name="partner/transactions" options={{ animation: 'slide_from_right' }} />
                              <Stack.Screen name="partner/invoice" options={{ animation: 'slide_from_right' }} />
                            </Stack>
                          ) : null}
                        </IncomingOrderAlertProvider>
                      </DriverDrawerProvider>
                    </DemoOrdersProvider>
                  </RegistrationDocumentsProvider>
                  </RegistrationDraftProvider>
                </CodLedgerProvider>
                </DriverAuthBootstrap>
              </DemoDutyProvider>
            </DemoSessionProvider>
          </AppSettingsProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
