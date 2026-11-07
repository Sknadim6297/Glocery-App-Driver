import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { getAssignedOrderDetails } from '../../constants/assignedOrderDemo';
import {
  DEMO_ORDER_REQUESTS,
  type DemoOrderRequest,
} from '../../constants/dashboardDemo';
import {
  acceptDemoOrder,
  activateOrderFeedOnCheckIn,
  advanceDeliveryStage,
  advanceReturnStage,
  advanceToCustomerHandoffReady,
  advanceToEnRouteWithPickupGates,
  clearBusyOrder,
  completeActiveDelivery,
  completeReturnToStore,
  confirmCustomerPayment,
  confirmPieceReview,
  confirmProofPhotos,
  countRunningOrders,
  createInitialDemoOrders,
  ensurePieceReviewDraft,
  addProofPhoto,
  reportDeliveryIssue,
  seedAvailableOrdersForTests,
  selectRunningOrder,
  setPieceRejectionReason,
  setPieceReviewItemQty,
  startReturnToStore,
  verifyActiveDeliveryBag,
} from '../demoOrderState';

function withCheckedInFeed() {
  return activateOrderFeedOnCheckIn(createInitialDemoOrders());
}

function makeSyntheticRequest(id: string, index: number): DemoOrderRequest {
  return {
    id,
    pickup: `Synthetic Hub ${index}`,
    pickupAddress: `Bay ${index}`,
    dropoff: `Drop ${index}`,
    customerName: `Customer ${index}`,
    customerPhone: `+91980000${String(1000 + index).slice(-4)}`,
    storePhone: '+913473245100',
    distance: '1.0 km',
    payout: '₹50',
    eta: '10 min',
    payment: index % 2 === 0 ? 'Prepaid' : 'COD',
    collectAmount: index % 2 === 0 ? undefined : '₹200',
    itemCount: 1,
    itemsSummary: '1 item',
    status: 'Assigned',
    storeAssigned: true,
  };
}

function acceptMany(count: number) {
  let state = withCheckedInFeed();
  const extras: DemoOrderRequest[] = [];
  for (let i = 0; i < count; i += 1) {
    const existing = DEMO_ORDER_REQUESTS[i];
    if (existing) {
      extras.push({ ...existing });
    } else {
      extras.push(makeSyntheticRequest(`SYN-RUN-${String(i).padStart(3, '0')}`, i));
    }
  }
  // Replace available with the full batch so refresh suppression does not matter.
  state = seedAvailableOrdersForTests(
    { ...state, available: [] },
    extras,
  );

  const acceptedIds: string[] = [];
  for (const order of extras) {
    const result = acceptDemoOrder(state, order.id, true);
    assert.equal(result.ok, true, `accept ${order.id}`);
    if (!result.ok) return { state, acceptedIds };
    state = clearBusyOrder(result.next);
    acceptedIds.push(order.id);
  }
  return { state, acceptedIds };
}

describe('Step 2A multi-order state architecture', () => {
  it('accepts 2 distinct orders without clearing the first', () => {
    const { state, acceptedIds } = acceptMany(2);
    assert.equal(acceptedIds.length, 2);
    assert.equal(countRunningOrders(state), 2);
    assert.deepEqual(state.runningOrderIds, acceptedIds);
    assert.ok(state.runningById[acceptedIds[0]!]);
    assert.ok(state.runningById[acceptedIds[1]!]);
    assert.equal(state.selectedOrderId, acceptedIds[1]);
    assert.equal(state.activeDelivery?.id, acceptedIds[1]);
    assert.equal(state.runningById[acceptedIds[0]!]?.stage, 'arrived_pickup');
  });

  it('accepts 5 distinct orders with accurate running count', () => {
    const { state, acceptedIds } = acceptMany(5);
    assert.equal(acceptedIds.length, 5);
    assert.equal(countRunningOrders(state), 5);
    assert.equal(state.runningOrderIds.length, 5);
    for (const id of acceptedIds) {
      assert.ok(state.runningById[id], id);
    }
  });

  it('accepts 10+ distinct orders with no fixed maximum', () => {
    const { state, acceptedIds } = acceptMany(12);
    assert.equal(acceptedIds.length, 12);
    assert.equal(countRunningOrders(state), 12);
    assert.equal(Object.keys(state.runningById).length, 12);
  });

  it('rejects duplicate acceptance of the same order', () => {
    let state = withCheckedInFeed();
    const id = DEMO_ORDER_REQUESTS[0]!.id;
    const first = acceptDemoOrder(state, id, true);
    assert.equal(first.ok, true);
    if (!first.ok) return;
    state = clearBusyOrder(first.next);

    const again = acceptDemoOrder(
      seedAvailableOrdersForTests(state, [{ ...DEMO_ORDER_REQUESTS[0]! }]),
      id,
      true,
    );
    assert.equal(again.ok, false);
    if (again.ok) return;
    assert.equal(again.reason, 'already_accepted');
    assert.equal(countRunningOrders(again.next), 1);
  });

  it('isolates QR / 4-digit verification per order', () => {
    const { state: multi, acceptedIds } = acceptMany(2);
    const a = acceptedIds[0]!;
    const b = acceptedIds[1]!;
    let state = multi;

    assert.equal(state.runningById[a]?.stage, 'arrived_pickup');
    assert.equal(state.runningById[b]?.stage, 'arrived_pickup');

    const detailsA = getAssignedOrderDetails(a)!;
    const detailsB = getAssignedOrderDetails(b)!;

    const typedBox = verifyActiveDeliveryBag(state, a, detailsA.pickupBoxNumber);
    assert.equal(typedBox.ok, true);
    if (!typedBox.ok) return;
    assert.equal(typedBox.method, 'box_code');
    state = typedBox.next;
    assert.equal(state.runningById[a]?.previewPickupVerified, true);
    assert.equal(state.runningById[b]?.previewPickupVerified, false);

    const dup = verifyActiveDeliveryBag(state, a, detailsA.pickupBoxNumber);
    assert.equal(dup.ok, false);
    if (!dup.ok) assert.equal(dup.reason, 'already_verified');

    const cross = verifyActiveDeliveryBag(state, b, detailsA.pickupQrPayload);
    assert.equal(cross.ok, false);
    if (!cross.ok) assert.equal(cross.reason, 'wrong_order');

    const crossBox = verifyActiveDeliveryBag(state, b, detailsA.pickupBoxNumber);
    assert.equal(crossBox.ok, false);
    if (!crossBox.ok) assert.equal(crossBox.reason, 'wrong_order');

    const qrB = verifyActiveDeliveryBag(state, b, detailsB.pickupQrPayload);
    assert.equal(qrB.ok, true);
    if (!qrB.ok) return;
    state = qrB.next;
    assert.equal(state.runningById[a]?.previewPickupVerified, true);
    assert.equal(state.runningById[b]?.previewPickupVerified, true);
  });

  it('isolates piece review and proof photo state per order', () => {
    let state = withCheckedInFeed();
    const a = DEMO_ORDER_REQUESTS[0]!.id;
    const b = DEMO_ORDER_REQUESTS[1]!.id;

    for (const id of [a, b]) {
      const accepted = acceptDemoOrder(state, id, true);
      assert.equal(accepted.ok, true);
      if (!accepted.ok) return;
      state = clearBusyOrder(accepted.next);
    }

    for (const id of [a, b]) {
      const walked = advanceToEnRouteWithPickupGates(state, id);
      assert.equal(walked.ok, true, id);
      if (!walked.ok) return;
      state = walked.next;
      state = clearBusyOrder(advanceDeliveryStage(state, id).next);
    }

    assert.equal(state.runningById[a]?.stage, 'arrived_customer');
    assert.equal(state.runningById[b]?.stage, 'arrived_customer');

    const draftA = ensurePieceReviewDraft(state, a);
    assert.equal(draftA.ok, true);
    if (!draftA.ok) return;
    state = draftA.next;
    const itemA = state.runningById[a]!.items![0]!;
    const reducedQty = Math.max(0, itemA.qty - 1);
    state = setPieceReviewItemQty(state, a, itemA.id, reducedQty).next;
    if (reducedQty < itemA.qty) {
      state = setPieceRejectionReason(state, a, itemA.id, {
        reason: 'quality_issue',
      }).next;
    }
    state = confirmPieceReview(state, a).next;

    assert.equal(state.runningById[a]?.pieceReviewConfirmed, true);
    assert.equal(state.runningById[b]?.pieceReviewConfirmed, false);
    assert.equal(state.runningById[b]?.pieceReviewDraft, undefined);

    const payA = confirmCustomerPayment(
      state,
      a,
      state.runningById[a]!.payment === 'Prepaid'
        ? { paymentMode: 'prepaid' }
        : { paymentMode: 'cash', cashCollectedConfirmed: true },
    );
    assert.equal(payA.ok, true);
    state = payA.next;
    assert.equal(state.runningById[a]?.customerPaymentConfirmed, true);
    assert.equal(Boolean(state.runningById[b]?.customerPaymentConfirmed), false);

    state = addProofPhoto(state, a, 'file://proof-a-1.jpg').next;
    state = confirmProofPhotos(state, a).next;
    assert.equal(state.runningById[a]?.proofPhotoConfirmed, true);
    assert.equal(state.runningById[a]?.proofPhotoDraft?.length, 1);
    assert.equal(state.runningById[b]?.proofPhotoConfirmed, false);
    assert.equal(state.runningById[b]?.proofPhotoDraft, undefined);

    state = ensurePieceReviewDraft(state, b).next;
    state = confirmPieceReview(state, b).next;
    const payB = confirmCustomerPayment(
      state,
      b,
      state.runningById[b]!.payment === 'Prepaid'
        ? { paymentMode: 'prepaid' }
        : { paymentMode: 'cash', cashCollectedConfirmed: true },
    );
    assert.equal(payB.ok, true);
    state = payB.next;
    state = addProofPhoto(state, b, 'file://proof-b-1.jpg').next;
    assert.equal(state.runningById[a]?.proofPhotoDraft?.[0]?.uri, 'file://proof-a-1.jpg');
    assert.equal(state.runningById[b]?.proofPhotoDraft?.[0]?.uri, 'file://proof-b-1.jpg');
  });

  it('switching selection preserves all running order states', () => {
    const { state: multi, acceptedIds } = acceptMany(3);
    const [a, b, c] = acceptedIds;
    let state = multi;

    const boxA = getAssignedOrderDetails(a!)!.pickupBoxNumber;
    state = verifyActiveDeliveryBag(state, a!, boxA).next;
    state = clearBusyOrder(advanceDeliveryStage(state, a!).next);
    assert.equal(state.runningById[a!]?.stage, 'picked_up');

    const selectedB = selectRunningOrder(state, b!);
    assert.equal(selectedB.ok, true);
    state = selectedB.next;
    assert.equal(state.selectedOrderId, b);
    assert.equal(state.activeDelivery?.id, b);
    assert.equal(state.runningById[a!]?.stage, 'picked_up');
    assert.equal(state.runningById[b!]?.stage, 'arrived_pickup');
    assert.equal(state.runningById[c!]?.stage, 'arrived_pickup');

    const invalid = selectRunningOrder(state, 'NOT-REAL');
    assert.equal(invalid.ok, false);
    assert.equal(invalid.next.selectedOrderId, b);
    assert.equal(invalid.next.activeDelivery?.id, b);

    // Idempotent re-select must return the same snapshot reference (no render loop).
    const again = selectRunningOrder(state, b!);
    assert.equal(again.ok, true);
    assert.equal(again.next, state);
  });

  it('completing one order does not remove another', () => {
    let state = withCheckedInFeed();
    const a = DEMO_ORDER_REQUESTS[0]!.id;
    const b = DEMO_ORDER_REQUESTS[1]!.id;
    for (const id of [a, b]) {
      const accepted = acceptDemoOrder(state, id, true);
      assert.equal(accepted.ok, true);
      if (!accepted.ok) return;
      state = clearBusyOrder(accepted.next);
    }

    const walkedA = advanceToCustomerHandoffReady(state, a);
    assert.equal(walkedA.ok, true);
    if (!walkedA.ok) return;
    state = walkedA.next;

    const doneA = completeActiveDelivery(state, '1:00 PM', {
      orderId: a,
      proofPhotoVerified: true,
    });
    assert.equal(doneA.ok, true);
    if (!doneA.ok) return;
    state = doneA.next;

    assert.equal(countRunningOrders(state), 1);
    assert.equal(state.runningById[a], undefined);
    assert.ok(state.runningById[b]);
    assert.equal(state.selectedOrderId, b);
    assert.ok(state.history.some((entry) => entry.id === a && entry.status === 'completed'));
  });

  it('returning one order does not remove another', () => {
    let state = withCheckedInFeed();
    const a = DEMO_ORDER_REQUESTS[0]!.id;
    const b = DEMO_ORDER_REQUESTS[1]!.id;
    for (const id of [a, b]) {
      const accepted = acceptDemoOrder(state, id, true);
      assert.equal(accepted.ok, true);
      if (!accepted.ok) return;
      state = clearBusyOrder(accepted.next);
    }

    const walkedA = advanceToEnRouteWithPickupGates(state, a);
    assert.equal(walkedA.ok, true);
    if (!walkedA.ok) return;
    state = walkedA.next;

    const reported = reportDeliveryIssue(state, {
      orderId: a,
      reason: 'customer_refused',
    });
    assert.equal(reported.ok, true);
    if (!reported.ok) return;
    state = reported.next;

    const started = startReturnToStore(state, a);
    assert.equal(started.ok, true);
    if (!started.ok) return;
    state = clearBusyOrder(started.next);
    state = clearBusyOrder(advanceReturnStage(state, a).next);
    state = clearBusyOrder(advanceReturnStage(state, a).next);
    assert.equal(state.runningById[a]?.returnFlow?.stage, 'arrived_at_store');

    const returned = completeReturnToStore(state, '2:00 PM', {
      orderId: a,
      handoverConfirmed: true,
    });
    assert.equal(returned.ok, true);
    if (!returned.ok) return;
    state = returned.next;

    assert.equal(countRunningOrders(state), 1);
    assert.equal(state.runningById[a], undefined);
    assert.ok(state.runningById[b]);
    assert.ok(state.history.some((entry) => entry.id === a && entry.status === 'returned'));
  });

  it('rejects mutations for nonexistent or wrong-order ids without changing selection', () => {
    const { state: multi, acceptedIds } = acceptMany(2);
    const selected = multi.selectedOrderId;
    const badAdvance = advanceDeliveryStage(multi, 'MISSING-ORDER');
    assert.equal(badAdvance.ok, false);
    if (!badAdvance.ok) assert.equal(badAdvance.reason, 'wrong_order');
    assert.equal(badAdvance.next.selectedOrderId, selected);
    assert.deepEqual(badAdvance.next.runningOrderIds, acceptedIds);

    const badPiece = ensurePieceReviewDraft(multi, acceptedIds[0]!);
    // Order still at accepted stage — not at customer.
    assert.equal(badPiece.ok, false);
    if (!badPiece.ok) assert.equal(badPiece.reason, 'not_at_customer');
    assert.equal(badPiece.next.selectedOrderId, selected);
  });
});
