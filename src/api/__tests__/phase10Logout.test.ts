import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { logoutDriverSession } from '../auth/driverAuthClient';
import { setDriverHttpFetch } from '../httpClient';
import { clearAuthHeaderProvider, setAuthHeaderProvider } from '../session/authHeaderProvider';
import {
  addSessionTeardownListener,
  clearSessionTeardownListenersForTests,
  runSessionTeardown,
} from '../session/sessionTeardown';
import { createInitialDemoDuty, resetDutyOnSignOut } from '@/duty/demoDutyState';
import {
  isLocationHeartbeatTimerRunning,
  resetLocationHeartbeatRuntimeForTests,
  startLocationHeartbeatTimer,
  stopLocationHeartbeatTimer,
} from '@/location/locationHeartbeatRuntime';

describe('Phase 10 logout client + teardown', () => {
  afterEach(() => {
    setDriverHttpFetch(null);
    clearAuthHeaderProvider();
    clearSessionTeardownListenersForTests();
    resetLocationHeartbeatRuntimeForTests();
  });

  it('logout POST uses authenticated session and optional refreshToken body', async () => {
    setAuthHeaderProvider(async () => ({ Authorization: 'Bearer access-token' }));
    let seenUrl = '';
    let seenBody: unknown = null;
    let seenAuth: string | null = null;
    setDriverHttpFetch(async (url, init) => {
      seenUrl = String(url);
      seenBody = init?.body ? JSON.parse(String(init.body)) : null;
      seenAuth = new Headers(init?.headers).get('Authorization');
      return new Response(JSON.stringify({ Status: 'Success' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    const result = await logoutDriverSession({ refreshToken: 'refresh-token-value' });
    assert.equal(result.ok, true);
    assert.match(seenUrl, /\/auth\/logout/);
    assert.equal(seenAuth, 'Bearer access-token');
    assert.deepEqual(seenBody, { refreshToken: 'refresh-token-value' });
  });

  it('logout network/auth failure is not treated as success', async () => {
    setAuthHeaderProvider(async () => ({ Authorization: 'Bearer t' }));
    setDriverHttpFetch(async () =>
      new Response(JSON.stringify({ Status: 'Failed', Message: 'expired' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const result = await logoutDriverSession();
    assert.equal(result.ok, false);
  });

  it('teardown listeners run and GPS timer stops', async () => {
    let hits = 0;
    addSessionTeardownListener(() => {
      hits += 1;
    });
    startLocationHeartbeatTimer(60_000, () => undefined);
    assert.equal(isLocationHeartbeatTimerRunning(), true);
    stopLocationHeartbeatTimer();
    await runSessionTeardown();
    assert.equal(hits, 1);
    assert.equal(isLocationHeartbeatTimerRunning(), false);
  });

  it('duty sign-out wipe clears approval for next login', () => {
    const wiped = resetDutyOnSignOut({
      ...createInitialDemoDuty(),
      approvalStatus: 'approved',
      dutyStatus: 'checked_in',
      checkInTime: '10:00 AM',
      checkInAt: '2026-12-01T10:00:00.000Z',
    });
    assert.equal(wiped.approvalStatus, 'unregistered');
    assert.equal(wiped.dutyStatus, 'checked_out');
    assert.equal(wiped.checkInTime, null);
    assert.equal(wiped.shiftHistory.length, 0);
  });
});
