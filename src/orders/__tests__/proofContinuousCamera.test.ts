import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  DEMO_ORDER_REQUESTS,
  MAX_PROOF_PHOTOS,
  MIN_PROOF_PHOTOS,
} from '../../constants/dashboardDemo';
import {
  acceptDemoOrder,
  activateOrderFeedOnCheckIn,
  advanceToCustomerHandoffReady,
  addProofPhoto,
  clearBusyOrder,
  confirmCustomerPayment,
  confirmPieceReview,
  createInitialDemoOrders,
  ensurePieceReviewDraft,
  removeProofPhoto,
  advanceDeliveryStage,
  advanceToEnRouteWithPickupGates,
} from '../demoOrderState';
import { canOpenProofOfDelivery, listProofPhotos } from '../mockDeliveryServices';

function walkToPaid(orderIndex = 0) {
  let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
  const orderId = DEMO_ORDER_REQUESTS[orderIndex]!.id;
  state = clearBusyOrder(acceptDemoOrder(state, orderId, true).next);
  state = advanceToEnRouteWithPickupGates(state, orderId).next;
  state = clearBusyOrder(advanceDeliveryStage(state, orderId).next);
  state = ensurePieceReviewDraft(state, orderId).next;
  state = confirmPieceReview(state, orderId).next;
  const delivery = state.runningById[orderId]!;
  state = confirmCustomerPayment(
    state,
    orderId,
    delivery.payment === 'Prepaid'
      ? { paymentMode: 'prepaid' }
      : { paymentMode: 'cash', cashCollectedConfirmed: true },
  ).next;
  return { state: clearBusyOrder(state), orderId };
}

describe('Continuous multi-photo proof camera', () => {
  it('keeps a single CameraView session API and continuous capture UX', () => {
    const source = readFileSync(join(__dirname, '../../app/delivery/proof-of-delivery.tsx'), 'utf8');
    assert.match(source, /from 'expo-camera'/);
    assert.match(source, /CameraView/);
    assert.match(source, /takePictureAsync/);
    assert.match(source, /proof-capture/);
    assert.match(source, /proof-camera-done/);
    assert.match(source, /viewMode/);
    assert.equal(source.includes('expo-image-picker'), false);
    assert.equal(source.includes('launchCameraAsync'), false);
  });

  it('does not reopen image-picker and does not require Delivery OTP', () => {
    const source = readFileSync(join(__dirname, '../../app/delivery/proof-of-delivery.tsx'), 'utf8');
    assert.equal(/\botp\b/i.test(source), false);
    assert.equal(/ImagePicker/i.test(source), false);
  });

  it('payment gates camera access; photos stay order-scoped up to max 3', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    state = clearBusyOrder(acceptDemoOrder(state, orderId, true).next);
    state = advanceToEnRouteWithPickupGates(state, orderId).next;
    state = clearBusyOrder(advanceDeliveryStage(state, orderId).next);
    assert.equal(canOpenProofOfDelivery(state.runningById[orderId]!), false);

    const paid = walkToPaid(0);
    state = paid.state;
    assert.equal(canOpenProofOfDelivery(state.runningById[orderId]!), true);

    state = addProofPhoto(state, orderId, 'file://a.jpg').next;
    state = addProofPhoto(state, orderId, 'file://b.jpg').next;
    state = addProofPhoto(state, orderId, 'file://c.jpg').next;
    assert.equal(listProofPhotos(state.runningById[orderId]!).length, MAX_PROOF_PHOTOS);
    const blocked = addProofPhoto(state, orderId, 'file://d.jpg');
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.reason, 'max_photos');

    const firstId = listProofPhotos(state.runningById[orderId]!)[0]!.id;
    state = removeProofPhoto(state, orderId, firstId).next;
    assert.equal(listProofPhotos(state.runningById[orderId]!).length, MAX_PROOF_PHOTOS - 1);
    assert.ok(MIN_PROOF_PHOTOS >= 1);
  });

  it('isolates photos across running orders', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const a = DEMO_ORDER_REQUESTS[0]!.id;
    const b = DEMO_ORDER_REQUESTS[1]!.id;
    state = clearBusyOrder(acceptDemoOrder(state, a, true).next);
    state = clearBusyOrder(acceptDemoOrder(state, b, true).next);
    const readyA = advanceToCustomerHandoffReady(state, a);
    assert.equal(readyA.ok, true);
    if (!readyA.ok) return;
    state = readyA.next;
    // Order A already has a proof from handoff helper; Order B must remain empty until paid+photo.
    assert.ok(listProofPhotos(state.runningById[a]!).length >= 1);
    assert.equal(Boolean(state.runningById[b]?.customerPaymentConfirmed), false);
    assert.equal(listProofPhotos(state.runningById[b]!).length, 0);
  });
});
