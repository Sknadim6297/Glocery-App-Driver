import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import {
  auditDemoOrderPricing,
  DEMO_ASSIGNED_ORDER_DETAILS,
} from '../../constants/assignedOrderDemo';
import { DEMO_ORDER_REQUESTS } from '../../constants/dashboardDemo';
import { formatPaise, parseInrToPaise } from '../../finance/money';
import {
  buildPaymentBillBreakdown,
} from '../billPricing';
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
  reportDeliveryIssue,
  setPieceRejectionReason,
  setPieceReviewItemQty,
  startReturnToStore,
} from '../demoOrderState';
import { evaluateDeliveryCompletionReadiness } from '../deliveryCompletion';
import {
  deliveryPaymentHref,
  deliveryPaymentReceiptHref,
  deliveryProofHref,
  deliveryScanPayHref,
} from '../runningOrderNav';

function walkToPieceReview(orderIndex = 1) {
  let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
  const orderId = DEMO_ORDER_REQUESTS[orderIndex]!.id;
  state = clearBusyOrder(acceptDemoOrder(state, orderId, true).next);
  state = advanceToEnRouteWithPickupGates(state, orderId).next;
  state = clearBusyOrder(advanceDeliveryStage(state, orderId).next);
  state = ensurePieceReviewDraft(state, orderId).next;
  return { state: clearBusyOrder(state), orderId };
}

describe('Payment workflow upgrade — demo pricing reconciliation', () => {
  it('1. every demo fixture reconciles item subtotal + extras to originalBillPaise', () => {
    for (const orderId of Object.keys(DEMO_ASSIGNED_ORDER_DETAILS)) {
      const audit = auditDemoOrderPricing(orderId);
      assert.ok(audit, orderId);
      assert.equal(audit!.ok, true, `${orderId} ${JSON.stringify(audit)}`);
      assert.equal(audit!.computedBillPaise, audit!.originalBillPaise);
    }
  });

  it('1b. COD collectAmount matches fixture originalBillPaise', () => {
    const cod = DEMO_ORDER_REQUESTS.find((o) => o.payment === 'COD')!;
    const details = DEMO_ASSIGNED_ORDER_DETAILS[cod.id]!;
    assert.equal(parseInrToPaise(cod.collectAmount), details.originalBillPaise);
  });
});

describe('Payment workflow upgrade — bill + payment gates', () => {
  it('2. partial rejection reduces payable; 3. fixed fees unchanged', () => {
    const { state: base, orderId } = walkToPieceReview(1);
    const delivery = base.runningById[orderId]!;
    const extras = delivery.pricingExtras!;
    const potato = delivery.items!.find((i) => i.id === 'i902-1')!;
    // Reject 1 of 2 potatoes (₹40.00 each)
    let state = setPieceReviewItemQty(base, orderId, potato.id, 1).next;
    state = setPieceRejectionReason(state, orderId, potato.id, {
      reason: 'damaged_item',
    }).next;
    state = confirmPieceReview(state, orderId).next;
    const bill = state.runningById[orderId]!.billSnapshot!;
    assert.equal(bill.status, 'resolved');
    assert.equal(bill.adjustmentPaise, 4000);
    assert.equal(
      bill.finalPayablePaise,
      detailsAcceptedPayable(delivery, { [potato.id]: 1 }),
    );
    // Fees from fixture remain the same absolute values.
    assert.equal(extras.deliveryFeePaise, 4000);
    assert.equal(extras.packagingFeePaise, 2000);
    assert.equal(extras.taxPaise, 2500);
    assert.equal(extras.discountPaise, 1000);
  });

  it('4. missing pricing blocks payment confirmation', () => {
    let { state, orderId } = walkToPieceReview(1);
    const active = state.runningById[orderId]!;
    state = {
      ...state,
      runningById: {
        ...state.runningById,
        [orderId]: {
          ...active,
          items: (active.items ?? []).map(({ unitPricePaise: _u, ...rest }) => rest),
          pricingExtras: undefined,
          originalBillPaise: undefined,
        },
      },
    };
    const potato = state.runningById[orderId]!.items![0]!;
    state = setPieceReviewItemQty(state, orderId, potato.id, Math.max(0, potato.qty - 1)).next;
    state = setPieceRejectionReason(state, orderId, potato.id, {
      reason: 'missing_item',
    }).next;
    state = confirmPieceReview(state, orderId).next;
    assert.equal(state.runningById[orderId]!.billSnapshot?.status, 'unresolved');
    const blocked = confirmCustomerPayment(state, orderId, {
      paymentMode: 'cash',
      cashCollectedConfirmed: true,
    });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.reason, 'pricing_unresolved');
  });

  it('5. all items rejected blocks completion', () => {
    let { state, orderId } = walkToPieceReview(1);
    for (const item of state.runningById[orderId]!.items ?? []) {
      state = setPieceReviewItemQty(state, orderId, item.id, 0).next;
      state = setPieceRejectionReason(state, orderId, item.id, {
        reason: 'customer_refused',
      }).next;
    }
    state = confirmPieceReview(state, orderId).next;
    assert.equal(state.runningById[orderId]!.billSnapshot?.status, 'all_rejected');
    const blocked = confirmCustomerPayment(state, orderId, {
      paymentMode: 'cash',
      cashCollectedConfirmed: true,
    });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.reason, 'all_items_rejected');
  });

  it('6. cash payment confirmation does not complete delivery', () => {
    let { state, orderId } = walkToPieceReview(1);
    state = confirmPieceReview(state, orderId).next;
    const beforeHistory = state.history.length;
    const paid = confirmCustomerPayment(state, orderId, {
      paymentMode: 'cash',
      cashCollectedConfirmed: true,
    });
    assert.equal(paid.ok, true);
    if (!paid.ok) return;
    assert.equal(paid.record.mode, 'cash');
    assert.equal(paid.record.writesCodLedger, true);
    assert.equal(paid.next.history.length, beforeHistory);
    assert.ok(paid.next.runningById[orderId]);
    assert.equal(paid.next.runningById[orderId]?.stage, 'arrived_customer');
  });

  it('7–8. QR display alone does not mark paid; demo success/failure events', () => {
    let { state, orderId } = walkToPieceReview(1);
    state = confirmPieceReview(state, orderId).next;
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
    assert.equal(ok.record.demoScanPayStatus, 'simulated_success');
    assert.equal(ok.record.writesCodLedger, false);

    const scanSource = readFileSync(join(__dirname, '../../app/delivery/scan-pay.tsx'), 'utf8');
    assert.match(scanSource, /DEMO PAYMENT — NO REAL MONEY TRANSFER/);
    assert.match(scanSource, /Simulate Payment Success/);
    assert.match(scanSource, /Simulate Payment Failure/);
    assert.equal(scanSource.includes('upi://'), false);
  });

  it('9–10. payment receipt amounts and due amount are zero after success', () => {
    let { state, orderId } = walkToPieceReview(1);
    state = confirmPieceReview(state, orderId).next;
    const bill = state.runningById[orderId]!.billSnapshot!;
    const paid = confirmCustomerPayment(state, orderId, {
      paymentMode: 'cash',
      cashCollectedConfirmed: true,
    });
    assert.equal(paid.ok, true);
    if (!paid.ok) return;
    const breakdown = buildPaymentBillBreakdown(
      paid.next.runningById[orderId]!.billSnapshot,
      paid.next.runningById[orderId]!.pricingExtras,
      { paymentSatisfied: true },
    );
    assert.equal(breakdown.pricingAvailable, true);
    assert.equal(breakdown.netTotalPaise, bill.finalPayablePaise);
    assert.equal(breakdown.dueAmountPaise, 0);
    assert.equal(paid.record.amountPaise, bill.finalPayablePaise);
    assert.equal(paid.record.amountLabel, formatPaise(bill.finalPayablePaise!));
  });

  it('11–12. prepaid no double collection; pending refund when rejected', () => {
    let { state, orderId } = walkToPieceReview(0);
    assert.equal(state.runningById[orderId]!.payment, 'Prepaid');
    const item = state.runningById[orderId]!.items![0]!;
    state = setPieceReviewItemQty(state, orderId, item.id, 0).next;
    state = setPieceRejectionReason(state, orderId, item.id, {
      reason: 'wrong_item',
    }).next;
    state = confirmPieceReview(state, orderId).next;
    const bill = state.runningById[orderId]!.billSnapshot!;
    assert.equal(bill.prepaidReconciliationNeeded, true);
    const paid = confirmCustomerPayment(state, orderId, { paymentMode: 'prepaid' });
    assert.equal(paid.ok, true);
    if (!paid.ok) return;
    assert.equal(paid.record.writesCodLedger, false);
    assert.equal(paid.record.mode, 'prepaid');
    const dup = confirmCustomerPayment(paid.next, orderId, { paymentMode: 'prepaid' });
    assert.equal(dup.ok, false);
    if (!dup.ok) assert.equal(dup.reason, 'already_confirmed');
  });

  it('13–15. continue opens product photos; payment ≠ delivered; photos required', () => {
    assert.equal(deliveryProofHref('ACR148902').pathname, '/delivery/proof-of-delivery');
    assert.equal(deliveryPaymentReceiptHref('ACR148902').pathname, '/delivery/payment-receipt');
    const receiptSource = readFileSync(
      join(__dirname, '../../app/delivery/payment-receipt.tsx'),
      'utf8',
    );
    assert.match(receiptSource, /deliveryProofHref/);
    assert.match(receiptSource, /Continue/);

    let { state, orderId } = walkToPieceReview(1);
    state = confirmPieceReview(state, orderId).next;
    state = confirmCustomerPayment(state, orderId, {
      paymentMode: 'cash',
      cashCollectedConfirmed: true,
    }).next;
    assert.equal(state.runningById[orderId]?.stage, 'arrived_customer');
    const noPhoto = completeActiveDelivery(state, '8:00 PM', {
      orderId,
      paymentMode: 'cash',
      cashCollectedConfirmed: true,
    });
    assert.equal(noPhoto.ok, false);
    if (!noPhoto.ok) assert.equal(noPhoto.reason, 'proof_required');

    state = addProofPhoto(state, orderId, 'file://proof.jpg').next;
    state = confirmProofPhotos(state, orderId).next;
    assert.equal(evaluateDeliveryCompletionReadiness(state.runningById[orderId]!).ok, false);
    state = markDeliveryOtpVerified(state, orderId).next;
    const ready = evaluateDeliveryCompletionReadiness(state.runningById[orderId]!);
    assert.equal(ready.ok, true);
  });

  it('16–17. COD ledger and earnings exactly once on Delivered', () => {
    const ready = advanceToCustomerHandoffReady(
      clearBusyOrder(
        acceptDemoOrder(activateOrderFeedOnCheckIn(createInitialDemoOrders()), DEMO_ORDER_REQUESTS[1]!.id, true)
          .next,
      ),
      DEMO_ORDER_REQUESTS[1]!.id,
    );
    assert.equal(ready.ok, true);
    if (!ready.ok) return;
    const orderId = DEMO_ORDER_REQUESTS[1]!.id;
    const first = completeActiveDelivery(ready.next, '9:00 PM', {
      orderId,
      paymentMode: 'cash',
      cashCollectedConfirmed: true,
    });
    assert.equal(first.ok, true);
    if (!first.ok) return;
    assert.ok(first.codCollectionEvent);
    assert.equal(first.historyEntry.earningsCredited, true);

    const dup = completeActiveDelivery(first.next, '9:01 PM', {
      orderId,
      paymentMode: 'cash',
      cashCollectedConfirmed: true,
    });
    assert.equal(dup.ok, false);
  });

  it('18. multi-order isolation for rejection, payable, and payment', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const a = DEMO_ORDER_REQUESTS[1]!.id;
    const b = DEMO_ORDER_REQUESTS[0]!.id;
    state = clearBusyOrder(acceptDemoOrder(state, a, true).next);
    state = clearBusyOrder(acceptDemoOrder(state, b, true).next);
    state = advanceToEnRouteWithPickupGates(state, a).next;
    state = clearBusyOrder(advanceDeliveryStage(state, a).next);
    state = ensurePieceReviewDraft(state, a).next;
    const potato = state.runningById[a]!.items!.find((i) => i.id === 'i902-1')!;
    state = setPieceReviewItemQty(state, a, potato.id, 1).next;
    state = setPieceRejectionReason(state, a, potato.id, { reason: 'damaged_item' }).next;
    state = confirmPieceReview(state, a).next;
    const payableA = state.runningById[a]!.billSnapshot!.finalPayablePaise!;
    state = confirmCustomerPayment(state, a, {
      paymentMode: 'cash',
      cashCollectedConfirmed: true,
    }).next;

    assert.equal(Boolean(state.runningById[b]?.pieceReviewConfirmed), false);
    assert.equal(Boolean(state.runningById[b]?.customerPaymentConfirmed), false);
    assert.notEqual(state.runningById[b]?.billSnapshot?.finalPayablePaise, payableA);

    const stale = confirmCustomerPayment(state, 'MISSING', {
      paymentMode: 'cash',
      cashCollectedConfirmed: true,
    });
    assert.equal(stale.ok, false);
  });

  it('19. return after payment preserves reconciliation info', () => {
    let { state, orderId } = walkToPieceReview(1);
    state = confirmPieceReview(state, orderId).next;
    state = confirmCustomerPayment(state, orderId, {
      paymentMode: 'cash',
      cashCollectedConfirmed: true,
    }).next;
    const paidAmount = state.runningById[orderId]!.customerPaymentRecord!.amountLabel;
    const reported = reportDeliveryIssue(state, {
      orderId,
      reason: 'customer_refused',
      notes: '',
    });
    assert.equal(reported.ok, true);
    if (!reported.ok) return;
    state = reported.next;
    const started = startReturnToStore(state, orderId);
    assert.equal(started.ok, true);
    if (!started.ok) return;
    state = started.next;
    assert.equal(state.runningById[orderId]?.customerPaymentRecord?.amountLabel, paidAmount);
    assert.ok(state.runningById[orderId]?.returnFlow);
  });

  it('20. payment screens stay OTP-free; completion readiness requires delivery OTP', () => {
    const screenSources = [
      '../../app/delivery/payment.tsx',
      '../../app/delivery/scan-pay.tsx',
      '../../app/delivery/payment-receipt.tsx',
    ];
    for (const rel of screenSources) {
      const source = readFileSync(join(__dirname, rel), 'utf8');
      assert.equal(/\botp\b/i.test(source), false, rel);
    }
    const completion = readFileSync(join(__dirname, '../deliveryCompletion.ts'), 'utf8');
    assert.match(completion, /Delivery OTP is required|delivery_otp_required/i);
    assert.equal(typeof evaluateDeliveryCompletionReadiness, 'function');
    assert.equal(deliveryPaymentHref('X').pathname, '/delivery/payment');
    assert.equal(deliveryScanPayHref('X').pathname, '/delivery/scan-pay');
  });
});

function detailsAcceptedPayable(
  delivery: {
    items?: { id: string; qty: number; unitPricePaise?: number }[];
    pricingExtras?: {
      deliveryFeePaise: number;
      packagingFeePaise: number;
      taxPaise: number;
      discountPaise: number;
    };
  },
  acceptedById: Record<string, number>,
): number {
  let accepted = 0;
  for (const item of delivery.items ?? []) {
    const qty = acceptedById[item.id] ?? item.qty;
    accepted += (item.unitPricePaise ?? 0) * qty;
  }
  const extras = delivery.pricingExtras!;
  return (
    accepted +
    extras.deliveryFeePaise +
    extras.packagingFeePaise +
    extras.taxPaise -
    extras.discountPaise
  );
}
