import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DEMO_ORDER_REQUESTS, getArrivedCustomerCtaLabel } from '../../constants/dashboardDemo';
import {
  acceptDemoOrder,
  activateOrderFeedOnCheckIn,
  advanceDeliveryStage,
  advanceToCustomerHandoffReady,
  advanceToEnRouteWithPickupGates,
  addProofPhoto,
  clearBusyOrder,
  completeActiveDelivery,
  confirmCustomerPayment,
  confirmPieceReview,
  confirmProofPhotos,
  createInitialDemoOrders,
  ensurePieceReviewDraft,
  markDeliveryOtpVerified,
} from '../demoOrderState';
import { evaluateDeliveryCompletionReadiness } from '../deliveryCompletion';
import {
  canOpenCompleteDelivery,
  canOpenProofOfDelivery as canOpenProofPreview,
} from '../mockDeliveryServices';

function walkToPieceReview(orderIndex = 0) {
  let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
  const orderId = DEMO_ORDER_REQUESTS[orderIndex]!.id;
  state = clearBusyOrder(acceptDemoOrder(state, orderId, true).next);
  state = advanceToEnRouteWithPickupGates(state, orderId).next;
  state = clearBusyOrder(advanceDeliveryStage(state, orderId).next);
  state = ensurePieceReviewDraft(state, orderId).next;
  state = confirmPieceReview(state, orderId).next;
  return { state: clearBusyOrder(state), orderId };
}

describe('Payment-first delivery sequence', () => {
  it('1. CTA order is Review → Confirm Payment → Take Product Photos → Final Review', () => {
    const { state, orderId } = walkToPieceReview(0);
    let delivery = state.runningById[orderId]!;
    assert.equal(getArrivedCustomerCtaLabel(delivery), 'Confirm Payment');

    const paid = confirmCustomerPayment(
      state,
      orderId,
      delivery.payment === 'Prepaid'
        ? { paymentMode: 'prepaid' }
        : { paymentMode: 'cash', cashCollectedConfirmed: true },
    );
    assert.equal(paid.ok, true);
    delivery = paid.next.runningById[orderId]!;
    assert.equal(getArrivedCustomerCtaLabel(delivery), 'Take Product Photos');
    assert.equal(canOpenProofPreview(delivery), true);

    let next = addProofPhoto(paid.next, orderId, 'file://proof.jpg').next;
    next = confirmProofPhotos(next, orderId).next;
    delivery = next.runningById[orderId]!;
    assert.equal(getArrivedCustomerCtaLabel(delivery), 'Final Delivery Review');
    assert.equal(canOpenCompleteDelivery(delivery), false);

    next = markDeliveryOtpVerified(next, orderId).next;
    delivery = next.runningById[orderId]!;
    assert.equal(canOpenCompleteDelivery(delivery), true);
  });

  it('2. payment blocked until item review confirmed', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    state = clearBusyOrder(acceptDemoOrder(state, orderId, true).next);
    state = advanceToEnRouteWithPickupGates(state, orderId).next;
    state = clearBusyOrder(advanceDeliveryStage(state, orderId).next);

    const blocked = confirmCustomerPayment(state, orderId, { paymentMode: 'prepaid' });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.reason, 'piece_review_required');
  });

  it('3. photo blocked until payment confirmed', () => {
    const { state, orderId } = walkToPieceReview(0);
    assert.equal(canOpenProofPreview(state.runningById[orderId]!), false);
    const blocked = addProofPhoto(state, orderId, 'file://proof.jpg');
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.reason, 'payment_required');
  });

  it('4. cash payment success does not complete or credit earnings', () => {
    const { state, orderId } = walkToPieceReview(1);
    const beforeHistory = state.history.length;
    const paid = confirmCustomerPayment(state, orderId, {
      paymentMode: 'cash',
      cashCollectedConfirmed: true,
    });
    assert.equal(paid.ok, true);
    if (!paid.ok) return;
    assert.equal(paid.record.writesCodLedger, true);
    assert.equal(paid.next.runningById[orderId]?.customerPaymentConfirmed, true);
    assert.equal(paid.next.history.length, beforeHistory);
    assert.ok(paid.next.runningById[orderId]);
  });

  it('5. demo scan requires explicit success; QR alone is not enough', () => {
    const { state, orderId } = walkToPieceReview(1);
    const qrOnly = confirmCustomerPayment(state, orderId, {
      paymentMode: 'demo_scan_pay',
      demoScanPayConfirmed: false,
    });
    assert.equal(qrOnly.ok, false);
    if (!qrOnly.ok) assert.equal(qrOnly.reason, 'demo_payment_not_confirmed');

    const ok = confirmCustomerPayment(state, orderId, {
      paymentMode: 'demo_scan_pay',
      demoScanPayConfirmed: true,
    });
    assert.equal(ok.ok, true);
    if (!ok.ok) return;
    assert.equal(ok.record.writesCodLedger, false);
    assert.equal(ok.record.demoScanPayStatus, 'simulated_success');
  });

  it('6. prepaid acknowledgment advances without collecting again', () => {
    const prepaidIndex = DEMO_ORDER_REQUESTS.findIndex((o) => o.payment === 'Prepaid');
    assert.ok(prepaidIndex >= 0);
    const { state, orderId } = walkToPieceReview(prepaidIndex);
    const paid = confirmCustomerPayment(state, orderId, { paymentMode: 'prepaid' });
    assert.equal(paid.ok, true);
    if (!paid.ok) return;
    assert.equal(paid.record.mode, 'prepaid');
    assert.equal(paid.record.writesCodLedger, false);
  });

  it('8. missing photo blocks Delivered even when payment confirmed', () => {
    const { state, orderId } = walkToPieceReview(0);
    const delivery = state.runningById[orderId]!;
    const paid = confirmCustomerPayment(
      state,
      orderId,
      delivery.payment === 'Prepaid'
        ? { paymentMode: 'prepaid' }
        : { paymentMode: 'cash', cashCollectedConfirmed: true },
    );
    assert.equal(paid.ok, true);
    const readiness = evaluateDeliveryCompletionReadiness(paid.next.runningById[orderId]!);
    assert.equal(readiness.ok, false);
    if (!readiness.ok) {
      assert.ok(readiness.blockers.some((b) => b.code === 'proof_required'));
    }
  });

  it('9. final slide completes once after payment + photos', () => {
    const ready = advanceToCustomerHandoffReady(
      clearBusyOrder(
        acceptDemoOrder(
          activateOrderFeedOnCheckIn(createInitialDemoOrders()),
          DEMO_ORDER_REQUESTS[0]!.id,
          true,
        ).next,
      ),
      DEMO_ORDER_REQUESTS[0]!.id,
    );
    assert.equal(ready.ok, true);
    if (!ready.ok) return;
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    const first = completeActiveDelivery(ready.next, '9:00 PM', { orderId });
    assert.equal(first.ok, true);
    if (!first.ok) return;
    const second = completeActiveDelivery(first.next, '9:01 PM', { orderId });
    assert.equal(second.ok, false);
    if (!second.ok) assert.equal(second.reason, 'already_completed');
  });

  it('10. Order A payment/photos stay isolated from Order B', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const a = DEMO_ORDER_REQUESTS[0]!.id;
    const b = DEMO_ORDER_REQUESTS[1]!.id;
    state = clearBusyOrder(acceptDemoOrder(state, a, true).next);
    state = clearBusyOrder(acceptDemoOrder(state, b, true).next);

    state = advanceToCustomerHandoffReady(state, a).next;
    assert.equal(state.runningById[a]?.customerPaymentConfirmed, true);
    assert.equal(state.runningById[a]?.proofPhotoConfirmed, true);
    assert.equal(Boolean(state.runningById[b]?.customerPaymentConfirmed), false);
    assert.equal(Boolean(state.runningById[b]?.proofPhotoConfirmed), false);
    assert.equal(canOpenProofPreview(state.runningById[b]!), false);
  });
});
