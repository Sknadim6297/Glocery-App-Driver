import { useEffect, useRef, type ReactNode } from 'react';

import { fetchDriverMe } from '@/api/auth/driverAuthClient';
import {
  inferApprovalStatus,
  inferDutyStatus,
  mapDriverMeProfile,
} from '@/api/auth/driverProfile';
import { captureContractShape } from '@/api/auth/saveContractShape';
import {
  armDriverTokenRefreshGate,
  configureDriverAuthHeaderProvider,
} from '@/api/auth/sessionBootstrap';
import { isLiveDriverAuthEnabled } from '@/api/mode';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoSession } from '@/context/DemoSessionContext';

/**
 * Cold-start session restore — runs once per JS runtime while a token exists.
 * Does not auto-submit registration. Does not re-fetch /me on callback identity churn.
 */
export function DriverAuthBootstrap({ children }: { children: ReactNode }) {
  const { markSessionReady, signInLiveVerified } = useDemoSession();
  const { applyLiveProfileStatuses } = useDemoDuty();
  const ranRef = useRef(false);

  useEffect(() => {
    if (ranRef.current) return;
    ranRef.current = true;
    let cancelled = false;

    async function restore() {
      if (!isLiveDriverAuthEnabled()) {
        if (!cancelled) markSessionReady();
        return;
      }

      const hasToken = await configureDriverAuthHeaderProvider();
      if (!hasToken) {
        if (!cancelled) markSessionReady();
        return;
      }

      await armDriverTokenRefreshGate(true);
      const me = await fetchDriverMe();
      if (cancelled) return;

      captureContractShape({
        endpoint: 'GET /api/driver/v1/me',
        httpStatus: me.status,
        success: me.ok,
        body: me.body,
        notes: ['cold-start restore'],
      });

      if (me.ok) {
        const profile = mapDriverMeProfile(me.body);
        applyLiveProfileStatuses({
          approvalStatus: inferApprovalStatus(profile),
          dutyStatus: inferDutyStatus(profile),
        });
        signInLiveVerified(profile.mobile ?? '');
        if (
          typeof __DEV__ !== 'undefined' &&
          __DEV__ &&
          process.env.EXPO_PUBLIC_DOC_UPLOAD_PROBE === '1'
        ) {
          const { runRegistrationDocumentUploadProbeOnce } = await import(
            '@/api/auth/registrationDocumentUploadProbe'
          );
          void runRegistrationDocumentUploadProbeOnce();
        }
      } else {
        signInLiveVerified('');
      }
      markSessionReady();
    }

    void restore();
    return () => {
      cancelled = true;
    };
    // Intentionally once-per-mount: callback identities must not re-trigger /me.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <>{children}</>;
}
