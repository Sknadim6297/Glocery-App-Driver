import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  isDriverOrderAcceptSuccess,
  isDriverOrderAlreadyAccepted,
  isDriverOrderRejectSuccess,
  isDriverDutyCheckInSuccess,
  isDriverDutyCheckOutSuccess,
  isDriverRegistrationSaveSuccess,
  isDriverRegistrationSubmitSuccess,
  isDriverSuccessStatus,
  isDriverVerifyOtpSuccess,
  isRegistrationStatusSubmitted,
  readDriverErrorCode,
  readDriverMessage,
  readDutyStatusFromBody,
  readRegistrationSaveStatuses,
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

  it('accepts live registration save body without Status Success', () => {
    const body = {
      approvalStatus: 'pending',
      registrationStatus: 'draft',
    };
    assert.equal(isDriverSuccessStatus(body), false);
    assert.equal(isDriverRegistrationSaveSuccess(body, true), true);
    assert.equal(isDriverRegistrationSaveSuccess(body, false), false);
    assert.deepEqual(readRegistrationSaveStatuses(body), {
      approvalStatus: 'pending',
      registrationStatus: 'draft',
    });
    assert.equal(
      isDriverRegistrationSaveSuccess(
        { Status: 'Failed', Message: 'Required registration fields are missing.' },
        true,
      ),
      false,
    );
  });

  it('accepts submit only when registrationStatus is submitted', () => {
    assert.equal(
      isDriverRegistrationSubmitSuccess(
        { approvalStatus: 'pending', registrationStatus: 'draft' },
        true,
      ),
      false,
    );
    assert.equal(
      isDriverRegistrationSubmitSuccess(
        { approvalStatus: 'pending', registrationStatus: 'submitted' },
        true,
      ),
      true,
    );
    assert.equal(
      isDriverRegistrationSubmitSuccess(
        { approvalStatus: 'pending', registrationStatus: 'submitted' },
        false,
      ),
      false,
    );
    assert.equal(isRegistrationStatusSubmitted('submitted'), true);
    assert.equal(isRegistrationStatusSubmitted('draft'), false);
  });

  it('accepts live duty check-in body without Status (exact contract)', () => {
    const body = { dutyStatus: 'checked_in' };
    assert.equal(isDriverSuccessStatus(body), false);
    assert.equal(isDriverDutyCheckInSuccess(body, true), true);
    assert.equal(isDriverDutyCheckInSuccess(body, false), false);
    assert.equal(readDutyStatusFromBody(body), 'checked_in');
    assert.equal(isDriverDutyCheckInSuccess({ Status: 'Success' }, true), true);
    assert.equal(
      isDriverDutyCheckInSuccess({ Status: 'Success', dutyStatus: 'checked_out' }, true),
      false,
    );
    assert.equal(isDriverDutyCheckInSuccess({}, true), false);
    assert.equal(
      isDriverDutyCheckInSuccess({ Status: 'Failed', dutyStatus: 'checked_in' }, true),
      false,
    );
  });

  it('accepts live duty check-out body without Status', () => {
    const body = { dutyStatus: 'checked_out' };
    assert.equal(isDriverDutyCheckOutSuccess(body, true), true);
    assert.equal(isDriverDutyCheckOutSuccess(body, false), false);
    assert.equal(isDriverDutyCheckOutSuccess({ dutyStatus: 'checked_in' }, true), false);
    assert.equal(
      isDriverDutyCheckOutSuccess({ Status: 'Success', dutyStatus: 'checked_in' }, true),
      false,
    );
    assert.equal(
      isDriverDutyCheckOutSuccess({ Status: 'Failed', dutyStatus: 'checked_out' }, true),
      false,
    );
  });

  it('accepts live order-accept sparse bodies without Status Success', () => {
    assert.equal(isDriverSuccessStatus({ Message: 'Accepted' }), false);
    assert.equal(isDriverOrderAcceptSuccess({ Message: 'Accepted' }, true), true);
    assert.equal(
      isDriverOrderAcceptSuccess({ order: { stage: 'arrived_pickup', orderId: 'A1' } }, true),
      true,
    );
    assert.equal(isDriverOrderAcceptSuccess({ Status: 'Success', Message: 'Accepted' }, true), true);
    assert.equal(isDriverOrderAcceptSuccess({ Status: 'Accepted' }, true), true);
    assert.equal(isDriverOrderAcceptSuccess({ OrderStatus: 'ACCEPTED' }, true), true);
    assert.equal(isDriverOrderAcceptSuccess({}, true), false);
    assert.equal(isDriverOrderAcceptSuccess({ OrderStatus: 'CONFIRMED' }, true), false);
    assert.equal(
      isDriverOrderAcceptSuccess({ Status: 'Failed', Message: 'Accepted' }, true),
      false,
    );
  });

  it('reconciles already-accepted without treating ORDER_TAKEN as ours', () => {
    assert.equal(
      isDriverOrderAlreadyAccepted(
        { Status: 'Failed', Message: 'Already accepted', ErrorCode: 'ALREADY_ACCEPTED' },
        409,
      ),
      true,
    );
    assert.equal(
      isDriverOrderAlreadyAccepted(
        { Status: 'Failed', Message: 'Taken by another driver', ErrorCode: 'ORDER_TAKEN' },
        409,
      ),
      false,
    );
  });

  it('accepts live order-reject sparse bodies', () => {
    assert.equal(isDriverOrderRejectSuccess({ Message: 'Rejected' }, true), true);
    assert.equal(isDriverOrderRejectSuccess({ Status: 'Success' }, true), true);
    assert.equal(isDriverOrderRejectSuccess({}, true), false);
  });
});
