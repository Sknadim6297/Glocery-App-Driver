import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { getAssignedOrderDetails } from '../../constants/assignedOrderDemo';
import { DEMO_ORDER_REQUESTS, type DemoOrderRequest } from '../../constants/dashboardDemo';
import { isProtectedDriverPath, getActiveMenuItemId } from '../../navigation/driverMenu';
import { isOperationalPath } from '../../navigation/accessGuard';
import {
  acceptDemoOrder,
  activateOrderFeedOnCheckIn,
  advanceDeliveryStage,
  advanceToCustomerHandoffReady,
  clearBusyOrder,
  completeActiveDelivery,
  countRunningOrders,
  createInitialDemoOrders,
  declineDemoOrder,
  ensurePieceReviewDraft,
  refreshDemoOrders,
  seedAvailableOrdersForTests,
  selectRunningOrder,
  verifyActiveDeliveryBag,
} from '../demoOrderState';
import { resolveAutomaticIncomingEnqueue } from '../incomingOrderAlertLogic';
import {
  deliveryActiveHref,
  deliveryPickupScanHref,
  deliveryPieceReviewHref,
  deliveryProofHref,
  resolveRouteOrderId,
  RUNNING_ORDERS_HREF,
} from '../runningOrderNav';

function withCheckedInFeed() {
  return activateOrderFeedOnCheckIn(createInitialDemoOrders());
}

function makeSyntheticRequest(id: string, index: number): DemoOrderRequest {
  return {
    id,
    pickup: `Hub ${index}`,
    pickupAddress: `Bay ${index}`,
    dropoff: `Drop ${index}`,
    customerName: `Customer ${index}`,
    customerPhone: `+91980000${String(1000 + index).slice(-4)}`,
    storePhone: '+913473245100',
    distance: '1.0 km',
    payout: '₹50',
    eta: '10 min',
    payment: 'Prepaid',
    itemCount: 1,
    itemsSummary: '1 item',
    status: 'Assigned',
    storeAssigned: true,
  };
}

function acceptFromFeed(count: number) {
  let state = withCheckedInFeed();
  const batch: DemoOrderRequest[] = [];
  for (let i = 0; i < count; i += 1) {
    batch.push(
      DEMO_ORDER_REQUESTS[i]
        ? { ...DEMO_ORDER_REQUESTS[i]! }
        : makeSyntheticRequest(`UI-RUN-${String(i).padStart(3, '0')}`, i),
    );
  }
  state = seedAvailableOrdersForTests({ ...state, available: [] }, batch);
  const ids: string[] = [];
  for (const order of batch) {
    const result = acceptDemoOrder(state, order.id, true);
    assert.equal(result.ok, true, order.id);
    if (!result.ok) return { state, ids };
    state = clearBusyOrder(result.next);
    ids.push(order.id);
  }
  return { state, ids };
}

describe('Step 2B unlimited acceptance + running orders UI foundations', () => {
  it('keeps feed and refresh available after accepting 2, 5, and 10+ orders', () => {
    for (const count of [2, 5, 12]) {
      const { state, ids } = acceptFromFeed(count);
      assert.equal(ids.length, count);
      assert.equal(countRunningOrders(state), count);

      const refreshed = refreshDemoOrders(state, true);
      assert.equal(countRunningOrders(refreshed), count);
      for (const id of ids) {
        assert.equal(refreshed.available.some((order) => order.id === id), false);
      }
    }
  });

  it('incoming popup enqueue still works while running orders exist', () => {
    const { state } = acceptFromFeed(2);
    // Inject a fresh shared offer that is not already running.
    const extra = makeSyntheticRequest('POPUP-WHILE-RUNNING', 99);
    const withOffer = seedAvailableOrdersForTests(state, [extra]);
    assert.ok(withOffer.available.some((order) => order.id === extra.id));
    const result = resolveAutomaticIncomingEnqueue({
      isCheckedIn: true,
      isApproved: true,
      available: withOffer.available,
      knownIds: new Set(withOffer.runningOrderIds),
      wasCheckedIn: true,
    });
    assert.ok(result);
    assert.ok(result.enqueueIds.includes(extra.id));
    assert.equal(result.enqueueIds.some((id) => withOffer.runningOrderIds.includes(id)), false);
  });

  it('rejects duplicate accept and keeps decline from touching running orders', () => {
    let state = withCheckedInFeed();
    const a = DEMO_ORDER_REQUESTS[0]!.id;
    const b = DEMO_ORDER_REQUESTS[1]!.id;
    state = clearBusyOrder(acceptDemoOrder(state, a, true).next);
    const before = structuredClone(state.runningById[a]);

    const dup = acceptDemoOrder(
      seedAvailableOrdersForTests(state, [{ ...DEMO_ORDER_REQUESTS[0]! }]),
      a,
      true,
    );
    assert.equal(dup.ok, false);
    if (!dup.ok) assert.equal(dup.reason, 'already_accepted');

    const declined = declineDemoOrder(state, b);
    assert.equal(declined.ok, true);
    if (!declined.ok) return;
    assert.deepEqual(declined.next.runningById[a], before);
    assert.equal(countRunningOrders(declined.next), 1);
    assert.equal(declined.next.available.some((order) => order.id === b), false);
  });

  it('select/resume switches selection without overwriting per-order QR state', () => {
    let state = withCheckedInFeed();
    const a = DEMO_ORDER_REQUESTS[0]!.id;
    const b = DEMO_ORDER_REQUESTS[1]!.id;
    for (const id of [a, b]) {
      state = clearBusyOrder(acceptDemoOrder(state, id, true).next);
      state = clearBusyOrder(advanceDeliveryStage(state, id).next);
    }

    const qrA = getAssignedOrderDetails(a)!.pickupQrPayload;
    state = verifyActiveDeliveryBag(state, a, qrA).next;
    assert.equal(state.runningById[a]?.previewPickupVerified, true);
    assert.equal(state.runningById[b]?.previewPickupVerified, false);

    state = selectRunningOrder(state, b).next;
    assert.equal(state.selectedOrderId, b);
    assert.equal(state.activeDelivery?.id, b);
    assert.equal(state.runningById[a]?.previewPickupVerified, true);

    const typed = verifyActiveDeliveryBag(state, b, getAssignedOrderDetails(b)!.pickupBoxNumber);
    assert.equal(typed.ok, true);
    if (!typed.ok) return;
    assert.equal(typed.method, 'box_code');
    assert.equal(typed.next.runningById[b]?.previewPickupVerified, true);
    assert.equal(typed.next.runningById[a]?.previewPickupVerified, true);
  });

  it('rejects stale explicit order mutations without falling back to selected order', () => {
    const { state, ids } = acceptFromFeed(2);
    const selected = state.selectedOrderId;
    const bad = advanceDeliveryStage(state, 'STALE-ORDER-ID');
    assert.equal(bad.ok, false);
    if (!bad.ok) assert.equal(bad.reason, 'wrong_order');
    assert.equal(bad.next.selectedOrderId, selected);
    assert.equal(bad.next.runningById[ids[0]!]?.stage, state.runningById[ids[0]!]?.stage);
    assert.equal(bad.next.runningById[ids[1]!]?.stage, state.runningById[ids[1]!]?.stage);

    const piece = ensurePieceReviewDraft(state, 'STALE-ORDER-ID');
    assert.equal(piece.ok, false);
    if (!piece.ok) assert.equal(piece.reason, 'wrong_order');
    assert.equal(piece.next.selectedOrderId, selected);
  });

  it('completing one order leaves other running orders and history intact', () => {
    let state = withCheckedInFeed();
    const a = DEMO_ORDER_REQUESTS[0]!.id;
    const b = DEMO_ORDER_REQUESTS[1]!.id;
    for (const id of [a, b]) {
      state = clearBusyOrder(acceptDemoOrder(state, id, true).next);
    }
    state = advanceToCustomerHandoffReady(state, a).next;
    const done = completeActiveDelivery(state, '9:00 AM', {
      orderId: a,
      proofPhotoVerified: true,
    });
    assert.equal(done.ok, true);
    if (!done.ok) return;
    assert.equal(countRunningOrders(done.next), 1);
    assert.ok(done.next.runningById[b]);
    assert.ok(done.next.history.some((entry) => entry.id === a && entry.status === 'completed'));
  });

  it('registers Running Orders route helpers and protection', () => {
    assert.equal(RUNNING_ORDERS_HREF, '/orders/running');
    assert.equal(isProtectedDriverPath('/orders/running'), true);
    assert.equal(isOperationalPath('/orders/running'), true);
    assert.equal(getActiveMenuItemId('/orders/running'), 'running-orders');
    assert.equal(resolveRouteOrderId('ACR1'), 'ACR1');
    assert.equal(resolveRouteOrderId(['ACR2']), 'ACR2');
    assert.equal(resolveRouteOrderId(''), null);
    const activeHref = deliveryActiveHref('ACR1') as { pathname: string; params: { orderId: string } };
    assert.equal(activeHref.pathname, '/delivery/active');
    assert.equal(activeHref.params.orderId, 'ACR1');
    assert.ok(deliveryPickupScanHref('ACR1'));
    assert.ok(deliveryPieceReviewHref('ACR1'));
    assert.ok(deliveryProofHref('ACR1'));
  });
});
