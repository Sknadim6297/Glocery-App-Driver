import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { resolveAccessRedirect } from '../accessGuard';
import { createInitialDemoDuty, submitDemoRegistration } from '@/duty/demoDutyState';

describe('registration submit redirect race', () => {
  it('bounces approval/status to basic-details while still unregistered', () => {
    // Documents the pre-fix guard behavior that caused the bug when
    // router.replace('/approval/status') ran before pending_approval flushed.
    assert.equal(
      resolveAccessRedirect({
        signedIn: true,
        approvalStatus: 'unregistered',
        dutyStatus: 'checked_out',
        pathname: '/approval/status',
      }),
      '/basic-details',
    );
  });

  it('allows approval/status after submitDemoRegistration sets pending_approval', () => {
    const pending = submitDemoRegistration(createInitialDemoDuty());
    assert.equal(pending.approvalStatus, 'pending_approval');
    assert.equal(
      resolveAccessRedirect({
        signedIn: true,
        approvalStatus: pending.approvalStatus,
        dutyStatus: pending.dutyStatus,
        pathname: '/approval/status',
      }),
      null,
    );
  });

  it('does not send pending drivers back to registration onboarding', () => {
    assert.equal(
      resolveAccessRedirect({
        signedIn: true,
        approvalStatus: 'pending_approval',
        dutyStatus: 'checked_out',
        pathname: '/basic-details',
      }),
      '/approval/status',
    );
  });
});
