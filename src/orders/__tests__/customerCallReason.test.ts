import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DEMO_ORDER_REQUESTS } from '../../constants/dashboardDemo';
import {
  CUSTOMER_CALL_LABELS,
  CUSTOMER_CALL_REASONS,
  canOfferCustomerCall,
  validateCustomerCallNotes,
} from '../customerCall';
import {
  DELIVERY_ISSUE_LABELS,
  DELIVERY_ISSUE_REASONS,
  getIssuePolicy,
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
  countRunningOrders,
  createInitialDemoOrders,
  recordCustomerContactAttempt,
  reportDeliveryIssue,
  retryActiveDelivery,
  startReturnToStore,
} from '../demoOrderState';
import { canRevealCustomerDeliveryDetails } from '../mockDeliveryServices';

function pickedUpState() {
  let state = activateOrderFeedOnCheckIn(createInitialDemoOrders(), {
    includeSeedActive: true,
  });
  assert.ok(state.activeDelivery);
  // Seed starts en_route with pickup already confirmed in fixture path for Phase 10.
  // Walk a fresh COD accept when we need pre-pickup privacy checks.
  return clearBusyOrder(state);
}

function acceptAndPickup(orderIndex = 0) {
  let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
  const orderId = DEMO_ORDER_REQUESTS[orderIndex]!.id;
  const accepted = acceptDemoOrder(state, orderId, true);
  assert.equal(accepted.ok, true);
  if (!accepted.ok) return { state, orderId };
  const walked = advanceToEnRouteWithPickupGates(clearBusyOrder(accepted.next));
  assert.equal(walked.ok, true);
  if (!walked.ok) return { state: accepted.next, orderId };
  return { state: clearBusyOrder(walked.next), orderId };
}

describe('Phase 4 customer call reasons', () => {
  it('exposes the required call reason labels', () => {
    assert.deepEqual([...CUSTOMER_CALL_REASONS], [
      'unable_to_find_location',
      'customer_not_responding',
      'security_not_allowing_entry',
      'delivery_confirmation',
      'other',
    ]);
    assert.equal(
      CUSTOMER_CALL_LABELS.unable_to_find_location,
      'Unable to find customer / delivery location',
    );
    assert.equal(CUSTOMER_CALL_LABELS.other, 'Other reason for this order call');
    assert.ok(CUSTOMER_CALL_LABELS.customer_not_responding.includes('Customer'));
    assert.ok(CUSTOMER_CALL_LABELS.delivery_confirmation.includes('delivery'));
  });

  it('requires a short explanation when Other is selected', () => {
    assert.equal(validateCustomerCallNotes('delivery_confirmation', '').ok, true);
    assert.equal(validateCustomerCallNotes('other', 'short').ok, false);
    assert.equal(validateCustomerCallNotes('other', 'Need gate code help').ok, true);
  });

  it('allows call recording after Accept (details unlocked)', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    const accepted = acceptDemoOrder(state, orderId, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    state = clearBusyOrder(accepted.next);
    const delivery = state.runningById[orderId]!;
    assert.equal(canRevealCustomerDeliveryDetails(delivery), true);
    assert.equal(canOfferCustomerCall(delivery), true);

    const recorded = recordCustomerContactAttempt(state, {
      orderId,
      reason: 'delivery_confirmation',
    });
    assert.equal(recorded.ok, true);
  });

  it('blocks call recording before Accept (no running delivery)', () => {
    const state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    assert.equal(state.runningById[orderId], undefined);

    const blocked = recordCustomerContactAttempt(state, {
      orderId,
      reason: 'delivery_confirmation',
    });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) {
      assert.equal(blocked.reason, 'empty');
    }
  });

  it('records call reason only for the explicit order after pickup', () => {
    const first = acceptAndPickup(0);
    const secondId = DEMO_ORDER_REQUESTS[1]!.id;
    const secondAccept = acceptDemoOrder(first.state, secondId, true);
    assert.equal(secondAccept.ok, true);
    if (!secondAccept.ok) return;
    const secondWalk = advanceToEnRouteWithPickupGates(clearBusyOrder(secondAccept.next));
    assert.equal(secondWalk.ok, true);
    if (!secondWalk.ok) return;
    let state = clearBusyOrder(secondWalk.next);
    assert.equal(countRunningOrders(state), 2);

    const recorded = recordCustomerContactAttempt(state, {
      orderId: first.orderId,
      reason: 'customer_not_responding',
      now: 1_000,
    });
    assert.equal(recorded.ok, true);
    if (!recorded.ok) return;
    state = recorded.next;

    assert.equal(state.runningById[first.orderId]?.contactAttempts, 1);
    assert.equal(state.runningById[first.orderId]?.contactHistory?.[0]?.reason, 'customer_not_responding');
    assert.equal(state.runningById[secondId]?.contactAttempts ?? 0, 0);
    assert.equal((state.runningById[secondId]?.contactHistory ?? []).length, 0);
  });

  it('rejects Other without notes and prevents rapid duplicate submissions', () => {
    const { state: base, orderId } = acceptAndPickup(0);
    const missing = recordCustomerContactAttempt(base, {
      orderId,
      reason: 'other',
      notes: 'brief',
    });
    assert.equal(missing.ok, false);
    if (!missing.ok) assert.equal(missing.reason, 'notes_required');

    const first = recordCustomerContactAttempt(base, {
      orderId,
      reason: 'security_not_allowing_entry',
      now: 5_000,
    });
    assert.equal(first.ok, true);
    if (!first.ok) return;

    const dup = recordCustomerContactAttempt(first.next, {
      orderId,
      reason: 'security_not_allowing_entry',
      now: 5_500,
    });
    assert.equal(dup.ok, false);
    if (!dup.ok) assert.equal(dup.reason, 'duplicate');

    const later = recordCustomerContactAttempt(first.next, {
      orderId,
      reason: 'security_not_allowing_entry',
      now: 7_000,
    });
    assert.equal(later.ok, true);
    if (!later.ok) return;
    assert.equal(later.attempts, 2);
  });

  it('rejects stale / wrong orderId without mutating another order', () => {
    const { state, orderId } = acceptAndPickup(0);
    const before = state.runningById[orderId]!;
    const stale = recordCustomerContactAttempt(state, {
      orderId: 'missing-order',
      reason: 'delivery_confirmation',
    });
    assert.equal(stale.ok, false);
    if (!stale.ok) assert.equal(stale.reason, 'wrong_order');
    assert.deepEqual(stale.next.runningById[orderId], before);
  });
});

describe('Phase 4 undelivered + retry/return isolation', () => {
  it('keeps undelivered reason codes and adds security/access', () => {
    assert.ok(DELIVERY_ISSUE_REASONS.includes('security_access'));
    assert.equal(DELIVERY_ISSUE_LABELS.incorrect_address, 'Incorrect address');
    assert.equal(DELIVERY_ISSUE_LABELS.security_access, 'Security/access issue');
    assert.equal(getIssuePolicy('security_access').retryEligible, true);
    // Preserved legacy codes still exist
    assert.ok(DELIVERY_ISSUE_REASONS.includes('customer_cancellation'));
    assert.ok(DELIVERY_ISSUE_REASONS.includes('store_package_issue'));
  });

  it('reports undelivered without removing the order; retry keeps it running', () => {
    let state = pickedUpState();
    const orderId = state.activeDelivery!.id;
    const reported = reportDeliveryIssue(state, {
      orderId,
      reason: 'unable_to_contact',
    });
    assert.equal(reported.ok, true);
    if (!reported.ok) return;
    assert.ok(reported.next.runningById[orderId]);
    assert.equal(reported.next.history.filter((h) => h.id === orderId).length, 0);

    const retried = retryActiveDelivery(reported.next, orderId);
    assert.equal(retried.ok, true);
    if (!retried.ok) return;
    assert.ok(retried.next.runningById[orderId]);
    assert.equal(retried.next.runningById[orderId]?.retryCount, 1);
  });

  it('keeps return-pending order running and removes only that order on handover', () => {
    const first = acceptAndPickup(0);
    const secondId = DEMO_ORDER_REQUESTS[1]!.id;
    const secondAccept = acceptDemoOrder(first.state, secondId, true);
    assert.equal(secondAccept.ok, true);
    if (!secondAccept.ok) return;
    const secondWalk = advanceToEnRouteWithPickupGates(clearBusyOrder(secondAccept.next));
    assert.equal(secondWalk.ok, true);
    if (!secondWalk.ok) return;
    let state = clearBusyOrder(secondWalk.next);

    state = reportDeliveryIssue(state, {
      orderId: first.orderId,
      reason: 'customer_refused',
    }).next;
    const started = startReturnToStore(state, first.orderId);
    assert.equal(started.ok, true);
    if (!started.ok) return;
    state = clearBusyOrder(started.next);
    assert.ok(state.runningById[first.orderId]?.returnFlow);
    assert.ok(state.runningById[secondId]);
    assert.equal(countRunningOrders(state), 2);

    // return_initiated → returning_to_store → arrived_at_store (handover completes from arrived)
    state = clearBusyOrder(advanceReturnStage(state, first.orderId).next);
    state = clearBusyOrder(advanceReturnStage(state, first.orderId).next);
    assert.equal(state.runningById[first.orderId]?.returnFlow?.stage, 'arrived_at_store');

    const done = completeReturnToStore(state, '4:10 PM', {
      orderId: first.orderId,
      handoverConfirmed: true,
    });
    assert.equal(done.ok, true);
    if (!done.ok) return;
    assert.equal(done.next.runningById[first.orderId], undefined);
    assert.ok(done.next.runningById[secondId]);
    assert.equal(done.historyEntry.status, 'returned');
    assert.equal(done.historyEntry.status === 'completed', false);
  });

  it('does not create successful COD collection on return', () => {
    const { state: base, orderId } = acceptAndPickup(1);
    assert.equal(base.runningById[orderId]?.payment, 'COD');
    let state = reportDeliveryIssue(base, {
      orderId,
      reason: 'customer_refused',
      codCashRecorded: true,
    }).next;
    assert.equal(state.runningById[orderId]?.codReconciliationNeeded, true);

    state = clearBusyOrder(startReturnToStore(state, orderId).next);
    state = clearBusyOrder(advanceReturnStage(state, orderId).next);
    state = clearBusyOrder(advanceReturnStage(state, orderId).next);
    assert.equal(state.runningById[orderId]?.returnFlow?.stage, 'arrived_at_store');
    const done = completeReturnToStore(state, '5:00 PM', {
      orderId,
      handoverConfirmed: true,
    });
    assert.equal(done.ok, true);
    if (!done.ok) return;
    assert.ok(done.codDiscrepancyEvent);
    assert.equal(done.historyEntry.status, 'returned');
  });

  it('still completes prepaid without Delivery OTP after retry', async () => {
    let state = pickedUpState();
    const orderId = state.activeDelivery!.id;
    state = reportDeliveryIssue(state, {
      orderId,
      reason: 'customer_unavailable',
    }).next;
    state = retryActiveDelivery(state, orderId).next;
    const ready = advanceToCustomerHandoffReady(state, orderId);
    assert.equal(ready.ok, true);
    if (!ready.ok) return;
    const done = completeActiveDelivery(ready.next, '3:55 PM', {
      orderId,
      proofPhotoVerified: true,
    });
    assert.equal(done.ok, true);
    if (!done.ok) return;
    assert.equal(done.historyEntry.status, 'completed');
  });
});
