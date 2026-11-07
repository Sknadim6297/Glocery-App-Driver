import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DEMO_ORDER_REQUESTS } from '../../constants/dashboardDemo';
import { getAssignedOrderDetails } from '../../constants/assignedOrderDemo';
import {
  acceptDemoOrder,
  activateOrderFeedOnCheckIn,
  advanceDeliveryStage,
  advanceToCustomerHandoffReady,
  advanceToEnRouteWithPickupGates,
  clearBusyOrder,
  completeActiveDelivery,
  createInitialDemoOrders,
  declineDemoOrder,
  expireDemoOrder,
  startAssignedDelivery,
  verifyActiveDeliveryBag,
  verifyAllActiveBagsPreview,
} from '../demoOrderState';
import {
  MOCK_DELIVERY_DEV_ONLY,
  canCompleteDeliveryPreview,
  canConfirmPickupPreview,
  canOpenCustomerDirections,
  getArrivedPickupCtaLabel,
  isPickupVerifiedPreview,
  qrVerifyFailureMessage,
  simulatePickupVerify,
} from '../mockDeliveryServices';

describe('F0 mock foundation — store assignment', () => {
  it('marks development-only simulations explicitly', () => {
    assert.equal(MOCK_DELIVERY_DEV_ONLY, true);
  });

  it('loads store-assigned orders on check-in without radar deadlines', () => {
    const state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    assert.ok(state.available.length >= 1);
    for (const order of state.available) {
      assert.equal(order.storeAssigned, true);
      assert.equal(order.status, 'Assigned');
      assert.equal(order.offerDeadlineAt, undefined);
      assert.ok(getAssignedOrderDetails(order.id));
    }
  });

  it('opens an assignment via startAssignedDelivery alias', () => {
    const initial = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const target = DEMO_ORDER_REQUESTS[0]!.id;
    const started = startAssignedDelivery(initial, target, true);
    assert.equal(started.ok, true);
    if (!started.ok) return;
    assert.equal(started.next.activeDelivery?.id, target);
    assert.equal(started.next.activeDelivery?.pickupBoxNumber?.length, 4);
    assert.equal(started.next.activeDelivery?.previewPickupVerified, false);
  });

  it('allows decline for store-assigned orders', () => {
    const initial = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const target = DEMO_ORDER_REQUESTS[1]!.id;
    const declined = declineDemoOrder(initial, target);
    assert.equal(declined.ok, true);
    if (!declined.ok) return;
    assert.equal(declined.next.available.some((o) => o.id === target), false);
    assert.deepEqual(declined.next.declinedIds, [target]);
  });

  it('does not expire store-assigned orders', () => {
    const initial = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const target = DEMO_ORDER_REQUESTS[0]!.id;
    const expired = expireDemoOrder(initial, target);
    assert.equal(expired.ok, false);
    assert.equal(expired.next.available.some((o) => o.id === target), true);
  });
});

describe('F0 mock foundation — pickup QR / box gate', () => {
  it('blocks pickup confirm until order pickup is verified', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    const accepted = acceptDemoOrder(state, orderId, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    state = clearBusyOrder(accepted.next);
    assert.equal(state.activeDelivery?.stage, 'arrived_pickup');
    assert.equal(state.activeDelivery?.pickupBoxNumber?.length, 4);

    const blocked = advanceDeliveryStage(state);
    assert.equal(blocked.ok, false);
    if (blocked.ok) return;
    assert.equal(blocked.reason, 'pickup_unverified');

    const details = getAssignedOrderDetails(orderId)!;
    const scanned = verifyActiveDeliveryBag(state, orderId, details.pickupQrPayload);
    assert.equal(scanned.ok, true);
    if (!scanned.ok) return;
    assert.equal(scanned.method, 'qr');
    state = scanned.next;
    assert.equal(isPickupVerifiedPreview(state.activeDelivery!), true);

    const picked = advanceDeliveryStage(state);
    assert.equal(picked.ok, true);
    if (!picked.ok) return;
    assert.equal(picked.stage, 'picked_up');
    assert.equal(canOpenCustomerDirections(picked.next.activeDelivery!), true);
  });

  it('rejects unknown QR payloads', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    const accepted = acceptDemoOrder(state, orderId, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    state = clearBusyOrder(accepted.next);
    assert.equal(state.activeDelivery?.stage, 'arrived_pickup');

    const bad = simulatePickupVerify({
      delivery: state.activeDelivery,
      orderId,
      code: 'NOT-A-REAL-PICKUP',
    });
    assert.equal(bad.ok, false);
    if (bad.ok) return;
    assert.equal(bad.reason, 'unknown_payload');
    assert.equal(bad.simulation, 'qr_preview');
    assert.match(qrVerifyFailureMessage(bad.reason), /does not match/i);
  });

  it('accepts order QR for the active order', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    const accepted = acceptDemoOrder(state, orderId, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    state = clearBusyOrder(accepted.next);
    assert.equal(state.activeDelivery?.stage, 'arrived_pickup');

    const details = getAssignedOrderDetails(orderId)!;
    assert.equal(canOpenCustomerDirections(state.activeDelivery!), false);

    const scanned = verifyActiveDeliveryBag(state, orderId, details.pickupQrPayload);
    assert.equal(scanned.ok, true);
    if (!scanned.ok) return;
    assert.equal(scanned.method, 'qr');
    assert.equal(scanned.next.activeDelivery?.previewPickupVerified, true);
  });

  it('accepts typed 4-digit pickup code for the selected order', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    const accepted = acceptDemoOrder(state, orderId, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    state = clearBusyOrder(accepted.next);
    assert.equal(state.activeDelivery?.stage, 'arrived_pickup');

    const box = getAssignedOrderDetails(orderId)!.pickupBoxNumber;
    assert.ok(box && /^\d{4}$/.test(box));

    const typed = verifyActiveDeliveryBag(state, orderId, box);
    assert.equal(typed.ok, true);
    if (!typed.ok) return;
    assert.equal(typed.method, 'box_code');
    assert.equal(typed.next.activeDelivery?.previewPickupVerified, true);
    assert.equal(canConfirmPickupPreview(typed.next.activeDelivery!), true);
    assert.equal(isPickupVerifiedPreview(typed.next.activeDelivery!), true);
  });

  it('rejects duplicate pickup verification', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    const accepted = acceptDemoOrder(state, orderId, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    state = clearBusyOrder(accepted.next);

    const qr = getAssignedOrderDetails(orderId)!.pickupQrPayload;
    const first = verifyActiveDeliveryBag(state, orderId, qr);
    assert.equal(first.ok, true);
    if (!first.ok) return;
    state = first.next;

    const duplicate = verifyActiveDeliveryBag(state, orderId, qr);
    assert.equal(duplicate.ok, false);
    if (duplicate.ok) return;
    assert.equal(duplicate.reason, 'already_verified');
  });

  it('rejects QR belonging to a different order', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    const otherId = DEMO_ORDER_REQUESTS[1]!.id;
    const accepted = acceptDemoOrder(state, orderId, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    state = clearBusyOrder(accepted.next);

    const foreignQr = getAssignedOrderDetails(otherId)!.pickupQrPayload;
    const wrongOrder = simulatePickupVerify({
      delivery: state.activeDelivery,
      orderId,
      code: foreignQr,
    });
    assert.equal(wrongOrder.ok, false);
    if (wrongOrder.ok) return;
    assert.equal(wrongOrder.reason, 'wrong_order');

    const mismatchedOrderId = simulatePickupVerify({
      delivery: state.activeDelivery,
      orderId: otherId,
      code: foreignQr,
    });
    assert.equal(mismatchedOrderId.ok, false);
    if (mismatchedOrderId.ok) return;
    assert.equal(mismatchedOrderId.reason, 'wrong_order');
  });

  it('keeps Confirm Pickup CTA gated until pickup is verified', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    const accepted = acceptDemoOrder(state, orderId, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    state = clearBusyOrder(accepted.next);
    const delivery = state.activeDelivery!;

    assert.equal(getArrivedPickupCtaLabel(delivery), 'Scan Pickup QR');
    assert.equal(canConfirmPickupPreview(delivery), false);
    assert.equal(canOpenCustomerDirections(delivery), false);

    state = verifyAllActiveBagsPreview(state);
    assert.equal(getArrivedPickupCtaLabel(state.activeDelivery!), 'Confirm Pickup');
    assert.equal(canConfirmPickupPreview(state.activeDelivery!), true);

    const picked = advanceDeliveryStage(state);
    assert.equal(picked.ok, true);
    if (!picked.ok) return;
    assert.equal(picked.stage, 'picked_up');
    assert.equal(canOpenCustomerDirections(picked.next.activeDelivery!), true);
  });
});

describe('F0 mock foundation — proof completion gates', () => {
  it('requires simulated proof photo before complete', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    const accepted = acceptDemoOrder(state, orderId, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    const advanced = advanceToEnRouteWithPickupGates(clearBusyOrder(accepted.next));
    assert.equal(advanced.ok, true);
    if (!advanced.ok) return;
    state = advanced.next;

    const missingStage = completeActiveDelivery(state, '1:00 PM', {
      proofPhotoVerified: true,
    });
    assert.equal(missingStage.ok, false);
    if (!missingStage.ok) assert.equal(missingStage.reason, 'not_en_route');

    const ready = advanceToCustomerHandoffReady(state, orderId);
    assert.equal(ready.ok, true);
    if (!ready.ok) return;
    state = ready.next;

    const gate = canCompleteDeliveryPreview(state.activeDelivery!);
    assert.equal(gate.ok, true);

    const done = completeActiveDelivery(state, '1:02 PM', {
      proofPhotoVerified: true,
    });
    assert.equal(done.ok, true);
  });

  it('supports verify-all helper used by tests', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const orderId = DEMO_ORDER_REQUESTS[2]!.id;
    const accepted = acceptDemoOrder(state, orderId, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    state = clearBusyOrder(accepted.next);
    assert.equal(state.activeDelivery?.stage, 'arrived_pickup');
    state = verifyAllActiveBagsPreview(state);
    assert.equal(isPickupVerifiedPreview(state.activeDelivery!), true);
  });
});
