import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DEMO_ORDER_REQUESTS } from '../../constants/dashboardDemo';
import {
  INCOMING_ORDER_ALERT_MS,
  POPUP_ONLY_ORDER_ID,
  POPUP_ONLY_TEST_ORDER,
} from '../../constants/incomingOrderAlert';
import {
  enqueueIncomingIds,
  isPopupOnlyOrder,
  offerProgress,
  remainingOfferSeconds,
  resolveAutomaticIncomingEnqueue,
  resolveTestIncomingOrder,
} from '../incomingOrderAlertLogic';

describe('incomingOrderAlertLogic', () => {
  it('waits when just checked in but available feed is still empty', () => {
    const result = resolveAutomaticIncomingEnqueue({
      isCheckedIn: true,
      isApproved: true,
      available: [],
      knownIds: new Set(),
      wasCheckedIn: false,
    });
    assert.equal(result, null);
  });

  it('enqueues store-assigned orders on check-in for the incoming popup', () => {
    const available = DEMO_ORDER_REQUESTS.slice(0, 2);
    const result = resolveAutomaticIncomingEnqueue({
      isCheckedIn: true,
      isApproved: true,
      available,
      knownIds: new Set(),
      wasCheckedIn: false,
    });
    assert.ok(result);
    assert.equal(result.settleCheckedIn, true);
    assert.deepEqual(
      result.enqueueIds,
      available.map((order) => order.id),
    );
    assert.equal(result.nextKnownIds.has(available[0]!.id), true);
    assert.equal(result.nextKnownIds.has(available[1]!.id), true);
  });

  it('enqueues only new store-assigned newcomers after the feed is settled', () => {
    const known = DEMO_ORDER_REQUESTS[0]!;
    const next = DEMO_ORDER_REQUESTS[1]!;
    const result = resolveAutomaticIncomingEnqueue({
      isCheckedIn: true,
      isApproved: true,
      available: [known, next],
      knownIds: new Set([known.id]),
      wasCheckedIn: true,
    });
    assert.ok(result);
    assert.deepEqual(result.enqueueIds, [next.id]);
    assert.equal(result.nextKnownIds.has(next.id), true);
  });

  it('re-enqueues the same OrderId when backend supplies a new assignment identity', () => {
    const reassigned = {
      ...DEMO_ORDER_REQUESTS[0]!,
      id: DEMO_ORDER_REQUESTS[0]!.id,
      assignmentId: 'asn-new',
    };
    const result = resolveAutomaticIncomingEnqueue({
      isCheckedIn: true,
      isApproved: true,
      available: [reassigned],
      knownIds: new Set(['assignment:asn-old']),
      wasCheckedIn: true,
    });
    assert.ok(result);
    assert.deepEqual(result.enqueueIds, ['assignment:asn-new']);
  });

  it('forgets a known order key after it disappears from the available feed', () => {
    const absent = resolveAutomaticIncomingEnqueue({
      isCheckedIn: true,
      isApproved: true,
      available: [],
      knownIds: new Set(['same-order']),
      wasCheckedIn: true,
    });
    assert.ok(absent);
    assert.equal(absent.nextKnownIds.has('same-order'), false);

    const returned = resolveAutomaticIncomingEnqueue({
      isCheckedIn: true,
      isApproved: true,
      available: [{ ...DEMO_ORDER_REQUESTS[0]!, id: 'same-order' }],
      knownIds: absent.nextKnownIds,
      wasCheckedIn: true,
    });
    assert.ok(returned);
    assert.deepEqual(returned.enqueueIds, ['same-order']);
  });

  it('can enqueue legacy non-assigned offers when present', () => {
    const radarOffer = {
      ...DEMO_ORDER_REQUESTS[0]!,
      id: 'RADAR-1',
      storeAssigned: false,
      status: 'Available' as const,
      offerDeadlineAt: Date.now() + 20_000,
    };
    const result = resolveAutomaticIncomingEnqueue({
      isCheckedIn: true,
      isApproved: true,
      available: [radarOffer],
      knownIds: new Set(),
      wasCheckedIn: false,
    });
    assert.ok(result);
    assert.deepEqual(result.enqueueIds, ['RADAR-1']);
  });

  it('still enqueues while the driver has running orders (Step 2B)', () => {
    const available = DEMO_ORDER_REQUESTS.slice(0, 2);
    const result = resolveAutomaticIncomingEnqueue({
      isCheckedIn: true,
      isApproved: true,
      available,
      knownIds: new Set(),
      wasCheckedIn: true,
      hasActiveDelivery: true,
    });
    assert.ok(result);
    assert.deepEqual(
      result.enqueueIds,
      available.map((order) => order.id),
    );
    assert.equal(result.settleCheckedIn, true);
    assert.equal(result.nextKnownIds.has(available[0]!.id), true);
  });

  it('clears known ids and does not enqueue while checked out', () => {
    const result = resolveAutomaticIncomingEnqueue({
      isCheckedIn: false,
      isApproved: true,
      available: DEMO_ORDER_REQUESTS.slice(0, 1),
      knownIds: new Set(['x']),
      wasCheckedIn: true,
    });
    assert.ok(result);
    assert.equal(result.settleCheckedIn, false);
    assert.equal(result.enqueueIds.length, 0);
    assert.equal(result.nextKnownIds.size, 0);
  });

  it('does not enqueue duplicate ids into the FIFO queue', () => {
    const a = DEMO_ORDER_REQUESTS[0]!.id;
    const b = DEMO_ORDER_REQUESTS[1]!.id;
    const queued = enqueueIncomingIds([a], [a, b, a]);
    assert.deepEqual(queued, [a, b]);
  });

  it('reuses one shared available order for the test trigger', () => {
    const available = DEMO_ORDER_REQUESTS.slice(0, 2);
    const order = resolveTestIncomingOrder(available);
    assert.equal(order.id, available[0]!.id);
    assert.equal(order.popupOnly, false);
  });

  it('falls back to popup-only fixture without inventing shared queue rows', () => {
    const order = resolveTestIncomingOrder([]);
    assert.equal(order.id, POPUP_ONLY_ORDER_ID);
    assert.equal(order.popupOnly, true);
    assert.equal(isPopupOnlyOrder(order), true);
    assert.equal(isPopupOnlyOrder(POPUP_ONLY_TEST_ORDER), true);
  });

  it('uses a 20-second deadline for countdown and progress', () => {
    assert.equal(INCOMING_ORDER_ALERT_MS, 20_000);
    const deadline = Date.now() + 10_000;
    assert.equal(remainingOfferSeconds(deadline, deadline - 10_000), 10);
    assert.ok(Math.abs(offerProgress(deadline, INCOMING_ORDER_ALERT_MS, deadline - 10_000) - 0.5) < 0.001);
    assert.equal(offerProgress(deadline, INCOMING_ORDER_ALERT_MS, deadline + 1), 0);
  });
});
