import { Redirect, usePathname } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { DriverScreenHeader } from '@/components/driver/DriverScreenHeader';
import { DriverSidebar } from '@/components/sidebar/DriverSidebar';
import { colors } from '@/constants/theme';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoSession } from '@/context/DemoSessionContext';
import { resolveAccessRedirect } from '@/navigation/accessGuard';

type DriverScreenLayoutProps = {
  title: string;
  subtitle?: string;
  children: ReactNode;
  showNotifications?: boolean;
  headerRight?: ReactNode;
};

/**
 * Authenticated shell: session + approval + duty access gate, header, drawer.
 */
export function DriverScreenLayout({
  title,
  subtitle,
  children,
  showNotifications = false,
  headerRight,
}: DriverScreenLayoutProps) {
  const pathname = usePathname();
  const { session } = useDemoSession();
  const { approvalStatus, dutyStatus } = useDemoDuty();

  if (!session.signedIn) {
    return <Redirect href="/welcome" />;
  }

  const redirectTo = resolveAccessRedirect({
    signedIn: true,
    approvalStatus,
    dutyStatus,
    pathname,
  });
  if (redirectTo) {
    return <Redirect href={redirectTo as '/duty/check-in'} />;
  }

  return (
    <View style={styles.screen} testID="driver-screen-layout">
      <DriverScreenHeader
        title={title}
        subtitle={subtitle}
        showNotifications={showNotifications}
        right={headerRight}
      />
      <View style={styles.body}>{children}</View>
      <DriverSidebar />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  body: {
    flex: 1,
  },
});
