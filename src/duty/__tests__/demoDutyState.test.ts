import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CHECK_IN_SLIDE_THRESHOLD } from '../../constants/dutyDemo';
import {
  isOperationalPath,
  resolveAccessRedirect,
  resolvePostAuthDestination,
} from '../../navigation/accessGuard';
import {
  canCheckIn,
  checkInDemoDuty,
  checkOutDemoDuty,
  clearDutyBusy,
  applyLiveDutyCheckedOut,
  createInitialDemoDuty,
  isOperationalAccessAllowed,
  isSlideComplete,
  resetDutyOnSignOut,
  simulateAdminApproval,
  simulateAdminRejection,
  simulateAdminSuspension,
  submitDemoRegistration,
} from '../demoDutyState';

describe('Store duty approval gates', () => {
  it('unregistered driver cannot check in', () => {
    const state = createInitialDemoDuty();
    assert.equal(canCheckIn(state.approvalStatus), false);
    const result = checkInDemoDuty(state, { slideProgress: 1, timeLabel: '9:00 AM' });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.reason, 'not_approved');
  });

  it('pending approval cannot check in', () => {
    const state = submitDemoRegistration(createInitialDemoDuty());
    assert.equal(state.approvalStatus, 'pending_approval');
    const result = checkInDemoDuty(state, { slideProgress: 1, timeLabel: '9:00 AM' });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.reason, 'not_approved');
  });

  it('rejected and suspended cannot check in', () => {
    const pending = submitDemoRegistration(createInitialDemoDuty());
    const rejected = simulateAdminRejection(pending);
    const suspended = simulateAdminSuspension(pending);

    assert.equal(checkInDemoDuty(rejected, { slideProgress: 1, timeLabel: '9:00 AM' }).ok, false);
    assert.equal(checkInDemoDuty(suspended, { slideProgress: 1, timeLabel: '9:00 AM' }).ok, false);
  });
});

describe('Store duty check-in / check-out', () => {
  it('approved but checked-out driver cannot access Dashboard', () => {
    const pending = submitDemoRegistration(createInitialDemoDuty());
    const approved = simulateAdminApproval(pending);
    assert.equal(approved.approvalStatus, 'approved');
    assert.equal(approved.dutyStatus, 'checked_out');
    assert.equal(
      isOperationalAccessAllowed({
        signedIn: true,
        approvalStatus: approved.approvalStatus,
        dutyStatus: approved.dutyStatus,
      }),
      false,
    );
    assert.equal(
      resolveAccessRedirect({
        signedIn: true,
        approvalStatus: 'approved',
        dutyStatus: 'checked_out',
        pathname: '/dashboard',
      }),
      '/duty/check-in',
    );
  });

  it('incomplete slider swipe does not check in', () => {
    const pending = submitDemoRegistration(createInitialDemoDuty());
    const approved = simulateAdminApproval(pending);
    const incomplete = CHECK_IN_SLIDE_THRESHOLD - 0.1;
    assert.equal(isSlideComplete(incomplete), false);
    assert.equal(isSlideComplete(1), true);
    const result = checkInDemoDuty(approved, {
      slideProgress: incomplete,
      timeLabel: '9:00 AM',
    });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.reason, 'incomplete_slide');
    assert.equal(result.next.dutyStatus, 'checked_out');
  });

  it('valid completed slider swipe checks in once', () => {
    const pending = submitDemoRegistration(createInitialDemoDuty());
    let state = simulateAdminApproval(pending);
    const first = checkInDemoDuty(state, { slideProgress: 1, timeLabel: '9:05 AM' });
    assert.equal(first.ok, true);
    if (!first.ok) return;
    assert.equal(first.next.dutyStatus, 'checked_in');
    assert.equal(first.next.checkInTime, '9:05 AM');

    const duplicate = checkInDemoDuty(first.next, { slideProgress: 1, timeLabel: '9:06 AM' });
    assert.equal(duplicate.ok, false);
    if (duplicate.ok) return;
    assert.ok(duplicate.reason === 'already_checked_in' || duplicate.reason === 'busy');

    state = clearDutyBusy(first.next);
    const again = checkInDemoDuty(state, { slideProgress: 1, timeLabel: '9:07 AM' });
    assert.equal(again.ok, false);
    if (again.ok) return;
    assert.equal(again.reason, 'already_checked_in');
  });

  it('checked-in driver can access Dashboard', () => {
    const pending = submitDemoRegistration(createInitialDemoDuty());
    let state = simulateAdminApproval(pending);
    const checkedIn = checkInDemoDuty(state, { slideProgress: 1, timeLabel: '9:10 AM' });
    assert.equal(checkedIn.ok, true);
    if (!checkedIn.ok) return;
    state = clearDutyBusy(checkedIn.next);

    assert.equal(
      isOperationalAccessAllowed({
        signedIn: true,
        approvalStatus: state.approvalStatus,
        dutyStatus: state.dutyStatus,
      }),
      true,
    );
    assert.equal(
      resolveAccessRedirect({
        signedIn: true,
        approvalStatus: 'approved',
        dutyStatus: 'checked_in',
        pathname: '/dashboard',
      }),
      null,
    );
  });
});

describe('Store duty sidebar checkout', () => {
  it('sidebar check out confirmation succeeds when no active delivery', () => {
    const pending = submitDemoRegistration(createInitialDemoDuty());
    let state = simulateAdminApproval(pending);
    const checkedIn = checkInDemoDuty(state, { slideProgress: 1, timeLabel: '10:00 AM' });
    assert.equal(checkedIn.ok, true);
    if (!checkedIn.ok) return;
    state = clearDutyBusy(checkedIn.next);

    const result = checkOutDemoDuty(state, {
      hasActiveDelivery: false,
      timeLabel: '2:00 PM',
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.next.dutyStatus, 'checked_out');
    assert.equal(result.next.checkOutTime, '2:00 PM');
  });

  it('live checkout changes duty without fabricating local timestamps or shift history', () => {
    const pending = submitDemoRegistration(createInitialDemoDuty());
    const approved = simulateAdminApproval(pending);
    const checkedIn = checkInDemoDuty(approved, {
      slideProgress: 1,
      timeLabel: '10:00 AM',
      checkedInAt: '2026-12-07T04:30:00.000Z',
    });
    assert.equal(checkedIn.ok, true);
    if (!checkedIn.ok) return;
    const ready = clearDutyBusy(checkedIn.next);

    const result = checkOutDemoDuty(ready, {
      hasActiveDelivery: false,
      timeLabel: '',
      recordLocalTimes: false,
    });

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.next.dutyStatus, 'checked_out');
    assert.equal(result.next.checkOutTime, null);
    assert.equal(result.next.checkOutAt, null);
    assert.equal(result.next.shiftHistory.length, 0);
  });

  it('confirmed live checkout sets offline without local attendance fields', () => {
    const state = {
      ...createInitialDemoDuty(),
      approvalStatus: 'approved' as const,
      dutyStatus: 'checked_in' as const,
      checkInTime: '10:00 AM',
      checkInAt: '2026-12-07T04:30:00.000Z',
      dutyBusy: true,
    };

    const next = applyLiveDutyCheckedOut(state);

    assert.equal(next.dutyStatus, 'checked_out');
    assert.equal(next.checkInTime, null);
    assert.equal(next.checkInAt, null);
    assert.equal(next.checkOutTime, null);
    assert.equal(next.checkOutAt, null);
    assert.equal(next.dutyBusy, false);
  });

  it('checkout blocked while active delivery unfinished', () => {
    const pending = submitDemoRegistration(createInitialDemoDuty());
    let state = simulateAdminApproval(pending);
    const checkedIn = checkInDemoDuty(state, { slideProgress: 1, timeLabel: '10:00 AM' });
    assert.equal(checkedIn.ok, true);
    if (!checkedIn.ok) return;
    state = clearDutyBusy(checkedIn.next);

    const blocked = checkOutDemoDuty(state, {
      hasActiveDelivery: true,
      timeLabel: '2:00 PM',
    });
    assert.equal(blocked.ok, false);
    if (blocked.ok) return;
    assert.equal(blocked.reason, 'active_delivery');
    assert.equal(blocked.next.dutyStatus, 'checked_in');
  });

  it('checkout locks dashboard and stops new orders eligibility', () => {
    const pending = submitDemoRegistration(createInitialDemoDuty());
    let state = simulateAdminApproval(pending);
    const checkedIn = checkInDemoDuty(state, { slideProgress: 1, timeLabel: '10:00 AM' });
    assert.equal(checkedIn.ok, true);
    if (!checkedIn.ok) return;
    state = clearDutyBusy(checkedIn.next);

    const checkedOut = checkOutDemoDuty(state, {
      hasActiveDelivery: false,
      timeLabel: '3:00 PM',
    });
    assert.equal(checkedOut.ok, true);
    if (!checkedOut.ok) return;
    state = clearDutyBusy(checkedOut.next);

    assert.equal(
      resolveAccessRedirect({
        signedIn: true,
        approvalStatus: 'approved',
        dutyStatus: state.dutyStatus,
        pathname: '/dashboard',
      }),
      '/duty/check-in',
    );
    assert.equal(
      resolveAccessRedirect({
        signedIn: true,
        approvalStatus: 'approved',
        dutyStatus: state.dutyStatus,
        pathname: '/orders/new',
      }),
      '/duty/check-in',
    );
    assert.equal(isOperationalPath('/dashboard'), true);
  });
});

describe('Auth vs approval vs duty', () => {
  it('login/logout does not bypass duty rules', () => {
    const pending = submitDemoRegistration(createInitialDemoDuty());
    let state = simulateAdminApproval(pending);
    const checkedIn = checkInDemoDuty(state, { slideProgress: 1, timeLabel: '11:00 AM' });
    assert.equal(checkedIn.ok, true);
    if (!checkedIn.ok) return;

    state = resetDutyOnSignOut(clearDutyBusy(checkedIn.next));
    assert.equal(state.dutyStatus, 'checked_out');
    assert.equal(state.checkInTime, null);
    // Full wipe — next login must not inherit prior approval.
    assert.equal(state.approvalStatus, 'unregistered');

    assert.equal(
      resolvePostAuthDestination({
        approvalStatus: state.approvalStatus,
        dutyStatus: state.dutyStatus,
      }),
      '/basic-details',
    );
    assert.equal(
      isOperationalAccessAllowed({
        signedIn: true,
        approvalStatus: state.approvalStatus,
        dutyStatus: state.dutyStatus,
      }),
      false,
    );
  });

  it('registration never auto-approves', () => {
    const registered = submitDemoRegistration(createInitialDemoDuty());
    assert.equal(registered.approvalStatus, 'pending_approval');
    assert.notEqual(registered.approvalStatus, 'approved');
  });

  it('does not silently restore a verified shift on reset', () => {
    const pending = submitDemoRegistration(createInitialDemoDuty());
    let state = simulateAdminApproval(pending);
    const checkedIn = checkInDemoDuty(state, { slideProgress: 1, timeLabel: '11:30 AM' });
    assert.equal(checkedIn.ok, true);
    if (!checkedIn.ok) return;
    state = resetDutyOnSignOut(clearDutyBusy(checkedIn.next));
    assert.equal(state.dutyStatus, 'checked_out');
    assert.equal(state.checkInTime, null);
  });
});
