import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  DEMO_ORDER_REQUESTS,
  DEMO_SEED_ACTIVE_DELIVERY,
} from '../../constants/dashboardDemo';
import {
  DELIVERY_ISSUE_LABELS,
  DELIVERY_ISSUE_REASONS,
  getIssuePolicy,
  getReturnProgressIndex,
  isRetryEligible,
  isReturnRequired,
  validateIssueNotes,
} from '../failedDelivery';
import {
  acceptDemoOrder,
  activateOrderFeedOnCheckIn,
  advanceReturnStage,
  advanceToCustomerHandoffReady,
  advanceToEnRouteWithPickupGates,
  clearBusyOrder,
  completeActiveDelivery,
  completeReturnToStore,
  countCompletedDeliveries,
  countFailedOrReturned,
  createInitialDemoOrders,
  escalateDeliveryIssue,
  hasActiveDelivery,
  recordCustomerContactAttempt,
  reportDeliveryIssue,
  requiresReturnResolution,
  retryActiveDelivery,
  startReturnToStore,
} from '../demoOrderState';
import {
  checkInDemoDuty,
  checkOutDemoDuty,
  clearDutyBusy,
  createInitialDemoDuty,
  simulateAdminApproval,
  submitDemoRegistration,
} from '../../duty/demoDutyState';

function enRouteState() {
  let state = activateOrderFeedOnCheckIn(createInitialDemoOrders(), {
    includeSeedActive: true,
  });
  assert.equal(state.activeDelivery?.stage, 'en_route');
  return clearBusyOrder(state);
}

function enRouteCodState() {
  let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
  const codId = DEMO_ORDER_REQUESTS[1]!.id;
  const accepted = acceptDemoOrder(state, codId, true);
  assert.equal(accepted.ok, true);
  if (!accepted.ok) return state;
  const walked = advanceToEnRouteWithPickupGates(clearBusyOrder(accepted.next));
  assert.equal(walked.ok, true);
  if (!walked.ok) return state;
  state = walked.next;
  assert.equal(state.activeDelivery?.stage, 'en_route');
  assert.equal(state.activeDelivery?.payment, 'COD');
  return state;
}

describe('Phase 10 issue reporting', () => {
  it('exposes brief issue and return labels', () => {
    assert.equal(DELIVERY_ISSUE_LABELS.incorrect_address, 'Incorrect address');
    assert.equal(DELIVERY_ISSUE_LABELS.security_access, 'Security/access issue');
    assert.equal(getReturnProgressIndex('return_initiated'), 1);
    assert.equal(getReturnProgressIndex('handover_pending'), 4);
  });

  it('reports each issue category without completing delivery', () => {
    for (const reason of DELIVERY_ISSUE_REASONS) {
      let state = enRouteState();
      const orderId = state.activeDelivery!.id;
      const notes = getIssuePolicy(reason).notesRequired
        ? 'Detailed issue note for testing.'
        : '';
      const reported = reportDeliveryIssue(state, { orderId, reason, notes });
      assert.equal(reported.ok, true, reason);
      if (!reported.ok) continue;
      assert.equal(hasActiveDelivery(reported.next), true);
      assert.equal(reported.next.activeDelivery?.issue?.reason, reason);
      assert.equal(reported.next.activeDelivery?.stage, 'en_route');
      assert.equal(
        reported.next.history.filter((h) => h.id === orderId && h.source === 'session').length,
        0,
      );
    }
  });

  it('rejects empty notes when required and blocks duplicate submissions', () => {
    const state = enRouteState();
    const orderId = state.activeDelivery!.id;
    const missingNotes = reportDeliveryIssue(state, {
      orderId,
      reason: 'damaged_items',
      notes: 'short',
    });
    assert.equal(missingNotes.ok, false);
    if (!missingNotes.ok) assert.equal(missingNotes.reason, 'notes_required');

    const notesOk = validateIssueNotes('damaged_items', 'Package crushed at dropoff.');
    assert.equal(notesOk.ok, true);

    const first = reportDeliveryIssue(state, {
      orderId,
      reason: 'damaged_items',
      notes: 'Package crushed at dropoff.',
    });
    assert.equal(first.ok, true);
    if (!first.ok) return;
    const dup = reportDeliveryIssue(first.next, {
      orderId,
      reason: 'missing_items',
      notes: 'Another issue attempt.',
    });
    assert.equal(dup.ok, false);
    if (!dup.ok) assert.equal(dup.reason, 'duplicate');
  });
});

describe('Phase 10 retry flows', () => {
  it('allows retry for unavailable / incorrect address and rejects invalid retries', () => {
    let state = enRouteState();
    const orderId = state.activeDelivery!.id;
    const reported = reportDeliveryIssue(state, {
      orderId,
      reason: 'customer_unavailable',
    });
    assert.equal(reported.ok, true);
    if (!reported.ok) return;
    state = reported.next;

    const firstRetry = retryActiveDelivery(state, orderId);
    assert.equal(firstRetry.ok, true);
    if (!firstRetry.ok) return;
    assert.equal(firstRetry.next.activeDelivery?.retryCount, 1);
    assert.equal(firstRetry.next.activeDelivery?.stage, 'en_route');
    state = firstRetry.next;

    const second = retryActiveDelivery(state, orderId);
    assert.equal(second.ok, true);
    if (!second.ok) return;
    state = second.next;
    assert.equal(state.activeDelivery?.retryCount, 2);
    assert.equal(isRetryEligible(state.activeDelivery!.issue!, 2), false);
    assert.equal(isReturnRequired(state.activeDelivery!.issue!, 2), true);

    const third = retryActiveDelivery(state, orderId);
    assert.equal(third.ok, false);
    if (!third.ok) assert.equal(third.reason, 'max_retries');
  });

  it('rejects retry for return-required reasons', () => {
    let state = enRouteState();
    const orderId = state.activeDelivery!.id;
    const reported = reportDeliveryIssue(state, {
      orderId,
      reason: 'customer_refused',
    });
    assert.equal(reported.ok, true);
    if (!reported.ok) return;
    const retry = retryActiveDelivery(reported.next, orderId);
    assert.equal(retry.ok, false);
    if (!retry.ok) assert.equal(retry.reason, 'not_eligible');
  });
});

describe('Phase 10 return-to-store', () => {
  it('walks return stages and requires store handover before clearing active', () => {
    let state = enRouteState();
    const orderId = state.activeDelivery!.id;
    const reported = reportDeliveryIssue(state, {
      orderId,
      reason: 'customer_refused',
    });
    assert.equal(reported.ok, true);
    if (!reported.ok) return;
    state = reported.next;

    const started = startReturnToStore(state, orderId);
    assert.equal(started.ok, true);
    if (!started.ok) return;
    state = clearBusyOrder(started.next);
    assert.equal(state.activeDelivery?.returnFlow?.stage, 'return_initiated');
    assert.equal(requiresReturnResolution(state.activeDelivery), true);

    const earlyComplete = completeReturnToStore(state, '4:00 PM', {
      orderId,
      handoverConfirmed: true,
    });
    assert.equal(earlyComplete.ok, false);

    const toReturning = advanceReturnStage(state, orderId);
    assert.equal(toReturning.ok, true);
    if (!toReturning.ok) return;
    state = clearBusyOrder(toReturning.next);
    assert.equal(state.activeDelivery?.returnFlow?.stage, 'returning_to_store');

    const toArrived = advanceReturnStage(state, orderId);
    assert.equal(toArrived.ok, true);
    if (!toArrived.ok) return;
    state = clearBusyOrder(toArrived.next);
    assert.equal(state.activeDelivery?.returnFlow?.stage, 'arrived_at_store');

    const skipHandover = completeReturnToStore(state, '4:10 PM', {
      orderId,
      handoverConfirmed: false,
    });
    assert.equal(skipHandover.ok, false);
    if (!skipHandover.ok) assert.equal(skipHandover.reason, 'handover_required');
    assert.equal(hasActiveDelivery(skipHandover.next), true);

    const done = completeReturnToStore(state, '4:12 PM', {
      orderId,
      handoverConfirmed: true,
    });
    assert.equal(done.ok, true);
    if (!done.ok) return;
    assert.equal(hasActiveDelivery(done.next), false);
    assert.equal(done.historyEntry.status, 'returned');
    assert.equal(done.historyEntry.earningsCredited, false);
    assert.equal(done.historyEntry.issueReason, 'Customer refused delivery');
    assert.equal(done.historyEntry.destination, DEMO_SEED_ACTIVE_DELIVERY.dropoff);
    assert.equal(countFailedOrReturned(done.next) >= 1, true);
  });

  it('rejects invalid return transitions and wrong-order actions', () => {
    let state = enRouteState();
    const orderId = state.activeDelivery!.id;
    const reported = reportDeliveryIssue(state, {
      orderId,
      reason: 'damaged_items',
      notes: 'Bottles broken in transit bag.',
    });
    assert.equal(reported.ok, true);
    if (!reported.ok) return;
    state = reported.next;

    const wrongStart = startReturnToStore(state, 'OTHER');
    assert.equal(wrongStart.ok, false);
    if (!wrongStart.ok) assert.equal(wrongStart.reason, 'wrong_order');

    const started = startReturnToStore(state, orderId);
    assert.equal(started.ok, true);
    if (!started.ok) return;
    state = clearBusyOrder(started.next);

    const again = startReturnToStore(state, orderId);
    assert.equal(again.ok, false);
    if (!again.ok) assert.equal(again.reason, 'already_returning');

    const badAdvance = advanceReturnStage(state, 'OTHER');
    assert.equal(badAdvance.ok, false);
  });
});

describe('Phase 10 checkout + finance + completion guards', () => {
  it('blocks check out while return/active delivery is unresolved', () => {
    let orders = enRouteState();
    const orderId = orders.activeDelivery!.id;
    const reported = reportDeliveryIssue(orders, {
      orderId,
      reason: 'missing_items',
      notes: 'Two SKUs missing from bag.',
    });
    assert.equal(reported.ok, true);
    if (!reported.ok) return;
    orders = reported.next;
    const started = startReturnToStore(orders, orderId);
    assert.equal(started.ok, true);
    if (!started.ok) return;

    let duty = simulateAdminApproval(submitDemoRegistration(createInitialDemoDuty()));
    const checkedIn = checkInDemoDuty(duty, {
      timeLabel: '9:00 AM',
      slideProgress: 1,
    });
    assert.equal(checkedIn.ok, true);
    if (!checkedIn.ok) return;
    duty = clearDutyBusy(checkedIn.next);

    const blocked = checkOutDemoDuty(duty, {
      hasActiveDelivery: hasActiveDelivery(started.next),
      timeLabel: '6:00 PM',
    });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.reason, 'active_delivery');
  });

  it('excludes failed/returned from completed counts and preserves COD safety', () => {
    let state = enRouteCodState();
    const orderId = state.activeDelivery!.id;
    const beforeCompleted = countCompletedDeliveries(state);

    const reported = reportDeliveryIssue(state, {
      orderId,
      reason: 'customer_refused',
      codCashRecorded: true,
    });
    assert.equal(reported.ok, true);
    if (!reported.ok) return;
    state = reported.next;
    assert.equal(state.activeDelivery?.codReconciliationNeeded, true);

    const started = startReturnToStore(state, orderId);
    assert.equal(started.ok, true);
    if (!started.ok) return;
    state = clearBusyOrder(started.next);
    state = clearBusyOrder(advanceReturnStage(state, orderId).next);
    state = clearBusyOrder(advanceReturnStage(state, orderId).next);

    const done = completeReturnToStore(state, '5:00 PM', {
      orderId,
      handoverConfirmed: true,
    });
    assert.equal(done.ok, true);
    if (!done.ok) return;
    assert.equal(countCompletedDeliveries(done.next), beforeCompleted);
    assert.equal(done.historyEntry.earningsCredited, false);
    assert.equal(done.historyEntry.codReconciliationNeeded, true);
    assert.notEqual(done.historyEntry.status, 'completed');
  });

  it('failed/return paths cannot mark Delivered while return is required', () => {
    let state = enRouteState();
    const orderId = state.activeDelivery!.id;

    const tooEarly = completeActiveDelivery(state, '3:00 PM');
    assert.equal(tooEarly.ok, false);
    if (!tooEarly.ok) assert.equal(tooEarly.reason, 'not_en_route');

    const ready = advanceToCustomerHandoffReady(state, orderId);
    assert.equal(ready.ok, true);
    if (!ready.ok) return;
    state = ready.next;

    const reported = reportDeliveryIssue(state, {
      orderId,
      reason: 'customer_refused',
    });
    assert.equal(reported.ok, true);
    if (!reported.ok) return;
    state = reported.next;

    const blockedByReturn = completeActiveDelivery(state, '3:01 PM', {
      proofPhotoVerified: true,
    });
    assert.equal(blockedByReturn.ok, false);
    if (!blockedByReturn.ok) assert.equal(blockedByReturn.reason, 'return_required');

    const started = startReturnToStore(state, orderId);
    assert.equal(started.ok, true);
    if (!started.ok) return;
    state = clearBusyOrder(started.next);

    const duringReturn = completeActiveDelivery(state, '3:02 PM', {
      proofPhotoVerified: true,
    });
    assert.equal(duringReturn.ok, false);
    if (!duringReturn.ok) assert.equal(duringReturn.reason, 'return_in_progress');
  });

  it('keeps Active Delivery and History in sync after return', () => {
    let state = enRouteState();
    const orderId = state.activeDelivery!.id;
    state = reportDeliveryIssue(state, {
      orderId,
      reason: 'store_package_issue',
      notes: 'Seal broken at pickup handoff.',
    }).next;
    state = clearBusyOrder(startReturnToStore(state, orderId).next);
    state = clearBusyOrder(advanceReturnStage(state, orderId).next);
    state = clearBusyOrder(advanceReturnStage(state, orderId).next);
    const done = completeReturnToStore(state, '5:30 PM', {
      orderId,
      handoverConfirmed: true,
    });
    assert.equal(done.ok, true);
    if (!done.ok) return;
    assert.equal(done.next.activeDelivery, null);
    const entry = done.next.history.find((h) => h.id === orderId);
    assert.ok(entry);
    assert.equal(entry?.status, 'returned');
    assert.equal(entry?.source, 'session');
  });

  it('records contact attempts and escalation without fake call success', () => {
    let state = enRouteState();
    const orderId = state.activeDelivery!.id;
    state = reportDeliveryIssue(state, {
      orderId,
      reason: 'incorrect_address',
    }).next;

    const contact = recordCustomerContactAttempt(state, {
      orderId,
      reason: 'delivery_confirmation',
    });
    assert.equal(contact.ok, true);
    if (!contact.ok) return;
    assert.equal(contact.attempts, 1);
    assert.equal(contact.next.activeDelivery?.contactHistory?.[0]?.reason, 'delivery_confirmation');
    state = contact.next;

    const escalated = escalateDeliveryIssue(state, orderId);
    assert.equal(escalated.ok, true);
    if (!escalated.ok) return;
    assert.equal(escalated.next.activeDelivery?.issue?.escalated, true);
    assert.equal(hasActiveDelivery(escalated.next), true);
  });

  it('still completes prepaid delivery when issue is retry-eligible and not returning', () => {
    let state = enRouteState();
    const orderId = state.activeDelivery!.id;
    state = reportDeliveryIssue(state, {
      orderId,
      reason: 'customer_unavailable',
    }).next;
    state = retryActiveDelivery(state, orderId).next;

    const ready = advanceToCustomerHandoffReady(state, orderId);
    assert.equal(ready.ok, true);
    if (!ready.ok) return;
    state = ready.next;

    const done = completeActiveDelivery(state, '3:40 PM', {
      proofPhotoVerified: true,
    });
    assert.equal(done.ok, true);
    if (!done.ok) return;
    assert.equal(done.historyEntry.status, 'completed');
    assert.equal(done.historyEntry.earningsCredited, true);
    assert.equal(hasActiveDelivery(done.next), false);
  });
});
