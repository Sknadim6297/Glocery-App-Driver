import { router } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';

import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { LogoutConfirmation } from '@/components/driver/LogoutConfirmation';
import { ProfilePanel } from '@/components/screens/ProfilePanel';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoOrders } from '@/context/DemoOrdersContext';
import { useDemoSession } from '@/context/DemoSessionContext';
import { space } from '@/constants/theme';
import { useState } from 'react';

/** My Profile — authenticated partner profile. */
export default function ProfileScreen() {
  const { session, signOut } = useDemoSession();
  const { resetDutySession } = useDemoDuty();
  const { onDutyCheckOut, runningCount } = useDemoOrders();
  const [logoutVisible, setLogoutVisible] = useState(false);

  return (
    <DriverScreenLayout title="My Profile">
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}>
        <ProfilePanel
          phone={session.signedIn ? session.phone : undefined}
          onLogout={() => setLogoutVisible(true)}
        />
      </ScrollView>
      <LogoutConfirmation
        visible={logoutVisible}
        blockedByRunningOrders={runningCount > 0}
        runningCount={runningCount}
        onCancel={() => setLogoutVisible(false)}
        onConfirm={() => {
          if (runningCount > 0) return;
          setLogoutVisible(false);
          resetDutySession();
          onDutyCheckOut();
          signOut();
          router.replace('/welcome');
        }}
      />
    </DriverScreenLayout>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: space.lg,
    paddingBottom: space.xxl,
  },
});
