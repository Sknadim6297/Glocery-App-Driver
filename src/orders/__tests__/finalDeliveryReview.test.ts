import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { DEMO_ORDER_REQUESTS, getArrivedCustomerCtaLabel } from '../../constants/dashboardDemo';
import { buildEarningsSummary } from '../../finance/earnings';
import { formatPaise } from '../../finance/money';
import { isProtectedDriverPath } from '../../navigation/driverMenu';
import { buildPaymentBillBreakdown } from '../billPricing';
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
  setPieceRejectionReason,
  setPieceReviewItemQty,
} from '../demoOrderState';
import { evaluateDeliveryCompletionReadiness } from '../deliveryCompletion';
import {
  canOpenCompleteDelivery,
  canOpenFinalDeliveryReview,
  listProofPhotos,
} from '../mockDeliveryServices';
import { deliveryFinalReviewHref } from '../runningOrderNav';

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

function walkToFinalReady(orderIndex = 0) {
  const paid = walkToPaid(orderIndex);
  let state = addProofPhoto(paid.state, paid.orderId, 'file://proof-a.jpg').next;
  state = confirmProofPhotos(state, paid.orderId).next;
  state = markDeliveryOtpVerified(state, paid.orderId).next;
  return { state: clearBusyOrder(state), orderId: paid.orderId };
}

describe('Final Delivery Review', () => {
  it('opens only after payment + proof; CTA becomes Final Delivery Review', () => {
    const { state, orderId } = walkToPaid(0);
    assert.equal(canOpenFinalDeliveryReview(state.runningById[orderId]!), false);
    assert.equal(getArrivedCustomerCtaLabel(state.runningById[orderId]!), 'Take Product Photos');

    const ready = walkToFinalReady(0);
    const delivery = ready.state.runningById[ready.orderId]!;
    assert.equal(canOpenFinalDeliveryReview(delivery), true);
    assert.equal(getArrivedCustomerCtaLabel(delivery), 'Final Delivery Review');
    assert.equal(canOpenCompleteDelivery(delivery), true);
    assert.equal(evaluateDeliveryCompletionReadiness(delivery).ok, true);
  });

  it('shows actual order details, accepted/rejected qty, and verified payment amounts', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const orderId = DEMO_ORDER_REQUESTS[1]!.id; // COD fixture
    state = clearBusyOrder(acceptDemoOrder(state, orderId, true).next);
    state = advanceToEnRouteWithPickupGates(state, orderId).next;
    state = clearBusyOrder(advanceDeliveryStage(state, orderId).next);
    state = ensurePieceReviewDraft(state, orderId).next;
    const item = state.runningById[orderId]!.items![0]!;
    state = setPieceReviewItemQty(state, orderId, item.id, Math.max(0, item.qty - 1)).next;
    state = setPieceRejectionReason(state, orderId, item.id, {
      reason: 'customer_refused',
      notes: '',
    }).next;
    state = confirmPieceReview(state, orderId).next;
    const bill = state.runningById[orderId]!.billSnapshot!;
    assert.ok(bill.finalPayablePaise != null);
    state = confirmCustomerPayment(state, orderId, {
      paymentMode: 'cash',
      cashCollectedConfirmed: true,
    }).next;
    state = addProofPhoto(state, orderId, 'file://a.jpg').next;
    state = addProofPhoto(state, orderId, 'file://b.jpg').next;
    state = confirmProofPhotos(state, orderId).next;
    state = clearBusyOrder(state);

    const delivery = state.runningById[orderId]!;
    const accepted = delivery.items!.find((row) => row.id === item.id)!;
    assert.equal(accepted.consentedQty, item.qty - 1);
    assert.equal(accepted.qty - accepted.consentedQty, 1);
    assert.equal(listProofPhotos(delivery).length, 2);

    const breakdown = buildPaymentBillBreakdown(delivery.billSnapshot, delivery.pricingExtras, {
      paymentSatisfied: true,
    });
    assert.equal(breakdown.pricingAvailable, true);
    assert.equal(breakdown.netTotalPaise, bill.finalPayablePaise);
    assert.equal(breakdown.dueAmountPaise, 0);
    assert.equal(delivery.customerPaymentRecord?.mode, 'cash');
    assert.equal(delivery.customerPaymentRecord?.amountLabel, formatPaise(bill.finalPayablePaise!));
    assert.equal(delivery.id, orderId);
  });

  it('labels cash, demo QR, and prepaid without fabricating payables', () => {
    const cash = walkToFinalReady(1);
    assert.equal(cash.state.runningById[cash.orderId]!.customerPaymentRecord?.mode, 'cash');
    assert.equal(
      cash.state.runningById[cash.orderId]!.customerPaymentRecord?.writesCodLedger,
      true,
    );

    const prepaid = walkToFinalReady(0);
    assert.equal(
      prepaid.state.runningById[prepaid.orderId]!.customerPaymentRecord?.mode,
      'prepaid',
    );
    assert.equal(
      prepaid.state.runningById[prepaid.orderId]!.customerPaymentRecord?.writesCodLedger,
      false,
    );

    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const orderId = DEMO_ORDER_REQUESTS[1]!.id;
    state = clearBusyOrder(acceptDemoOrder(state, orderId, true).next);
    state = advanceToEnRouteWithPickupGates(state, orderId).next;
    state = clearBusyOrder(advanceDeliveryStage(state, orderId).next);
    state = ensurePieceReviewDraft(state, orderId).next;
    state = confirmPieceReview(state, orderId).next;
    const scanned = confirmCustomerPayment(state, orderId, {
      paymentMode: 'demo_scan_pay',
      demoScanPayConfirmed: true,
    });
    assert.equal(scanned.ok, true);
    if (!scanned.ok) return;
    assert.equal(scanned.record.mode, 'demo_scan_pay');
    assert.equal(scanned.record.writesCodLedger, false);
  });

  it('rejects invalid / unpaid route access helpers and isolates multi-order data', () => {
    assert.equal(deliveryFinalReviewHref('ACR148902').pathname, '/delivery/final-review');
    assert.equal(isProtectedDriverPath('/delivery/final-review'), true);

    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const a = DEMO_ORDER_REQUESTS[0]!.id;
    const b = DEMO_ORDER_REQUESTS[1]!.id;
    state = clearBusyOrder(acceptDemoOrder(state, a, true).next);
    state = clearBusyOrder(acceptDemoOrder(state, b, true).next);
    const readyA = advanceToCustomerHandoffReady(state, a);
    assert.equal(readyA.ok, true);
    if (!readyA.ok) return;
    state = readyA.next;
    assert.equal(canOpenFinalDeliveryReview(state.runningById[a]!), true);
    assert.equal(canOpenFinalDeliveryReview(state.runningById[b]!), false);
    assert.ok(listProofPhotos(state.runningById[a]!).length >= 1);
    assert.equal(listProofPhotos(state.runningById[b]!).length, 0);
  });

  it('direct final-review screen cannot bypass gates; requires delivery OTP; uses SlideToConfirm', () => {
    const source = readFileSync(join(__dirname, '../../app/delivery/final-review.tsx'), 'utf8');
    assert.match(source, /SlideToConfirm/);
    assert.match(source, /completeDelivery/);
    assert.match(source, /evaluateDeliveryCompletionReadiness/);
    assert.match(source, /canOpenFinalDeliveryReview/);
    assert.match(source, /deliveryPaymentHref/);
    assert.match(source, /deliveryProofHref/);
    assert.match(source, /verifyDeliveryOtp/);
    assert.match(source, /delivery_otp_required|Delivery OTP is mandatory/i);
    assert.match(source, /Slide to Delivered/);

    const proofSource = readFileSync(
      join(__dirname, '../../app/delivery/proof-of-delivery.tsx'),
      'utf8',
    );
    assert.match(proofSource, /deliveryFinalReviewHref/);

    const activeSource = readFileSync(join(__dirname, '../../app/delivery/active.tsx'), 'utf8');
    assert.match(activeSource, /deliveryFinalReviewHref/);
    assert.equal(activeSource.includes('CompleteDeliveryModal'), false);
  });

  it('duplicate slide blocked; history/earnings/COD once for cash; completing A preserves B', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const a = DEMO_ORDER_REQUESTS[1]!.id; // COD
    const b = DEMO_ORDER_REQUESTS[0]!.id; // prepaid
    state = clearBusyOrder(acceptDemoOrder(state, a, true).next);
    state = clearBusyOrder(acceptDemoOrder(state, b, true).next);
    const readyA = advanceToCustomerHandoffReady(state, a);
    assert.equal(readyA.ok, true);
    if (!readyA.ok) return;
    state = readyA.next;
    const readyB = advanceToCustomerHandoffReady(state, b);
    assert.equal(readyB.ok, true);
    if (!readyB.ok) return;
    state = readyB.next;

    const record = state.runningById[a]!.customerPaymentRecord!;
    const first = completeActiveDelivery(state, undefined, {
      orderId: a,
      paymentMode: record.mode,
      cashCollectedConfirmed: record.writesCodLedger && record.mode === 'cash',
      demoScanPayConfirmed:
        record.mode === 'demo_scan_pay' && record.demoScanPayStatus === 'simulated_success',
    });
    assert.equal(first.ok, true);
    if (!first.ok) return;
    assert.ok(first.codCollectionEvent);
    assert.equal(first.codCollectionEvent?.orderId, a);
    state = clearBusyOrder(first.next);

    const historyForA = state.history.filter((entry) => entry.id === a && entry.status === 'completed');
    assert.equal(historyForA.length, 1);
    assert.ok(state.runningById[b]);
    assert.equal(state.runningById[a], undefined);

    const earnings = buildEarningsSummary(state.history);
    assert.ok(earnings.totalPaise > 0);

    const dup = completeActiveDelivery(state, undefined, {
      orderId: a,
      paymentMode: 'cash',
      cashCollectedConfirmed: true,
    });
    assert.equal(dup.ok, false);
    assert.equal(
      state.history.filter((entry) => entry.id === a && entry.status === 'completed').length,
      1,
    );
  });

  it('preserves failed/return workflow paths and Android back handling hooks', () => {
    const source = readFileSync(join(__dirname, '../../app/delivery/final-review.tsx'), 'utf8');
    assert.match(source, /BackHandler/);
    assert.match(source, /goBackToActive/);
    assert.match(source, /verifyDeliveryOtp/);

    // Failed/return still lives on active — not removed by this feature.
    const activeSource = readFileSync(join(__dirname, '../../app/delivery/active.tsx'), 'utf8');
    assert.match(activeSource, /ReportDeliveryIssueModal/);
    assert.match(activeSource, /startReturn/);
  });
});
