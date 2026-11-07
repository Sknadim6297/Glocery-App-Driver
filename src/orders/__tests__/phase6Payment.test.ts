import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DEMO_ORDER_REQUESTS } from '../../constants/dashboardDemo';
import {
  createInitialCodLedger,
  recordCodCollection,
} from '../../finance/codLedger';
import { formatPaise } from '../../finance/money';
import {
  calculateOrderBill,
  getPricingReadinessReport,
  resolveCollectDisplayLabel,
} from '../billPricing';
import {
  acceptDemoOrder,
  activateOrderFeedOnCheckIn,
  advanceToCustomerHandoffReady,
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

function withHandoffReady(orderIndex = 0) {
  let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
  const orderId = DEMO_ORDER_REQUESTS[orderIndex]!.id;
  const accepted = acceptDemoOrder(state, orderId, true);
  assert.equal(accepted.ok, true);
  if (!accepted.ok) throw new Error('accept failed');
  const ready = advanceToCustomerHandoffReady(clearBusyOrder(accepted.next), orderId);
  assert.equal(ready.ok, true);
  if (!ready.ok) throw new Error(ready.reason);
  return { state: ready.next, orderId };
}

function attachResolvedPricing(
  state: DemoOrdersSnapshot,
  orderId: string,
): DemoOrdersSnapshot {
  const active = state.runningById[orderId]!;
  const items = (active.items ?? []).map((item) => ({
    ...item,
    unitPricePaise: 1000,
  }));
  return syncSnapshotDerivedFields({
    ...state,
    runningById: {
      ...state.runningById,
      [orderId]: {
        ...active,
        items,
        pricingExtras: {
          deliveryFeePaise: 0,
          packagingFeePaise: 0,
          taxPaise: 0,
          discountPaise: 0,
        },
      },
    },
  });
}

describe('Phase 6 pricing readiness', () => {
  it('reports demo fixtures are ready for adjusted payable; Scan & Pay stays demo-only', () => {
    const report = getPricingReadinessReport();
    assert.equal(report.adjustedPayableReadyOnFixtures, true);
    assert.equal(report.noRejectionCodUsesOriginalCollect, true);
    assert.ok(report.blockers.some((b) => /UPI|DEMO/i.test(b)));
  });

  it('keeps no-rejection COD as verified original collect', () => {
    const bill = calculateOrderBill({
      lines: [{ id: 'a', orderedQuantity: 1, acceptedQuantity: 1, unitPricePaise: null }],
      extras: null,
      payment: 'COD',
      originalCollectAmount: '₹420',
    });
    assert.equal(bill.status, 'no_adjustment');
    const display = resolveCollectDisplayLabel(bill, '₹420');
    assert.equal(display.verifiedPayable, true);
    assert.equal(display.label, '₹420');
  });
});

describe('Phase 6 cash / demo scan-pay / prepaid', () => {
  it('completes original COD with cash exactly once into the COD ledger', () => {
    const { state, orderId } = withHandoffReady(1);
    assert.equal(state.runningById[orderId]!.payment, 'COD');
    const amountPaise = state.runningById[orderId]!.billSnapshot?.finalPayablePaise;
    assert.ok(amountPaise != null);
    const amount = formatPaise(amountPaise!);

    const first = completeActiveDelivery(state, '7:00 PM', {
      orderId,
      paymentMode: 'cash',
      cashCollectedConfirmed: true,
      proofPhotoVerified: true,
    });
    assert.equal(first.ok, true);
    if (!first.ok) return;
    assert.equal(first.historyEntry.paymentMode, 'cash');
    assert.equal(first.historyEntry.payment, 'Cash on delivery');
    assert.equal(first.codCollectionEvent?.collectAmount, amount);
    assert.equal(first.historyEntry.demoPaymentSimulated, undefined);

    let ledger = createInitialCodLedger(false);
    const recorded = recordCodCollection(ledger, {
      orderId,
      storeId: 'store-1',
      storeName: 'Hub',
      collectAmountLabel: amount,
      driverEarningLabel: first.historyEntry.payout,
      collectedAtLabel: '7:00 PM',
    });
    assert.equal(recorded.ok, true);
    if (!recorded.ok) return;
    ledger = recorded.next;

    const dup = recordCodCollection(ledger, {
      orderId,
      storeId: 'store-1',
      storeName: 'Hub',
      collectAmountLabel: amount,
      driverEarningLabel: first.historyEntry.payout,
      collectedAtLabel: '7:01 PM',
    });
    assert.equal(dup.ok, false);
    if (!dup.ok) assert.equal(dup.reason, 'duplicate');
  });

  it('blocks payment when adjusted COD pricing is unresolved', () => {
    let { state, orderId } = withHandoffReady(1);
    // Strip fixture prices to simulate incomplete backend pricing on rejection.
    const active = state.runningById[orderId]!;
    state = syncSnapshotDerivedFields({
      ...state,
      runningById: {
        ...state.runningById,
        [orderId]: {
          ...active,
          items: (active.items ?? []).map((item) => {
            const { unitPricePaise: _removed, unitPriceLabel: _label, ...rest } = item;
            return rest;
          }),
          pricingExtras: undefined,
          originalBillPaise: undefined,
        },
      },
    });
    state = ensurePieceReviewDraft(state, orderId).next;
    const item = state.runningById[orderId]!.items![0]!;
    state = setPieceReviewItemQty(state, orderId, item.id, Math.max(0, item.qty - 1)).next;
    state = setPieceRejectionReason(state, orderId, item.id, {
      reason: 'customer_refused',
    }).next;
    state = confirmPieceReview(state, orderId).next;
    assert.equal(state.runningById[orderId]!.billSnapshot?.status, 'unresolved');

    const blocked = completeActiveDelivery(state, '7:05 PM', {
      orderId,
      paymentMode: 'cash',
      cashCollectedConfirmed: true,
      proofPhotoVerified: true,
    });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.reason, 'pricing_unresolved');
  });

  it('uses verified adjusted COD payable for cash and preserves original amount', () => {
    let { state, orderId } = withHandoffReady(1);
    const original = state.runningById[orderId]!.collectAmount!;
    state = attachResolvedPricing(state, orderId);
    const item = state.runningById[orderId]!.items![0]!;
    state = setPieceReviewItemQty(state, orderId, item.id, item.qty - 1).next;
    state = setPieceRejectionReason(state, orderId, item.id, {
      reason: 'quality_issue',
    }).next;
    state = confirmPieceReview(state, orderId).next;
    assert.equal(state.runningById[orderId]!.billSnapshot?.status, 'resolved');
    const payable = state.runningById[orderId]!.billSnapshot!.finalPayablePaise!;

    const done = completeActiveDelivery(state, '7:10 PM', {
      orderId,
      paymentMode: 'cash',
      cashCollectedConfirmed: true,
      proofPhotoVerified: true,
    });
    assert.equal(done.ok, true);
    if (!done.ok) return;
    assert.equal(done.historyEntry.total, formatPaise(payable));
    assert.equal(done.historyEntry.originalCollectAmount, original);
    assert.equal(done.codCollectionEvent?.collectAmount, formatPaise(payable));
    assert.notEqual(done.codCollectionEvent?.collectAmount, done.historyEntry.payout);
  });

  it('demo Scan & Pay requires explicit simulate success; QR alone never marks paid', () => {
    const { state, orderId } = withHandoffReady(1);

    const qrOnly = completeActiveDelivery(state, '7:15 PM', {
      orderId,
      paymentMode: 'demo_scan_pay',
      demoScanPayConfirmed: false,
      proofPhotoVerified: true,
    });
    assert.equal(qrOnly.ok, false);
    if (!qrOnly.ok) assert.equal(qrOnly.reason, 'demo_payment_not_confirmed');

    const simulated = completeActiveDelivery(state, '7:16 PM', {
      orderId,
      paymentMode: 'demo_scan_pay',
      demoScanPayConfirmed: true,
      proofPhotoVerified: true,
    });
    assert.equal(simulated.ok, true);
    if (!simulated.ok) return;
    assert.equal(simulated.historyEntry.paymentMode, 'demo_scan_pay');
    assert.equal(simulated.historyEntry.demoPaymentSimulated, true);
    assert.equal(simulated.historyEntry.payment, 'Demo Scan & Pay (simulated)');
    assert.equal(simulated.codCollectionEvent, undefined);
  });

  it('does not write COD ledger for simulated digital payment', () => {
    const { state, orderId } = withHandoffReady(1);
    const done = completeActiveDelivery(state, '7:20 PM', {
      orderId,
      paymentMode: 'demo_scan_pay',
      demoScanPayConfirmed: true,
      proofPhotoVerified: true,
    });
    assert.equal(done.ok, true);
    if (!done.ok) return;
    assert.equal(done.codCollectionEvent, undefined);

    const ledgerAttempt = recordCodCollection(createInitialCodLedger(false), {
      orderId,
      storeId: 'store-1',
      storeName: 'Hub',
      collectAmountLabel: state.runningById[orderId]!.collectAmount!,
      collectedAtLabel: '7:20 PM',
    });
    // Explicit cash recording is still possible only if caller invents it —
    // completion path must not emit the event. Here we assert completion had none.
    assert.equal(done.codCollectionEvent, undefined);
    // Sanity: ledger still empty until cash path
    assert.equal(ledgerAttempt.ok, true);
  });

  it('prepaid shows already-paid path with pending refund reconciliation and no COD entry', () => {
    let { state, orderId } = withHandoffReady(0);
    assert.equal(state.runningById[orderId]!.payment, 'Prepaid');

    // Force a prepaid rejection with resolved pricing for reconciliation flag
    state = attachResolvedPricing(state, orderId);
    const item = state.runningById[orderId]!.items![0]!;
    state = setPieceReviewItemQty(state, orderId, item.id, 0).next;
    state = setPieceRejectionReason(state, orderId, item.id, {
      reason: 'damaged_item',
    }).next;
    // Keep at least one accepted item so delivery is not all_rejected
    const other = state.runningById[orderId]!.items![1];
    if (other) {
      state = setPieceReviewItemQty(state, orderId, other.id, other.qty).next;
    }
    state = confirmPieceReview(state, orderId).next;
    assert.equal(state.runningById[orderId]!.billSnapshot?.prepaidReconciliationNeeded, true);

    const done = completeActiveDelivery(state, '7:25 PM', {
      orderId,
      paymentMode: 'prepaid',
      proofPhotoVerified: true,
    });
    assert.equal(done.ok, true);
    if (!done.ok) return;
    assert.equal(done.historyEntry.paymentMode, 'prepaid');
    assert.equal(done.historyEntry.payment, 'Online');
    assert.equal(done.historyEntry.prepaidReconciliationNeeded, true);
    assert.equal(done.codCollectionEvent, undefined);
  });

  it('isolates payment completion across running orders and never requires OTP', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const a = DEMO_ORDER_REQUESTS[0]!.id;
    const b = DEMO_ORDER_REQUESTS[1]!.id;
    for (const id of [a, b]) {
      state = clearBusyOrder(acceptDemoOrder(state, id, true).next);
      const ready = advanceToCustomerHandoffReady(state, id);
      assert.equal(ready.ok, true, id);
      if (!ready.ok) return;
      state = ready.next;
    }

    const doneA = completeActiveDelivery(state, '7:30 PM', {
      orderId: a,
      paymentMode: 'prepaid',
      proofPhotoVerified: true,
    });
    assert.equal(doneA.ok, true);
    if (!doneA.ok) return;
    assert.equal(doneA.next.runningById[a], undefined);
    assert.ok(doneA.next.runningById[b]);
    assert.equal(doneA.codCollectionEvent, undefined);

    const doneB = completeActiveDelivery(doneA.next, '7:31 PM', {
      orderId: b,
      paymentMode: 'cash',
      cashCollectedConfirmed: true,
      proofPhotoVerified: true,
    });
    assert.equal(doneB.ok, true);
    if (!doneB.ok) return;
    assert.ok(doneB.codCollectionEvent);
    assert.equal(doneB.next.runningById[b], undefined);
  });
});
