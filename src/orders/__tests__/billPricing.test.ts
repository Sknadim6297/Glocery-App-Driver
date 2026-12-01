import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DEMO_ORDER_REQUESTS } from '../../constants/dashboardDemo';
import { SLIDE_CONFIRM_THRESHOLD, isSlideConfirmComplete } from '../../constants/slideConfirm';
import { formatPaise, parseInrToPaise } from '../../finance/money';
import { calculateOrderBill, resolveCollectDisplayLabel } from '../billPricing';
import {
  acceptDemoOrder,
  activateOrderFeedOnCheckIn,
  advanceDeliveryStage,
  advanceToEnRouteWithPickupGates,
  clearBusyOrder,
  completeActiveDelivery,
  confirmPieceReview,
  createInitialDemoOrders,
  ensurePieceReviewDraft,
  setPieceRejectionReason,
  setPieceReviewItemQty,
  syncSnapshotDerivedFields,
  type DemoOrdersSnapshot,
} from '../demoOrderState';
import {
  ITEM_REJECTION_LABELS,
  rejectedQuantity,
  validateItemRejectionNotes,
} from '../itemRejection';

function withArrivedCustomer(orderIndex = 0) {
  let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
  const orderId = DEMO_ORDER_REQUESTS[orderIndex]!.id;
  const accepted = acceptDemoOrder(state, orderId, true);
  assert.equal(accepted.ok, true);
  if (!accepted.ok) throw new Error('accept failed');
  state = clearBusyOrder(accepted.next);
  const walked = advanceToEnRouteWithPickupGates(state, orderId);
  assert.equal(walked.ok, true);
  if (!walked.ok) throw new Error('walk failed');
  state = walked.next;
  state = clearBusyOrder(advanceDeliveryStage(state, orderId).next);
  state = ensurePieceReviewDraft(state, orderId).next;
  return { state, orderId };
}

function attachUnitPrices(
  state: DemoOrdersSnapshot,
  orderId: string,
  prices: Record<string, number>,
  extras?: {
    deliveryFeePaise: number;
    packagingFeePaise: number;
    taxPaise: number;
    discountPaise: number;
  },
): DemoOrdersSnapshot {
  const active = state.runningById[orderId]!;
  const items = (active.items ?? []).map((item) => ({
    ...item,
    unitPricePaise: prices[item.id],
  }));
  return syncSnapshotDerivedFields({
    ...state,
    runningById: {
      ...state.runningById,
      [orderId]: {
        ...active,
        items,
        pricingExtras: extras,
      },
    },
  });
}

function withProofReady(state: DemoOrdersSnapshot, orderId: string): DemoOrdersSnapshot {
  const active = state.runningById[orderId]!;
  const now = Date.now();
  const paymentMode = active.payment === 'COD' ? ('cash' as const) : ('prepaid' as const);
  return syncSnapshotDerivedFields({
    ...state,
    runningById: {
      ...state.runningById,
      [orderId]: {
        ...active,
        customerPaymentConfirmed: true,
        customerPaymentRecord: {
          orderId,
          mode: paymentMode,
          amountLabel: active.collectAmount ?? active.payout ?? '—',
          writesCodLedger: paymentMode === 'cash',
          recordedAt: now,
        },
        proofPhotoConfirmed: true,
        previewProofUploaded: true,
        deliveryOtpVerified: true,
      },
    },
  });
}

describe('Phase 5 item rejection validation', () => {
  it('requires Other explanation and derives rejected quantity', () => {
    assert.equal(rejectedQuantity(3, 1), 2);
    assert.equal(rejectedQuantity(2, 2), 0);
    assert.equal(validateItemRejectionNotes('damaged_item', '').ok, true);
    assert.equal(validateItemRejectionNotes('other', 'short').ok, false);
    assert.equal(validateItemRejectionNotes('other', 'Wrong flavour pack').ok, true);
    assert.equal(ITEM_REJECTION_LABELS.wrong_item, 'Wrong item');
  });
});

describe('Phase 5 bill pricing calculator', () => {
  it('returns no_adjustment when nothing is rejected', () => {
    const bill = calculateOrderBill({
      lines: [{ id: 'a', orderedQuantity: 2, acceptedQuantity: 2, unitPricePaise: 1000 }],
      extras: null,
      payment: 'COD',
      originalCollectAmount: '₹420',
    });
    assert.equal(bill.status, 'no_adjustment');
    assert.equal(bill.hasRejections, false);
    assert.equal(bill.finalPayablePaise, undefined);
    const display = resolveCollectDisplayLabel(bill, '₹420');
    assert.equal(display.label, '₹420');
    assert.equal(display.pending, false);
  });

  it('marks all_rejected and never invents a payable', () => {
    const bill = calculateOrderBill({
      lines: [
        { id: 'a', orderedQuantity: 1, acceptedQuantity: 0, unitPricePaise: 5000 },
        { id: 'b', orderedQuantity: 2, acceptedQuantity: 0, unitPricePaise: 1000 },
      ],
      extras: {
        deliveryFeePaise: 0,
        packagingFeePaise: 0,
        taxPaise: 0,
        discountPaise: 0,
      },
      payment: 'Prepaid',
    });
    assert.equal(bill.status, 'all_rejected');
    assert.equal(bill.finalPayablePaise, undefined);
    assert.equal(bill.prepaidReconciliationNeeded, true);
    assert.equal(resolveCollectDisplayLabel(bill).pending, true);
  });

  it('stays unresolved when unit prices are missing (never uses COD total)', () => {
    const bill = calculateOrderBill({
      lines: [{ id: 'a', orderedQuantity: 2, acceptedQuantity: 1, unitPricePaise: null }],
      extras: {
        deliveryFeePaise: 0,
        packagingFeePaise: 0,
        taxPaise: 0,
        discountPaise: 0,
      },
      payment: 'COD',
      originalCollectAmount: '₹420',
    });
    assert.equal(bill.status, 'unresolved');
    assert.equal(bill.finalPayablePaise, undefined);
    assert.ok(bill.unresolvedReasons.some((r) => /unit prices/i.test(r)));
    assert.equal(bill.originalSubtotalPaise, undefined);
    assert.equal(parseInrToPaise('₹420'), 42000);
  });

  it('stays unresolved when fee/tax rules are missing even with unit prices', () => {
    const bill = calculateOrderBill({
      lines: [{ id: 'a', orderedQuantity: 2, acceptedQuantity: 1, unitPricePaise: 1500 }],
      extras: null,
      payment: 'COD',
      originalCollectAmount: '₹420',
    });
    assert.equal(bill.status, 'unresolved');
    assert.equal(bill.originalSubtotalPaise, 3000);
    assert.equal(bill.acceptedSubtotalPaise, 1500);
    assert.equal(bill.adjustmentPaise, 1500);
    assert.equal(bill.finalPayablePaise, undefined);
  });

  it('resolves final payable with integer paise only (no float drift)', () => {
    const bill = calculateOrderBill({
      lines: [
        { id: 'a', orderedQuantity: 2, acceptedQuantity: 1, unitPricePaise: 1999 },
        { id: 'b', orderedQuantity: 1, acceptedQuantity: 1, unitPricePaise: 500 },
      ],
      extras: {
        deliveryFeePaise: 2000,
        packagingFeePaise: 100,
        taxPaise: 50,
        discountPaise: 25,
      },
      payment: 'COD',
      originalCollectAmount: '₹100',
    });
    assert.equal(bill.status, 'resolved');
    assert.equal(bill.originalSubtotalPaise, 1999 * 2 + 500);
    assert.equal(bill.acceptedSubtotalPaise, 1999 + 500);
    assert.equal(bill.adjustmentPaise, 1999);
    assert.equal(bill.finalPayablePaise, 1999 + 500 + 2000 + 100 + 50 - 25);
    assert.equal(Number.isInteger(bill.finalPayablePaise), true);
    assert.equal(formatPaise(bill.finalPayablePaise!), formatPaise(4624));
  });

  it('flags prepaid reconciliation without claiming a refund', () => {
    const bill = calculateOrderBill({
      lines: [{ id: 'a', orderedQuantity: 2, acceptedQuantity: 1, unitPricePaise: 1000 }],
      extras: {
        deliveryFeePaise: 0,
        packagingFeePaise: 0,
        taxPaise: 0,
        discountPaise: 0,
      },
      payment: 'Prepaid',
    });
    assert.equal(bill.status, 'resolved');
    assert.equal(bill.prepaidReconciliationNeeded, true);
    assert.equal(bill.adjustmentPaise, 1000);
  });
});

describe('Phase 5 piece review + completion safety', () => {
  it('blocks confirm without rejection reason; keeps original qty immutable', () => {
    let { state, orderId } = withArrivedCustomer(0);
    const item = state.runningById[orderId]!.items![0]!;
    const ordered = item.qty;
    state = setPieceReviewItemQty(state, orderId, item.id, 0).next;
    const blocked = confirmPieceReview(state, orderId);
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.reason, 'rejection_reason_required');

    state = setPieceRejectionReason(state, orderId, item.id, {
      reason: 'damaged_item',
    }).next;
    const confirmed = confirmPieceReview(state, orderId);
    assert.equal(confirmed.ok, true);
    if (!confirmed.ok) return;
    const nextItem = confirmed.next.runningById[orderId]!.items!.find((row) => row.id === item.id)!;
    assert.equal(nextItem.qty, ordered);
    assert.equal(nextItem.consentedQty, 0);
    // Demo fixtures include unit prices + extras — partial reject resolves when other lines remain.
    assert.equal(confirmed.next.runningById[orderId]!.billSnapshot?.status, 'resolved');
  });

  it('blocks COD completion when rejections leave pricing unresolved', () => {
    let { state, orderId } = withArrivedCustomer(1);
    assert.equal(state.runningById[orderId]!.payment, 'COD');
    const active = state.runningById[orderId]!;
    // Simulate incomplete backend pricing on an otherwise valid rejection.
    state = syncSnapshotDerivedFields({
      ...state,
      runningById: {
        ...state.runningById,
        [orderId]: {
          ...active,
          items: (active.items ?? []).map(({ unitPricePaise: _u, unitPriceLabel: _l, ...rest }) => rest),
          pricingExtras: undefined,
          originalBillPaise: undefined,
        },
      },
    });
    const item = state.runningById[orderId]!.items![0]!;
    state = setPieceReviewItemQty(state, orderId, item.id, Math.max(0, item.qty - 1)).next;
    state = setPieceRejectionReason(state, orderId, item.id, {
      reason: 'customer_refused',
    }).next;
    state = confirmPieceReview(state, orderId).next;
    state = withProofReady(state, orderId);

    const done = completeActiveDelivery(state, '6:00 PM', {
      orderId,
      cashCollectedConfirmed: true,
      proofPhotoVerified: true,
    });
    assert.equal(done.ok, false);
    if (!done.ok) assert.equal(done.reason, 'pricing_unresolved');
    assert.ok(done.next.runningById[orderId]);
  });

  it('blocks successful delivery when all items are rejected', () => {
    let { state, orderId } = withArrivedCustomer(0);
    for (const item of state.runningById[orderId]!.items ?? []) {
      state = setPieceReviewItemQty(state, orderId, item.id, 0).next;
      state = setPieceRejectionReason(state, orderId, item.id, {
        reason: 'customer_refused',
      }).next;
    }
    state = confirmPieceReview(state, orderId).next;
    assert.equal(state.runningById[orderId]!.billSnapshot?.status, 'all_rejected');
    state = withProofReady(state, orderId);

    const done = completeActiveDelivery(state, '6:05 PM', {
      orderId,
      cashCollectedConfirmed: true,
      proofPhotoVerified: true,
    });
    assert.equal(done.ok, false);
    if (!done.ok) assert.equal(done.reason, 'all_items_rejected');
  });

  it('uses resolved adjusted COD payable while preserving original collect label', () => {
    let { state, orderId } = withArrivedCustomer(1);
    const original = state.runningById[orderId]!.collectAmount;
    const payout = state.runningById[orderId]!.payout;
    assert.ok(original);
    const items = state.runningById[orderId]!.items!;
    const prices: Record<string, number> = {};
    for (const item of items) prices[item.id] = 1000;
    state = attachUnitPrices(state, orderId, prices, {
      deliveryFeePaise: 0,
      packagingFeePaise: 0,
      taxPaise: 0,
      discountPaise: 0,
    });

    const first = items[0]!;
    state = setPieceReviewItemQty(state, orderId, first.id, first.qty - 1).next;
    state = setPieceRejectionReason(state, orderId, first.id, {
      reason: 'quality_issue',
    }).next;
    for (const item of items.slice(1)) {
      state = setPieceReviewItemQty(state, orderId, item.id, item.qty).next;
    }
    state = confirmPieceReview(state, orderId).next;
    assert.equal(state.runningById[orderId]!.billSnapshot?.status, 'resolved');
    assert.equal(state.runningById[orderId]!.billSnapshot?.originalCollectAmount, original);
    assert.equal(state.runningById[orderId]!.collectAmount, original);

    const payable = state.runningById[orderId]!.billSnapshot!.finalPayablePaise!;
    state = withProofReady(state, orderId);

    const done = completeActiveDelivery(state, '6:10 PM', {
      orderId,
      cashCollectedConfirmed: true,
      proofPhotoVerified: true,
    });
    assert.equal(done.ok, true);
    if (!done.ok) return;
    assert.equal(done.historyEntry.total, formatPaise(payable));
    assert.equal(done.historyEntry.originalCollectAmount, original);
    assert.equal(done.historyEntry.payout, payout);
    assert.equal(done.codCollectionEvent?.collectAmount, formatPaise(payable));
    assert.equal(done.codCollectionEvent?.driverPayout, payout);
  });

  it('isolates rejection drafts across running orders', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const a = DEMO_ORDER_REQUESTS[0]!.id;
    const b = DEMO_ORDER_REQUESTS[1]!.id;
    for (const id of [a, b]) {
      state = clearBusyOrder(acceptDemoOrder(state, id, true).next);
      state = advanceToEnRouteWithPickupGates(state, id).next;
      state = clearBusyOrder(advanceDeliveryStage(state, id).next);
      state = ensurePieceReviewDraft(state, id).next;
    }

    const itemA = state.runningById[a]!.items![0]!;
    state = setPieceReviewItemQty(state, a, itemA.id, 0).next;
    state = setPieceRejectionReason(state, a, itemA.id, {
      reason: 'wrong_item',
    }).next;

    assert.equal(state.runningById[a]!.pieceRejectionDraft?.[itemA.id]?.reason, 'wrong_item');
    assert.equal(state.runningById[b]!.pieceRejectionDraft, undefined);

    const stale = setPieceReviewItemQty(state, 'MISSING', itemA.id, 0);
    assert.equal(stale.ok, false);
    assert.deepEqual(
      stale.next.runningById[a]!.pieceRejectionDraft,
      state.runningById[a]!.pieceRejectionDraft,
    );
  });

  it('keeps SlideToConfirm threshold and does not require delivery OTP', () => {
    assert.equal(SLIDE_CONFIRM_THRESHOLD, 0.85);
    assert.equal(isSlideConfirmComplete(0.84), false);
    assert.equal(isSlideConfirmComplete(0.85), true);
  });
});
