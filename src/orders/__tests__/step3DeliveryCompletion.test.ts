import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DEMO_ORDER_REQUESTS, getArrivedCustomerCtaLabel } from '../../constants/dashboardDemo';
import {
  acceptDemoOrder,
  activateOrderFeedOnCheckIn,
  advanceToCustomerHandoffReady,
  clearBusyOrder,
  completeActiveDelivery,
  createInitialDemoOrders,
} from '../demoOrderState';
import { canOpenCompleteDelivery, isPickupVerifiedPreview } from '../mockDeliveryServices';

function withFeed() {
  return activateOrderFeedOnCheckIn(createInitialDemoOrders());
}

function acceptRunning(orderId: string) {
  const accepted = acceptDemoOrder(withFeed(), orderId, true);
  assert.equal(accepted.ok, true);
  if (!accepted.ok) throw new Error(`accept ${orderId} failed`);
  return clearBusyOrder(accepted.next);
}

describe('Step 3 delivery completion (no delivery OTP)', () => {
  it('completion stays blocked until piece review and proof are confirmed', () => {
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    let state = acceptRunning(orderId);
    const blocked = completeActiveDelivery(state, '10:00 AM', { orderId });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.reason, 'not_en_route');

    const ready = advanceToCustomerHandoffReady(state, orderId);
    assert.equal(ready.ok, true);
    if (!ready.ok) return;
    state = ready.next;
    assert.equal(canOpenCompleteDelivery(state.runningById[orderId]!), true);
    assert.equal(getArrivedCustomerCtaLabel(state.runningById[orderId]!), 'Final Delivery Review');
    assert.equal(isPickupVerifiedPreview(state.runningById[orderId]!), true);
  });

  it('prepaid completes without COD; COD requires cash confirmation', () => {
    const prepaidId = DEMO_ORDER_REQUESTS[0]!.id;
    let prepaid = acceptRunning(prepaidId);
    const prepaidReady = advanceToCustomerHandoffReady(prepaid, prepaidId);
    assert.equal(prepaidReady.ok, true);
    if (!prepaidReady.ok) return;
    prepaid = prepaidReady.next;

    const prepaidDone = completeActiveDelivery(prepaid, '10:01 AM', {
      orderId: prepaidId,
      cashCollectedConfirmed: false,
    });
    assert.equal(prepaidDone.ok, true);

    const codId = DEMO_ORDER_REQUESTS[1]!.id;
    let cod = acceptRunning(codId);
    const codReady = advanceToCustomerHandoffReady(cod, codId);
    assert.equal(codReady.ok, true);
    if (!codReady.ok) return;
    cod = codReady.next;
    assert.equal(cod.runningById[codId]?.payment, 'COD');

    const missingCash = completeActiveDelivery(cod, '10:02 AM', {
      orderId: codId,
      cashCollectedConfirmed: false,
    });
    assert.equal(missingCash.ok, false);
    if (!missingCash.ok) assert.equal(missingCash.reason, 'cod_not_confirmed');

    const done = completeActiveDelivery(cod, '10:03 AM', {
      orderId: codId,
      cashCollectedConfirmed: true,
    });
    assert.equal(done.ok, true);
  });

  it('completing A leaves B running; stale id cannot complete another', () => {
    const a = DEMO_ORDER_REQUESTS[0]!.id;
    const b = DEMO_ORDER_REQUESTS[1]!.id;
    let state = acceptRunning(a);
    state = clearBusyOrder(acceptDemoOrder(state, b, true).next);
    const readyA = advanceToCustomerHandoffReady(state, a);
    assert.equal(readyA.ok, true);
    if (!readyA.ok) return;
    state = readyA.next;

    const stale = completeActiveDelivery(state, '10:04 AM', { orderId: 'STALE-ID' });
    assert.equal(stale.ok, false);

    const doneA = completeActiveDelivery(state, '10:05 AM', { orderId: a });
    assert.equal(doneA.ok, true);
    if (!doneA.ok) return;
    state = doneA.next;
    assert.equal(state.runningById[b] != null, true);
    assert.equal(state.runningById[a], undefined);

    const dup = completeActiveDelivery(state, '10:06 AM', { orderId: a });
    assert.equal(dup.ok, false);
  });

  it('QR/pickup verification remains enforced before completion', () => {
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    let state = acceptRunning(orderId);
    const ready = advanceToCustomerHandoffReady(state, orderId);
    assert.equal(ready.ok, true);
    if (!ready.ok) return;
    state = ready.next;
    const delivery = state.runningById[orderId]!;
    const stripped = {
      ...delivery,
      previewPickupVerified: false,
      pickupVerifiedAt: undefined,
      pickupVerifyMethod: undefined,
    };
    state = {
      ...state,
      runningById: {
        ...state.runningById,
        [orderId]: stripped,
      },
      activeDelivery: state.activeDelivery?.id === orderId ? stripped : state.activeDelivery,
    };
    const blocked = completeActiveDelivery(state, '10:07 AM', { orderId });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.reason, 'pickup_unverified');
  });
});
