import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { getAssignedOrderDetails } from '../../constants/assignedOrderDemo';
import {
  DEMO_ORDER_REQUESTS,
  getStageCtaLabel,
} from '../../constants/dashboardDemo';
import {
  acceptDemoOrder,
  activateOrderFeedOnCheckIn,
  advanceDeliveryStage,
  clearBusyOrder,
  createInitialDemoOrders,
  verifyActiveDeliveryBag,
} from '../demoOrderState';
import {
  canConfirmPickupPreview,
  canOpenCustomerDirections,
  canRevealCustomerDeliveryDetails,
  getArrivedPickupCtaLabel,
  isCompletePickupBoxCode,
  normalizePickupBoxCodeInput,
  simulatePickupVerify,
} from '../mockDeliveryServices';

function withAccepted(orderIndex = 0) {
  let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
  const orderId = DEMO_ORDER_REQUESTS[orderIndex]!.id;
  const accepted = acceptDemoOrder(state, orderId, true);
  assert.equal(accepted.ok, true);
  if (!accepted.ok) throw new Error('accept failed');
  return { state: clearBusyOrder(accepted.next), orderId };
}

describe('Pickup flow update — QR or 4-digit code', () => {
  it('manual input requires exactly 4 digits', () => {
    assert.equal(normalizePickupBoxCodeInput('12a3-4x5'), '1234');
    assert.equal(isCompletePickupBoxCode('123'), false);
    assert.equal(isCompletePickupBoxCode('12345'), false);
    assert.equal(isCompletePickupBoxCode('4826'), true);

    const { state, orderId } = withAccepted(0);
    const incomplete = simulatePickupVerify({
      delivery: state.activeDelivery,
      orderId,
      code: '48',
    });
    assert.equal(incomplete.ok, false);
    if (!incomplete.ok) assert.equal(incomplete.reason, 'incomplete_code');
  });

  it('correct 4-digit code verifies selected order; incorrect fails', () => {
    const { state, orderId } = withAccepted(0);
    const box = getAssignedOrderDetails(orderId)!.pickupBoxNumber;
    assert.ok(/^\d{4}$/.test(box));

    const wrong = verifyActiveDeliveryBag(state, orderId, '0000');
    assert.equal(wrong.ok, false);
    if (!wrong.ok) assert.equal(wrong.reason, 'unknown_payload');

    const ok = verifyActiveDeliveryBag(state, orderId, box);
    assert.equal(ok.ok, true);
    if (!ok.ok) return;
    assert.equal(ok.method, 'box_code');
    assert.equal(ok.next.runningById[orderId]?.previewPickupVerified, true);
  });

  it('Order A code cannot verify Order B; QR still works', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const a = DEMO_ORDER_REQUESTS[0]!.id;
    const b = DEMO_ORDER_REQUESTS[1]!.id;
    for (const id of [a, b]) {
      state = clearBusyOrder(acceptDemoOrder(state, id, true).next);
    }

    const boxA = getAssignedOrderDetails(a)!.pickupBoxNumber;
    const cross = verifyActiveDeliveryBag(state, b, boxA);
    assert.equal(cross.ok, false);
    if (!cross.ok) assert.equal(cross.reason, 'wrong_order');
    assert.equal(state.runningById[b]?.previewPickupVerified, false);

    const qrB = getAssignedOrderDetails(b)!.pickupQrPayload;
    const scanned = verifyActiveDeliveryBag(state, b, qrB);
    assert.equal(scanned.ok, true);
    if (!scanned.ok) return;
    assert.equal(scanned.method, 'qr');
    assert.equal(scanned.next.runningById[b]?.previewPickupVerified, true);
    assert.equal(scanned.next.runningById[a]?.previewPickupVerified, false);
  });

  it('Confirm Pickup blocked until verification; redundant store arrival removed', () => {
    let { state, orderId } = withAccepted(0);
    assert.equal(state.activeDelivery?.stage, 'arrived_pickup');
    assert.notEqual(getStageCtaLabel('accepted'), "I've Arrived at Store");
    assert.equal(getArrivedPickupCtaLabel(state.activeDelivery!), 'Scan Pickup QR');
    assert.equal(canConfirmPickupPreview(state.activeDelivery!), false);

    const blocked = advanceDeliveryStage(state, orderId);
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.reason, 'pickup_unverified');

    const box = getAssignedOrderDetails(orderId)!.pickupBoxNumber;
    state = verifyActiveDeliveryBag(state, orderId, box).next;
    assert.equal(getArrivedPickupCtaLabel(state.activeDelivery!), 'Confirm Pickup');
    assert.equal(canConfirmPickupPreview(state.activeDelivery!), true);

    const confirmed = advanceDeliveryStage(state, orderId);
    assert.equal(confirmed.ok, true);
    if (!confirmed.ok) return;
    assert.equal(confirmed.stage, 'picked_up');
  });

  it('customer details and directions unlock only after Confirm Pickup; other orders unchanged', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const a = DEMO_ORDER_REQUESTS[0]!.id;
    const b = DEMO_ORDER_REQUESTS[1]!.id;
    state = clearBusyOrder(acceptDemoOrder(state, a, true).next);
    state = clearBusyOrder(acceptDemoOrder(state, b, true).next);

    assert.equal(canRevealCustomerDeliveryDetails(state.runningById[a]!), false);
    assert.equal(canOpenCustomerDirections(state.runningById[a]!), false);
    assert.equal(canRevealCustomerDeliveryDetails(state.runningById[b]!), false);

    const boxA = getAssignedOrderDetails(a)!.pickupBoxNumber;
    state = verifyActiveDeliveryBag(state, a, boxA).next;
    // Verified but not yet confirmed — still locked.
    assert.equal(canRevealCustomerDeliveryDetails(state.runningById[a]!), false);

    const picked = advanceDeliveryStage(state, a);
    assert.equal(picked.ok, true);
    if (!picked.ok) return;
    state = clearBusyOrder(picked.next);

    assert.equal(canRevealCustomerDeliveryDetails(state.runningById[a]!), true);
    assert.equal(canOpenCustomerDirections(state.runningById[a]!), true);
    assert.equal(state.runningById[a]?.stage, 'picked_up');
    assert.equal(state.runningById[b]?.stage, 'arrived_pickup');
    assert.equal(state.runningById[b]?.previewPickupVerified, false);
    assert.equal(canRevealCustomerDeliveryDetails(state.runningById[b]!), false);
  });
});
