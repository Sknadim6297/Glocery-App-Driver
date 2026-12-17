import { useEffect, useRef } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

import { postLocationHeartbeat } from '@/api/auth/locationDevicesClient';
import { captureContractShape } from '@/api/auth/saveContractShape';
import { isLiveDriverAuthEnabled } from '@/api/mode';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoOrders } from '@/context/DemoOrdersContext';
import { useDemoSession } from '@/context/DemoSessionContext';
import {
  buildHeartbeatBody,
  isLocationHeartbeatEligible,
  LOCATION_HEARTBEAT_INTERVAL_MS,
  shouldSkipHeartbeatSend,
  type GpsFix,
} from '@/location/locationHeartbeatLogic';
import {
  isLocationHeartbeatInFlight,
  setLocationHeartbeatInFlight,
  startLocationHeartbeatTimer,
  stopLocationHeartbeatTimer,
} from '@/location/locationHeartbeatRuntime';
import { readDeviceGpsFix } from '@/location/readDeviceGpsFix';

/**
 * Foreground GPS heartbeats while on duty (live + approved).
 * Stops on check-out / logout. Never posts fabricated coordinates.
 */
export function DriverLocationController() {
  const { session } = useDemoSession();
  const { isCheckedIn, approvalStatus } = useDemoDuty();
  const { busyOrderId } = useDemoOrders();
  const lastSentRef = useRef<GpsFix | null>(null);
  const busyOrderRef = useRef(busyOrderId);
  const eligibleRef = useRef(false);

  const liveApi = isLiveDriverAuthEnabled();
  const eligible = isLocationHeartbeatEligible({
    isCheckedIn: isCheckedIn && session.signedIn,
    approvalOk: approvalStatus === 'approved',
    liveApiEnabled: liveApi,
  });

  useEffect(() => {
    busyOrderRef.current = busyOrderId;
    eligibleRef.current = eligible;
  }, [busyOrderId, eligible]);

  useEffect(() => {
    let cancelled = false;

    async function sendOnce() {
      if (!eligibleRef.current) return;
      if (isLocationHeartbeatInFlight()) return;
      setLocationHeartbeatInFlight(true);
      try {
        const gps = await readDeviceGpsFix();
        if (!gps.ok || cancelled || !eligibleRef.current) return;
        if (shouldSkipHeartbeatSend(lastSentRef.current, gps.fix)) return;

        const body = buildHeartbeatBody(gps.fix, busyOrderRef.current);
        const result = await postLocationHeartbeat(body);
        captureContractShape({
          endpoint: 'POST /api/driver/v1/location/heartbeat',
          httpStatus: result.status,
          success: result.ok,
          body: result.body,
          notes: [
            'PROPOSED heartbeat body',
            body.orderId ? `orderId=${body.orderId}` : 'orderId=omit',
          ],
        });
        if (result.ok) {
          lastSentRef.current = gps.fix;
        }
      } catch {
        // Permission / GPS / network failure — do not fabricate a success ping.
      } finally {
        setLocationHeartbeatInFlight(false);
      }
    }

    if (!eligible) {
      stopLocationHeartbeatTimer();
      lastSentRef.current = null;
      return;
    }

    void sendOnce();
    startLocationHeartbeatTimer(LOCATION_HEARTBEAT_INTERVAL_MS, () => {
      void sendOnce();
    });

    const onAppState = (state: AppStateStatus) => {
      if (state === 'active' && eligibleRef.current) {
        void sendOnce();
      }
    };
    const sub = AppState.addEventListener('change', onAppState);

    return () => {
      cancelled = true;
      sub.remove();
      stopLocationHeartbeatTimer();
    };
  }, [eligible]);

  return null;
}
