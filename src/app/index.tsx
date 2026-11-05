import { Redirect } from 'expo-router';

import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoSession } from '@/context/DemoSessionContext';
import { resolvePostAuthDestination } from '@/navigation/accessGuard';

/**
 * Entry redirect — duty-aware.
 * Signed-in drivers land on approval / check-in / dashboard based on gate state.
 */
export default function Index() {
  const { session } = useDemoSession();
  const { approvalStatus, dutyStatus } = useDemoDuty();

  if (!session.signedIn) {
    return <Redirect href="/welcome" />;
  }

  const dest = resolvePostAuthDestination({ approvalStatus, dutyStatus });
  return <Redirect href={dest as '/duty/check-in'} />;
}
