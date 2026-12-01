import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  isDriverSuccessStatus,
  isDriverVerifyOtpSuccess,
  readDriverErrorCode,
  readDriverMessage,
} from '../driverEnvelope';

describe('driverEnvelope', () => {
  it('reads confirmed Status/Message/ErrorCode fields', () => {
    const body = {
      Status: 'Failed',
      Message: 'OTP incorrect.',
      ErrorCode: 'OTP_INVALID',
    };
    assert.equal(isDriverSuccessStatus(body), false);
    assert.equal(readDriverMessage(body), 'OTP incorrect.');
    assert.equal(readDriverErrorCode(body), 'OTP_INVALID');
  });

  it('treats Status Success as success', () => {
    assert.equal(
      isDriverSuccessStatus({
        Status: 'Success',
        Message: 'OTP sent successfully.',
        otpExpiresInSeconds: 300,
      }),
      true,
    );
  });

  it('accepts verify-otp Verified + accessToken without Status', () => {
    assert.equal(
      isDriverVerifyOtpSuccess(
        {
          Message: 'Verified',
          accessToken: 'x'.repeat(20),
          refreshToken: 'y'.repeat(20),
        },
        true,
      ),
      true,
    );
    assert.equal(isDriverVerifyOtpSuccess({ Message: 'Verified' }, true), false);
    assert.equal(
      isDriverVerifyOtpSuccess(
        { Status: 'Failed', Message: 'OTP incorrect.', accessToken: 'x'.repeat(20) },
        true,
      ),
      false,
    );
  });
});
