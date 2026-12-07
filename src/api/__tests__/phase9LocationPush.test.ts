import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import {
  postLocationHeartbeat,
  registerDevicePushToken,
} from '../auth/locationDevicesClient';
import { setDriverHttpFetch } from '../httpClient';
import { clearAuthHeaderProvider, setAuthHeaderProvider } from '../session/authHeaderProvider';
import {
  buildHeartbeatBody,
  isLocationHeartbeatEligible,
  isValidGpsFix,
  shouldSkipHeartbeatSend,
} from '@/location/locationHeartbeatLogic';
import {
  resetLocationHeartbeatRuntimeForTests,
  startLocationHeartbeatTimer,
  stopLocationHeartbeatTimer,
  isLocationHeartbeatTimerRunning,
} from '@/location/locationHeartbeatRuntime';
import {
  mapPushPlatform,
  parseIncomingOrderPushData,
  shouldRegisterPushToken,
} from '@/notifications/pushNotificationLogic';

describe('Phase 9 location / push clients', () => {
  afterEach(() => {
    setDriverHttpFetch(null);
    clearAuthHeaderProvider();
    resetLocationHeartbeatRuntimeForTests();
  });

  it('heartbeat POST sends PROPOSED body and rejects Failed', async () => {
    setAuthHeaderProvider(async () => ({ Authorization: 'Bearer t' }));
    let seenUrl = '';
    let seenBody: unknown = null;
    setDriverHttpFetch(async (url, init) => {
      seenUrl = String(url);
      seenBody = init?.body ? JSON.parse(String(init.body)) : null;
      return new Response(JSON.stringify({ Status: 'Failed', Message: 'off_duty' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    const result = await postLocationHeartbeat({
      lat: 23.43,
      lng: 88.39,
      accuracyMeters: 8,
      recordedAt: '2026-12-01T10:00:00.000Z',
      orderId: 'ORD-1',
    });
    assert.equal(result.ok, false);
    assert.match(seenUrl, /\/location\/heartbeat/);
    assert.deepEqual(seenBody, {
      lat: 23.43,
      lng: 88.39,
      recordedAt: '2026-12-01T10:00:00.000Z',
      accuracyMeters: 8,
      orderId: 'ORD-1',
    });
  });

  it('push-token POST sends PROPOSED body and requires Success', async () => {
    setAuthHeaderProvider(async () => ({ Authorization: 'Bearer t' }));
    let seenBody: unknown = null;
    setDriverHttpFetch(async (_url, init) => {
      seenBody = init?.body ? JSON.parse(String(init.body)) : null;
      return new Response(JSON.stringify({ Status: 'Success' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    const result = await registerDevicePushToken({
      platform: 'android',
      token: 'ExponentPushToken[real-token]',
      deviceId: 'Pixel',
    });
    assert.equal(result.ok, true);
    assert.deepEqual(seenBody, {
      platform: 'android',
      token: 'ExponentPushToken[real-token]',
      deviceId: 'Pixel',
    });
  });

  it('does not treat Failed push registration as success', async () => {
    setAuthHeaderProvider(async () => ({ Authorization: 'Bearer t' }));
    setDriverHttpFetch(async () =>
      new Response(JSON.stringify({ Status: 'Failed' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const result = await registerDevicePushToken({
      platform: 'ios',
      token: 'ExponentPushToken[x]',
    });
    assert.equal(result.ok, false);
  });
});

describe('Phase 9 location / push helpers', () => {
  afterEach(() => {
    resetLocationHeartbeatRuntimeForTests();
  });

  it('gates heartbeat eligibility and validates GPS without fabricating', () => {
    assert.equal(
      isLocationHeartbeatEligible({
        isCheckedIn: true,
        approvalOk: true,
        liveApiEnabled: true,
      }),
      true,
    );
    assert.equal(
      isLocationHeartbeatEligible({
        isCheckedIn: true,
        approvalOk: true,
        liveApiEnabled: false,
      }),
      false,
    );
    assert.equal(isValidGpsFix({ lat: 0, lng: 0, recordedAtMs: 1 }), false);
    assert.equal(isValidGpsFix({ lat: 23.4, lng: 88.3, recordedAtMs: 1 }), true);
    const body = buildHeartbeatBody(
      { lat: 23.4, lng: 88.3, accuracyMeters: 5, recordedAtMs: Date.parse('2026-12-01T10:00:00Z') },
      'ORD-9',
    );
    assert.equal(body.orderId, 'ORD-9');
    assert.equal(body.lat, 23.4);
  });

  it('skips near-duplicate heartbeats and prevents duplicate timers', () => {
    const a = { lat: 23.4, lng: 88.3, recordedAtMs: 1 };
    const b = { lat: 23.40001, lng: 88.30001, recordedAtMs: 2 };
    assert.equal(shouldSkipHeartbeatSend(a, b), true);
    assert.equal(shouldSkipHeartbeatSend(null, b), false);

    let ticks = 0;
    assert.equal(startLocationHeartbeatTimer(60_000, () => {
      ticks += 1;
    }), true);
    assert.equal(isLocationHeartbeatTimerRunning(), true);
    assert.equal(startLocationHeartbeatTimer(60_000, () => {
      ticks += 1;
    }), false);
    stopLocationHeartbeatTimer();
    assert.equal(isLocationHeartbeatTimerRunning(), false);
    assert.equal(ticks, 0);
  });

  it('parses incoming order push data and token change rules', () => {
    assert.deepEqual(parseIncomingOrderPushData({ type: 'incoming_order', orderId: 'A1' }), {
      orderId: 'A1',
      assignmentId: null,
      assignmentVersion: null,
      isIncomingOrderHint: true,
    });
    assert.deepEqual(parseIncomingOrderPushData({ AssignmentId: 'ASN-1' }), {
      orderId: null,
      assignmentId: 'ASN-1',
      assignmentVersion: null,
      isIncomingOrderHint: true,
    });
    assert.deepEqual(parseIncomingOrderPushData({ hello: 'world' }), {
      orderId: null,
      assignmentId: null,
      assignmentVersion: null,
      isIncomingOrderHint: false,
    });
    assert.equal(mapPushPlatform('android'), 'android');
    assert.equal(mapPushPlatform('windows'), null);
    assert.equal(shouldRegisterPushToken(null, 'tok'), true);
    assert.equal(shouldRegisterPushToken('tok', 'tok'), false);
    assert.equal(shouldRegisterPushToken('tok', ''), false);
  });
});
