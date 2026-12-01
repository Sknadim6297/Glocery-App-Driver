import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { colors } from '@/constants/theme';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoSession } from '@/context/DemoSessionContext';
import { resolvePostAuthDestination } from '@/navigation/accessGuard';

/**
 * Entry redirect — duty-aware.
 * Signed-in drivers land on approval / check-in / dashboard based on gate state.
 * Waits for live auth cold-start restore before deciding welcome vs destination.
 */
export default function Index() {
  const { session, sessionReady } = useDemoSession();
  const { approvalStatus, dutyStatus } = useDemoDuty();

  if (!sessionReady) {
    return (
      <View
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}
        accessibilityLabel="Restoring session">
        <ActivityIndicator color={colors.primaryInk} />
      </View>
    );
  }

  if (!session.signedIn) {
    return <Redirect href="/welcome" />;
  }

  const dest = resolvePostAuthDestination({ approvalStatus, dutyStatus });
  return <Redirect href={dest as '/duty/check-in'} />;
}
