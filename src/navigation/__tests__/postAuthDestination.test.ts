import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { resolvePostAuthDestination } from '../accessGuard';

describe('resolvePostAuthDestination (live auth routing)', () => {
  it('sends unregistered drivers to basic-details registration', () => {
    assert.equal(
      resolvePostAuthDestination({
        approvalStatus: 'unregistered',
        dutyStatus: 'checked_out',
      }),
      '/basic-details',
    );
  });

  it('resumes documents when registration complete but documents incomplete', () => {
    assert.equal(
      resolvePostAuthDestination({
        approvalStatus: 'unregistered',
        dutyStatus: 'checked_out',
        registrationComplete: true,
        documentsComplete: false,
      }),
      '/onboarding/documents',
    );
  });

  it('routes pending/rejected/suspended to approval status', () => {
    assert.equal(
      resolvePostAuthDestination({
        approvalStatus: 'pending_approval',
        dutyStatus: 'checked_out',
      }),
      '/approval/status',
    );
    assert.equal(
      resolvePostAuthDestination({
        approvalStatus: 'rejected',
        dutyStatus: 'checked_out',
      }),
      '/approval/status',
    );
    assert.equal(
      resolvePostAuthDestination({
        approvalStatus: 'suspended',
        dutyStatus: 'checked_out',
      }),
      '/approval/status',
    );
  });

  it('routes approved drivers to welcome or Waiting for Orders by duty', () => {
    assert.equal(
      resolvePostAuthDestination({
        approvalStatus: 'approved',
        dutyStatus: 'checked_out',
      }),
      '/approval/welcome',
    );
    assert.equal(
      resolvePostAuthDestination({
        approvalStatus: 'approved',
        dutyStatus: 'checked_in',
      }),
      '/orders/new',
    );
  });
});
