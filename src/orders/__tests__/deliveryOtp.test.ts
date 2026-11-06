import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  DELIVERY_OTP_LENGTH,
  DELIVERY_OTP_TTL_MS,
  LOCAL_DELIVERY_OTP_CODE,
  issueDeliveryOtp,
  normalizeDeliveryOtpInput,
  verifyDeliveryOtp,
} from '../deliveryOtp';
import { DEMO_OTP_CODE } from '../../constants/preview';

describe('deliveryOtp', () => {
  it('uses a 6-digit code independent from login OTP', () => {
    assert.equal(DELIVERY_OTP_LENGTH, 6);
    assert.equal(LOCAL_DELIVERY_OTP_CODE.length, 6);
    assert.notEqual(LOCAL_DELIVERY_OTP_CODE, DEMO_OTP_CODE);
  });

  it('accepts the correct code for the same order', () => {
    const session = issueDeliveryOtp({ orderId: 'ACR1', now: 1_000 });
    const result = verifyDeliveryOtp({
      session,
      orderId: 'ACR1',
      code: LOCAL_DELIVERY_OTP_CODE,
      now: 1_000,
    });
    assert.equal(result.ok, true);
    if (result.ok) assert.equal(result.session.consumed, true);
  });

  it('rejects empty, incomplete, and incorrect codes', () => {
    const session = issueDeliveryOtp({ orderId: 'ACR1', now: 1_000 });
    assert.equal(
      verifyDeliveryOtp({ session, orderId: 'ACR1', code: '', now: 1_000 }).ok,
      false,
    );
    assert.equal(
      verifyDeliveryOtp({ session, orderId: 'ACR1', code: '12', now: 1_000 }).ok,
      false,
    );
    const wrong = verifyDeliveryOtp({
      session,
      orderId: 'ACR1',
      code: '000000',
      now: 1_000,
    });
    assert.equal(wrong.ok, false);
    if (!wrong.ok) assert.equal(wrong.reason, 'incorrect');
  });

  it('rejects expired codes', () => {
    const session = issueDeliveryOtp({
      orderId: 'ACR1',
      now: 1_000,
      ttlMs: DELIVERY_OTP_TTL_MS,
    });
    const expired = verifyDeliveryOtp({
      session,
      orderId: 'ACR1',
      code: LOCAL_DELIVERY_OTP_CODE,
      now: 1_000 + DELIVERY_OTP_TTL_MS + 1,
    });
    assert.equal(expired.ok, false);
    if (!expired.ok) assert.equal(expired.reason, 'expired');
  });

  it('rejects OTP bound to another order', () => {
    const session = issueDeliveryOtp({ orderId: 'ACR1', now: 1_000 });
    const wrongOrder = verifyDeliveryOtp({
      session,
      orderId: 'ACR2',
      code: LOCAL_DELIVERY_OTP_CODE,
      now: 1_000,
    });
    assert.equal(wrongOrder.ok, false);
    if (!wrongOrder.ok) assert.equal(wrongOrder.reason, 'wrong_order');
  });

  it('prevents duplicate verification of a consumed session', () => {
    let session = issueDeliveryOtp({ orderId: 'ACR1', now: 1_000 });
    const first = verifyDeliveryOtp({
      session,
      orderId: 'ACR1',
      code: LOCAL_DELIVERY_OTP_CODE,
      now: 1_000,
    });
    assert.equal(first.ok, true);
    if (!first.ok) return;
    session = first.session;
    const second = verifyDeliveryOtp({
      session,
      orderId: 'ACR1',
      code: LOCAL_DELIVERY_OTP_CODE,
      now: 1_000,
    });
    assert.equal(second.ok, false);
    if (!second.ok) assert.equal(second.reason, 'already_consumed');
  });

  it('normalizes numeric input', () => {
    assert.equal(normalizeDeliveryOtpInput('48a29-15x'), '482915');
  });
});
