import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DEMO_ORDER_REQUESTS } from '../../constants/dashboardDemo';
import {
  acceptDemoOrder,
  activateOrderFeedOnCheckIn,
  beginDemoAssignmentWaiting,
  clearBusyOrder,
  clearVisibleOffersOnCheckout,
  createInitialDemoOrders,
  declineDemoOrder,
  DEMO_ASSIGNMENT_DELAY_MS,
  hasEligibleDemoAssignment,
  introduceNextDemoAssignment,
  OFFER_RADAR_STAGGER_MS,
  shouldScheduleDemoAssignment,
} from '../demoOrderState';
import { resolveAutomaticIncomingEnqueue } from '../incomingOrderAlertLogic';

describe('Waiting + automatic local demo assignment', () => {
  it('exposes a configurable short delay (reuses radar stagger)', () => {
    assert.equal(DEMO_ASSIGNMENT_DELAY_MS, OFFER_RADAR_STAGGER_MS);
    assert.ok(DEMO_ASSIGNMENT_DELAY_MS > 0);
  });

  it('begins waiting with an empty available feed after check-in arming', () => {
    const seeded = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    assert.ok(seeded.available.length > 0);
    const waiting = beginDemoAssignmentWaiting(seeded);
    assert.equal(waiting.available.length, 0);
    assert.equal(waiting.runningOrderIds.length, seeded.runningOrderIds.length);
  });

  it('introduces exactly one local demo assignment and blocks duplicates', () => {
    let state = beginDemoAssignmentWaiting(createInitialDemoOrders());
    const first = introduceNextDemoAssignment(state);
    assert.equal(first.ok, true);
    assert.ok(first.order);
    assert.equal(first.next.available.length, 1);
    assert.equal(first.next.available[0]!.id, first.order!.id);
    assert.equal(first.next.available[0]!.storeAssigned, true);

    const duplicate = introduceNextDemoAssignment(first.next);
    assert.equal(duplicate.ok, false);
    assert.equal(duplicate.next.available.length, 1);
    assert.equal(duplicate.next.available[0]!.id, first.order!.id);
  });

  it('schedules only in local demo mode while checked in with an empty feed', () => {
    assert.equal(
      shouldScheduleDemoAssignment({
        localDemoMode: true,
        isCheckedIn: true,
        availableCount: 0,
        hasEligibleAssignment: true,
        timerPending: false,
      }),
      true,
    );
    assert.equal(
      shouldScheduleDemoAssignment({
        localDemoMode: true,
        isCheckedIn: false,
        availableCount: 0,
        hasEligibleAssignment: true,
        timerPending: false,
      }),
      false,
    );
    assert.equal(
      shouldScheduleDemoAssignment({
        localDemoMode: false,
        isCheckedIn: true,
        availableCount: 0,
        hasEligibleAssignment: true,
        timerPending: false,
      }),
      false,
    );
    assert.equal(
      shouldScheduleDemoAssignment({
        localDemoMode: true,
        isCheckedIn: true,
        availableCount: 1,
        hasEligibleAssignment: true,
        timerPending: false,
      }),
      false,
    );
    assert.equal(
      shouldScheduleDemoAssignment({
        localDemoMode: true,
        isCheckedIn: true,
        availableCount: 0,
        hasEligibleAssignment: true,
        timerPending: true,
      }),
      false,
    );
  });

  it('does not introduce assignments after checkout clears the feed', () => {
    let state = beginDemoAssignmentWaiting(createInitialDemoOrders());
    state = introduceNextDemoAssignment(state).next;
    assert.equal(state.available.length, 1);
    state = clearVisibleOffersOnCheckout(state);
    assert.equal(state.available.length, 0);
    assert.equal(
      shouldScheduleDemoAssignment({
        localDemoMode: true,
        isCheckedIn: false,
        availableCount: state.available.length,
        hasEligibleAssignment: hasEligibleDemoAssignment(state),
        timerPending: false,
      }),
      false,
    );
  });

  it('decline removes only that offer and leaves room for the next demo assignment', () => {
    let state = beginDemoAssignmentWaiting(createInitialDemoOrders());
    const introduced = introduceNextDemoAssignment(state);
    assert.equal(introduced.ok, true);
    const orderId = introduced.order!.id;
    state = introduced.next;

    const declined = declineDemoOrder(state, orderId);
    assert.equal(declined.ok, true);
    state = declined.next;
    assert.equal(state.available.some((order) => order.id === orderId), false);
    assert.equal(state.declinedIds.includes(orderId), true);
    assert.equal(hasEligibleDemoAssignment(state), true);

    const next = introduceNextDemoAssignment(state);
    assert.equal(next.ok, true);
    assert.ok(next.order);
    assert.notEqual(next.order!.id, orderId);
  });

  it('accept adds to runningById and still allows a later demo assignment', () => {
    let state = beginDemoAssignmentWaiting(createInitialDemoOrders());
    const first = introduceNextDemoAssignment(state);
    assert.equal(first.ok, true);
    const orderId = first.order!.id;
    state = first.next;

    const accepted = acceptDemoOrder(state, orderId, true);
    assert.equal(accepted.ok, true);
    state = clearBusyOrder(accepted.next);
    assert.ok(state.runningById[orderId]);
    assert.equal(state.available.length, 0);
    assert.equal(hasEligibleDemoAssignment(state), true);

    const second = introduceNextDemoAssignment(state);
    assert.equal(second.ok, true);
    assert.ok(second.order);
    assert.notEqual(second.order!.id, orderId);
    assert.ok(state.runningById[orderId]);
  });

  it('incoming popup enqueue waits while feed is empty, then picks up the demo offer', () => {
    const empty = resolveAutomaticIncomingEnqueue({
      isCheckedIn: true,
      isApproved: true,
      available: [],
      knownIds: new Set(),
      wasCheckedIn: false,
    });
    assert.equal(empty, null);

    const introduced = introduceNextDemoAssignment(
      beginDemoAssignmentWaiting(createInitialDemoOrders()),
    );
    assert.equal(introduced.ok, true);
    const queued = resolveAutomaticIncomingEnqueue({
      isCheckedIn: true,
      isApproved: true,
      available: introduced.next.available,
      knownIds: new Set(),
      wasCheckedIn: false,
    });
    assert.ok(queued);
    assert.deepEqual(queued.enqueueIds, [introduced.order!.id]);
  });

  it('keeps multi-order running state isolated while waiting for the next demo offer', () => {
    let state = beginDemoAssignmentWaiting(createInitialDemoOrders());
    const a = DEMO_ORDER_REQUESTS[0]!.id;
    const b = DEMO_ORDER_REQUESTS[1]!.id;

    state = introduceNextDemoAssignment(state).next;
    state = clearBusyOrder(acceptDemoOrder(state, a, true).next);
    state = introduceNextDemoAssignment(state).next;
    state = clearBusyOrder(acceptDemoOrder(state, b, true).next);

    assert.ok(state.runningById[a]);
    assert.ok(state.runningById[b]);
    assert.equal(state.available.length, 0);
    assert.equal(state.runningById[a]!.id, a);
    assert.equal(state.runningById[b]!.id, b);
  });
});
