import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet } from 'react-native';

import { fetchDriverMe } from '@/api/auth/driverAuthClient';
import {
  inferApprovalStatus,
  inferDutyStatus,
  mapDriverMeProfile,
  type DriverProfileSnapshot,
} from '@/api/auth/driverProfile';
import { isLiveDriverAuthEnabled } from '@/api/mode';
import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { LogoutConfirmation } from '@/components/driver/LogoutConfirmation';
import { ProfilePanel } from '@/components/screens/ProfilePanel';
import { colors, space } from '@/constants/theme';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoOrders } from '@/context/DemoOrdersContext';
import { useDemoSession } from '@/context/DemoSessionContext';

/** My Profile — authenticated partner details from GET /me. */
export default function ProfileScreen() {
  const { session, signOut } = useDemoSession();
  const { runningCount } = useDemoOrders();
  const { applyLiveProfileStatuses } = useDemoDuty();
  const liveAuth = isLiveDriverAuthEnabled();
  const [logoutVisible, setLogoutVisible] = useState(false);
  const [profile, setProfile] = useState<DriverProfileSnapshot | null>(null);
  const [loading, setLoading] = useState(liveAuth);
  const [error, setError] = useState<string | null>(null);

  const loadProfile = useCallback(async () => {
    if (!liveAuth) {
      setLoading(false);
      setError(null);
      setProfile(null);
      return;
    }
    setLoading(true);
    setError(null);
    const me = await fetchDriverMe();
    if (!me.ok) {
      setError(me.message ?? 'Unable to load profile.');
      setLoading(false);
      return;
    }
    const next = mapDriverMeProfile(me.body);
    setProfile(next);
    applyLiveProfileStatuses({
      approvalStatus: inferApprovalStatus(next),
      dutyStatus: inferDutyStatus(next),
    });
    setLoading(false);
  }, [applyLiveProfileStatuses, liveAuth]);

  useFocusEffect(
    useCallback(() => {
      void loadProfile();
      return undefined;
    }, [loadProfile]),
  );

  return (
    <DriverScreenLayout title="My Profile">
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          liveAuth ? (
            <RefreshControl
              refreshing={loading}
              onRefresh={() => {
                void loadProfile();
              }}
              tintColor={colors.primaryInk}
            />
          ) : undefined
        }>
        <ProfilePanel
          profile={profile}
          loading={loading}
          error={
            error ??
            (!liveAuth
              ? 'Live profile requires authenticated GET /me. Demo mode shows session mobile only.'
              : null)
          }
          phoneFallback={session.signedIn ? session.phone : null}
          onRefresh={
            liveAuth
              ? () => {
                  void loadProfile();
                }
              : undefined
          }
          onEditPhoto={() => {
            router.push('/profile/edit');
          }}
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
          void (async () => {
            await signOut();
            router.replace('/login');
          })();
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
