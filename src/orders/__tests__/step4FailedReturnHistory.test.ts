import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DEMO_ORDER_REQUESTS } from '../../constants/dashboardDemo';
import {
  blocksCheckoutForDelivery,
  DELIVERY_ISSUE_LABELS,
  getIssuePolicy,
  isRetryEligible,
  isReturnRequired,
} from '../failedDelivery';
import {
  acceptDemoOrder,
  activateOrderFeedOnCheckIn,
  advanceReturnStage,
  advanceToCustomerHandoffReady,
  clearBusyOrder,
  completeActiveDelivery,
  completeReturnToStore,
  countCompletedDeliveries,
  countFailedOrReturned,
  countRunningOrders,
  createInitialDemoOrders,
  reportDeliveryIssue,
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

function withCheckedInFeed() {
  return activateOrderFeedOnCheckIn(createInitialDemoOrders());
}

function acceptRunning(state: ReturnType<typeof createInitialDemoOrders>, orderId: string) {
  const accepted = acceptDemoOrder(state, orderId, true);
  assert.equal(accepted.ok, true);
  if (!accepted.ok) throw new Error(`accept ${orderId} failed`);
  return clearBusyOrder(accepted.next);
}

describe('Step 4 failed delivery / return / history', () => {
  it('supports unable_to_contact (retry) and customer_refused (return)', () => {
    assert.equal(DELIVERY_ISSUE_LABELS.unable_to_contact, 'Unable to contact customer');
    assert.equal(DELIVERY_ISSUE_LABELS.customer_refused, 'Customer refused delivery');

    const contact = getIssuePolicy('unable_to_contact');
    assert.equal(contact.retryEligible, true);
    assert.equal(contact.returnRequired, false);

    const refused = getIssuePolicy('customer_refused');
    assert.equal(refused.retryEligible, false);
    assert.equal(refused.returnRequired, true);

    let state = withCheckedInFeed();
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    state = acceptRunning(state, orderId);
    state = clearBusyOrder(advanceToCustomerHandoffReady(state, orderId).next);

    const reported = reportDeliveryIssue(state, {
      orderId,
      reason: 'unable_to_contact',
    });
    assert.equal(reported.ok, true);
    if (!reported.ok) return;
    assert.equal(countRunningOrders(reported.next), 1);
    assert.equal(reported.next.runningById[orderId]?.issue?.status, 'retry_eligible');
  });

  it('retry keeps order running and preserves pickup/piece/proof', () => {
    let state = withCheckedInFeed();
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    state = acceptRunning(state, orderId);
    state = clearBusyOrder(advanceToCustomerHandoffReady(state, orderId).next);

    assert.equal(state.runningById[orderId]?.previewPickupVerified, true);
    assert.equal(state.runningById[orderId]?.pieceReviewConfirmed, true);
    assert.equal(state.runningById[orderId]?.proofPhotoConfirmed, true);

    state = reportDeliveryIssue(state, {
      orderId,
      reason: 'customer_unavailable',
    }).next;

    const retried = retryActiveDelivery(state, orderId);
    assert.equal(retried.ok, true);
    if (!retried.ok) return;
    state = retried.next;
    const delivery = state.runningById[orderId]!;
    assert.equal(countRunningOrders(state), 1);
    assert.equal(delivery.stage, 'en_route');
    assert.equal(delivery.previewPickupVerified, true);
    assert.equal(delivery.pieceReviewConfirmed, true);
    assert.equal(delivery.proofPhotoConfirmed, true);
    assert.equal(isRetryEligible(delivery.issue!, delivery.retryCount ?? 0), true);

    // After retry, driver can re-arrive and complete without a delivery OTP.
    state = clearBusyOrder(advanceToCustomerHandoffReady(state, orderId).next);
    const done = completeActiveDelivery(state, '1:00 PM', {
      orderId,
      proofPhotoVerified: true,
    });
    assert.equal(done.ok, true);
  });

  it('return pending keeps the order; confirmed return removes only that order with returned history', () => {
    let state = withCheckedInFeed();
    const a = DEMO_ORDER_REQUESTS[0]!.id;
    const b = DEMO_ORDER_REQUESTS[1]!.id;
    state = acceptRunning(state, a);
    state = acceptRunning(state, b);
    state = clearBusyOrder(advanceToCustomerHandoffReady(state, a).next);

    state = reportDeliveryIssue(state, {
      orderId: a,
      reason: 'customer_refused',
    }).next;
    const started = startReturnToStore(state, a);
    assert.equal(started.ok, true);
    if (!started.ok) return;
    state = clearBusyOrder(started.next);
    assert.equal(countRunningOrders(state), 2);
    assert.ok(state.runningById[a]?.returnFlow);
    assert.ok(state.runningById[b]);

    state = clearBusyOrder(advanceReturnStage(state, a).next);
    state = clearBusyOrder(advanceReturnStage(state, a).next);
    assert.equal(state.runningById[a]?.returnFlow?.stage, 'arrived_at_store');

    const beforeCompleted = countCompletedDeliveries(state);
    const beforeFailed = countFailedOrReturned(state);
    const done = completeReturnToStore(state, '2:15 PM', {
      orderId: a,
      handoverConfirmed: true,
    });
    assert.equal(done.ok, true);
    if (!done.ok) return;
    state = done.next;

    assert.equal(countRunningOrders(state), 1);
    assert.equal(state.runningById[a], undefined);
    assert.ok(state.runningById[b]);
    assert.equal(done.historyEntry.status, 'returned');
    assert.equal(done.historyEntry.earningsCredited, false);
    assert.notEqual(done.historyEntry.status, 'completed');
    assert.equal(countCompletedDeliveries(state), beforeCompleted);
    assert.equal(countFailedOrReturned(state), beforeFailed + 1);
    assert.equal(
      state.history.filter((entry) => entry.id === a && entry.source === 'session').length,
      1,
    );
    assert.equal(done.codDiscrepancyEvent, undefined);
  });

  it('COD cash-before-fail flags discrepancy only — never a successful collection', () => {
    let state = withCheckedInFeed();
    const codId = DEMO_ORDER_REQUESTS[1]!.id;
    state = acceptRunning(state, codId);
    state = clearBusyOrder(advanceToCustomerHandoffReady(state, codId).next);
    assert.equal(state.runningById[codId]?.payment, 'COD');

    state = reportDeliveryIssue(state, {
      orderId: codId,
      reason: 'customer_refused',
      codCashRecorded: true,
    }).next;
    assert.equal(state.runningById[codId]?.codCashRecorded, true);
    assert.equal(state.runningById[codId]?.codReconciliationNeeded, true);

    state = clearBusyOrder(startReturnToStore(state, codId).next);
    state = clearBusyOrder(advanceReturnStage(state, codId).next);
    state = clearBusyOrder(advanceReturnStage(state, codId).next);
    const done = completeReturnToStore(state, '3:00 PM', {
      orderId: codId,
      handoverConfirmed: true,
    });
    assert.equal(done.ok, true);
    if (!done.ok) return;
    assert.equal(done.historyEntry.status, 'returned');
    assert.equal(done.historyEntry.earningsCredited, false);
    assert.ok(done.codDiscrepancyEvent);
    assert.equal(done.codDiscrepancyEvent?.orderId, codId);
    // No successful-delivery COD collection event on return.
    assert.equal(
      'codCollectionEvent' in done ? (done as { codCollectionEvent?: unknown }).codCollectionEvent : undefined,
      undefined,
    );
  });

  it('issue on A does not block completing B; stale orderId mutations are rejected', () => {
    let state = withCheckedInFeed();
    const a = DEMO_ORDER_REQUESTS[0]!.id;
    const b = DEMO_ORDER_REQUESTS[1]!.id;
    state = acceptRunning(state, a);
    state = acceptRunning(state, b);
    state = clearBusyOrder(advanceToCustomerHandoffReady(state, a).next);
    state = clearBusyOrder(advanceToCustomerHandoffReady(state, b).next);

    const reported = reportDeliveryIssue(state, {
      orderId: a,
      reason: 'customer_refused',
    });
    assert.equal(reported.ok, true);
    if (!reported.ok) return;
    state = reported.next;
    assert.ok(state.runningById[a]?.issue);
    assert.equal(state.runningById[b]?.issue, undefined);

    const stale = reportDeliveryIssue(state, {
      orderId: 'STALE-ORDER',
      reason: 'other',
      notes: 'Should not apply to another running order.',
    });
    assert.equal(stale.ok, false);
    if (!stale.ok) assert.equal(stale.reason, 'wrong_order');
    assert.equal(stale.next.runningById[a]?.issue?.reason, 'customer_refused');
    assert.equal(stale.next.runningById[b]?.issue, undefined);

    const doneB = completeActiveDelivery(state, '4:00 PM', {
      orderId: b,
      cashCollectedConfirmed: true,
      proofPhotoVerified: true,
    });
    assert.equal(doneB.ok, true);
    if (!doneB.ok) return;
    assert.equal(doneB.historyEntry.status, 'completed');
    assert.ok(doneB.next.runningById[a]);
    assert.equal(doneB.next.runningById[b], undefined);
    assert.equal(countRunningOrders(doneB.next), 1);
  });

  it('checkout stays blocked while any running order exists, even if selection is cleared', () => {
    let duty = simulateAdminApproval(submitDemoRegistration(createInitialDemoDuty()));
    const checkedIn = checkInDemoDuty(duty, { slideProgress: 1, timeLabel: '9:00 AM' });
    assert.equal(checkedIn.ok, true);
    if (!checkedIn.ok) return;
    duty = clearDutyBusy(checkedIn.next);

    let orders = withCheckedInFeed();
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    orders = acceptRunning(orders, orderId);
    orders = clearBusyOrder(advanceToCustomerHandoffReady(orders, orderId).next);
    orders = reportDeliveryIssue(orders, {
      orderId,
      reason: 'customer_refused',
    }).next;
    orders = clearBusyOrder(startReturnToStore(orders, orderId).next);

    // Clear selection while return is still running — checkout must still block.
    orders = {
      ...orders,
      selectedOrderId: null,
      activeDelivery: null,
    };
    assert.equal(orders.activeDelivery, null);
    assert.equal(countRunningOrders(orders), 1);
    assert.equal(blocksCheckoutForDelivery(orders.activeDelivery, countRunningOrders(orders)), true);

    const blocked = checkOutDemoDuty(duty, {
      hasActiveDelivery: countRunningOrders(orders) > 0,
      timeLabel: '6:00 PM',
      hasOutstandingCod: false,
      requireSettledCodBeforeCheckout: false,
      acknowledgePendingCod: false,
    });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.reason, 'active_delivery');
  });

  it('exhausted retries require return and block successful delivery', () => {
    let state = withCheckedInFeed();
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    state = acceptRunning(state, orderId);
    state = clearBusyOrder(advanceToCustomerHandoffReady(state, orderId).next);
    state = reportDeliveryIssue(state, {
      orderId,
      reason: 'incorrect_address',
    }).next;
    state = retryActiveDelivery(state, orderId).next;
    state = retryActiveDelivery(state, orderId).next;
    assert.equal(isReturnRequired(state.runningById[orderId]!.issue!, 2), true);

    state = clearBusyOrder(advanceToCustomerHandoffReady(state, orderId).next);
    const blocked = completeActiveDelivery(state, '5:00 PM', {
      orderId,
      proofPhotoVerified: true,
    });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.reason, 'return_required');
  });
});
