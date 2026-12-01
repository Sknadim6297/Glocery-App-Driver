import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { sanitizeForDriverApiLog } from '../logging';

describe('sanitizeForDriverApiLog', () => {
  it('redacts token and otp fields', () => {
    const sanitized = sanitizeForDriverApiLog({
      accessToken: 'secret-token-value',
      refreshToken: 'refresh-secret',
      otp: '123456',
      Authorization: 'Bearer abc',
      mobile: '9876543210',
      ok: true,
    }) as Record<string, unknown>;

    assert.equal(sanitized.accessToken, '[redacted]');
    assert.equal(sanitized.refreshToken, '[redacted]');
    assert.equal(sanitized.otp, '[redacted]');
    assert.equal(sanitized.Authorization, '[redacted]');
    assert.equal(sanitized.ok, true);
    assert.equal(typeof sanitized.mobile, 'string');
    assert.notEqual(sanitized.mobile, '9876543210');
  });
});
