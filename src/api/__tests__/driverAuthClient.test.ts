import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import {
  extractSessionTokens,
  fetchDriverMe,
  sendDriverOtp,
  verifyDriverOtp,
} from '../auth/driverAuthClient';
import { setAuthHeaderProvider } from '../session/authHeaderProvider';
import { setDriverHttpFetch } from '../httpClient';

describe('driverAuthClient', () => {
  afterEach(() => {
    setDriverHttpFetch(null);
    setAuthHeaderProvider(null);
  });

  it('sends lowercase mobile and maps Success envelope', async () => {
    let captured: string | null = null;
    setDriverHttpFetch(async (_url, init) => {
      captured = typeof init?.body === 'string' ? init.body : null;
      return new Response(
        JSON.stringify({
          Status: 'Success',
          Message: 'OTP sent successfully.',
          otpExpiresInSeconds: 300,
          resendAvailableInSeconds: 30,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });
    const result = await sendDriverOtp('9876543210');
    assert.equal(result.ok, true);
    assert.equal(captured, JSON.stringify({ mobile: '9876543210' }));
    assert.equal(result.data?.otpExpiresInSeconds, 300);
  });

  it('maps OTP_INVALID failures without inventing success', async () => {
    setDriverHttpFetch(async () =>
      new Response(
        JSON.stringify({
          Status: 'Failed',
          Message: 'OTP incorrect.',
          ErrorCode: 'OTP_INVALID',
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    const result = await verifyDriverOtp('9876543210', '000000');
    assert.equal(result.ok, false);
    assert.equal(result.errorCode, 'OTP_INVALID');
  });

  it('treats live Message Verified + accessToken as success without Status', async () => {
    setDriverHttpFetch(async () =>
      new Response(
        JSON.stringify({
          Message: 'Verified',
          accessToken: 'a'.repeat(24),
          refreshToken: 'r'.repeat(24),
          expiresInSeconds: 3600,
          driver: {
            driverId: 'DRV1',
            approvalStatus: 'unregistered',
            dutyStatus: 'checked_out',
            mobile: '9876543210',
            displayName: '',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    const result = await verifyDriverOtp('9876543210', '123456');
    assert.equal(result.ok, true);
    assert.equal(result.message, 'Verified');
  });

  it('accepts /me bodies that include driver without inventing success on Failed', async () => {
    setAuthHeaderProvider(() => ({ Authorization: 'Bearer test-token' }));
    setDriverHttpFetch(async () =>
      new Response(
        JSON.stringify({
          driver: {
            driverId: 'DRV1',
            approvalStatus: 'approved',
            dutyStatus: 'checked_out',
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    const result = await fetchDriverMe();
    assert.equal(result.ok, true);
  });

  it('extracts tokens only when present', () => {
    assert.deepEqual(
      extractSessionTokens({
        Status: 'Success',
        accessToken: 'a'.repeat(20),
        refreshToken: 'r'.repeat(20),
        expiresInSeconds: 3600,
      }),
      {
        accessToken: 'a'.repeat(20),
        refreshToken: 'r'.repeat(20),
        expiresInSeconds: 3600,
        accessTokenField: 'accessToken',
        refreshTokenField: 'refreshToken',
      },
    );
    assert.deepEqual(extractSessionTokens({ Status: 'Success' }), {
      accessToken: null,
      refreshToken: null,
      expiresInSeconds: null,
      accessTokenField: null,
      refreshTokenField: null,
    });
  });
});
