import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DEMO_ORDER_REQUESTS, getArrivedCustomerCtaLabel } from '../../constants/dashboardDemo';
import { SLIDE_CONFIRM_THRESHOLD } from '../../constants/slideConfirm';
import {
  createInitialCodLedger,
  recordCodCollection,
} from '../../finance/codLedger';
import { buildEarningsSummary } from '../../finance/earnings';
import { parseInrToPaise } from '../../finance/money';
import {
  evaluateDeliveryCompletionReadiness,
  primaryCompletionBlockerMessage,
} from '../deliveryCompletion';
import {
  acceptDemoOrder,
  activateOrderFeedOnCheckIn,
  advanceToCustomerHandoffReady,
  clearBusyOrder,
  completeActiveDelivery,
  confirmPieceReview,
  createInitialDemoOrders,
  reportDeliveryIssue,
  retryActiveDelivery,
  setPieceRejectionReason,
  setPieceReviewItemQty,
  startReturnToStore,
  syncSnapshotDerivedFields,
  type DemoOrdersSnapshot,
} from '../demoOrderState';
import { canOpenCompleteDelivery } from '../mockDeliveryServices';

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

function stripPickupVerification(
  state: DemoOrdersSnapshot,
  orderId: string,
): DemoOrdersSnapshot {
  const active = state.runningById[orderId]!;
  return {
    ...state,
    runningById: {
      ...state.runningById,
      [orderId]: {
        ...active,
        previewPickupVerified: false,
        pickupVerifiedAt: undefined,
      },
    },
  };
}

describe('Phase 7 — Slide to Delivered + completion integrity', () => {
  it('1. successful COD Cash delivery', () => {
    const { state, orderId } = withHandoffReady(1);
    assert.equal(state.runningById[orderId]!.payment, 'COD');
    const done = completeActiveDelivery(state, '8:00 PM', {
      orderId,
      paymentMode: 'cash',
      cashCollectedConfirmed: true,
      proofPhotoVerified: true,
    });
    assert.equal(done.ok, true);
    if (!done.ok) return;
    assert.equal(done.historyEntry.status, 'completed');
    assert.equal(done.historyEntry.paymentMode, 'cash');
    assert.ok(done.codCollectionEvent);
    assert.equal(done.next.runningById[orderId], undefined);
  });

  it('2. successful Demo Scan & Pay delivery', () => {
    const { state, orderId } = withHandoffReady(1);
    const done = completeActiveDelivery(state, '8:01 PM', {
      orderId,
      paymentMode: 'demo_scan_pay',
      demoScanPayConfirmed: true,
      proofPhotoVerified: true,
    });
    assert.equal(done.ok, true);
    if (!done.ok) return;
    assert.equal(done.historyEntry.demoPaymentSimulated, true);
    assert.equal(done.codCollectionEvent, undefined);
  });

  it('3. successful prepaid delivery', () => {
    const { state, orderId } = withHandoffReady(0);
    assert.equal(state.runningById[orderId]!.payment, 'Prepaid');
    const done = completeActiveDelivery(state, '8:02 PM', {
      orderId,
      paymentMode: 'prepaid',
      proofPhotoVerified: true,
    });
    assert.equal(done.ok, true);
    if (!done.ok) return;
    assert.equal(done.historyEntry.paymentMode, 'prepaid');
    assert.equal(done.codCollectionEvent, undefined);
  });

  it('4. completion without OTP (no OTP gate in readiness or reducer)', () => {
    const readinessSource = readFileSync(
      join(__dirname, '../deliveryCompletion.ts'),
      'utf8',
    );
    const reducerSource = readFileSync(join(__dirname, '../demoOrderState.ts'), 'utf8');
    const completeSlice = reducerSource.slice(
      reducerSource.indexOf('export function completeActiveDelivery'),
      reducerSource.indexOf('export function reportDeliveryIssue'),
    );
    // Comments may mention OTP exclusion; assert no OTP *requirement* codes/fields.
    const otpRequirement =
      /\bdeliveryOtp\b|\botpRequired\b|\botpVerified\b|\brequireOtp\b|otp_required|otp_missing|otp_invalid/i;
    assert.equal(otpRequirement.test(readinessSource), false);
    assert.equal(otpRequirement.test(completeSlice), false);

    const { state, orderId } = withHandoffReady(0);
    const done = completeActiveDelivery(state, '8:03 PM', {
      orderId,
      paymentMode: 'prepaid',
      proofPhotoVerified: true,
    });
    assert.equal(done.ok, true);
  });

  it('5. incomplete pickup blocked', () => {
    const { state: ready, orderId } = withHandoffReady(0);
    const state = stripPickupVerification(ready, orderId);
    const readiness = evaluateDeliveryCompletionReadiness(state.runningById[orderId]!);
    assert.equal(readiness.ok, false);
    if (!readiness.ok) {
      assert.ok(readiness.blockers.some((b) => b.code === 'pickup_unverified'));
    }
    const blocked = completeActiveDelivery(state, '8:04 PM', {
      orderId,
      paymentMode: 'prepaid',
      proofPhotoVerified: true,
    });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.reason, 'pickup_unverified');
  });

  it('6. missing arrival blocked', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    state = clearBusyOrder(acceptDemoOrder(state, orderId, true).next);
    // Accept leaves at arrived_pickup / accepted — not arrived_customer
    assert.notEqual(state.runningById[orderId]!.stage, 'arrived_customer');
    const blocked = completeActiveDelivery(state, '8:05 PM', {
      orderId,
      paymentMode: 'prepaid',
      proofPhotoVerified: true,
    });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.reason, 'not_en_route');
  });

  it('7. missing piece review blocked', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    state = clearBusyOrder(acceptDemoOrder(state, orderId, true).next);
    // Verify pickup + advance to arrived_customer without piece review
    let cursor = state;
    // Use handoff helper then strip piece review
    const ready = advanceToCustomerHandoffReady(cursor, orderId);
    assert.equal(ready.ok, true);
    if (!ready.ok) return;
    cursor = ready.next;
    const active = cursor.runningById[orderId]!;
    cursor = {
      ...cursor,
      runningById: {
        ...cursor.runningById,
        [orderId]: {
          ...active,
          pieceReviewConfirmed: false,
          pieceReviewDraft: undefined,
          billSnapshot: undefined,
        },
      },
    };
    const blocked = completeActiveDelivery(cursor, '8:06 PM', {
      orderId,
      paymentMode: 'prepaid',
      proofPhotoVerified: true,
    });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.reason, 'piece_review_required');
  });

  it('8. missing proof blocked', () => {
    const { state: ready, orderId } = withHandoffReady(0);
    const active = ready.runningById[orderId]!;
    const state = {
      ...ready,
      runningById: {
        ...ready.runningById,
        [orderId]: {
          ...active,
          previewProofUploaded: false,
          proofPhotoConfirmed: false,
          proofPhotoDraft: [],
        },
      },
    };
    const blocked = completeActiveDelivery(state, '8:07 PM', {
      orderId,
      paymentMode: 'prepaid',
      // intentionally omit proofPhotoVerified override
    });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.reason, 'proof_required');
  });

  it('9. no accepted items blocked', () => {
    let { state, orderId } = withHandoffReady(0);
    state = attachResolvedPricing(state, orderId);
    for (const item of state.runningById[orderId]!.items ?? []) {
      state = setPieceReviewItemQty(state, orderId, item.id, 0).next;
      state = setPieceRejectionReason(state, orderId, item.id, {
        reason: 'customer_refused',
      }).next;
    }
    state = confirmPieceReview(state, orderId).next;
    assert.equal(canOpenCompleteDelivery(state.runningById[orderId]!), false);
    const blocked = completeActiveDelivery(state, '8:08 PM', {
      orderId,
      paymentMode: 'prepaid',
      proofPhotoVerified: true,
    });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.reason, 'all_items_rejected');
  });

  it('10. unresolved adjusted payable blocked', () => {
    let { state, orderId } = withHandoffReady(1);
    const active = state.runningById[orderId]!;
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
      reason: 'quality_issue',
    }).next;
    state = confirmPieceReview(state, orderId).next;
    assert.equal(state.runningById[orderId]!.billSnapshot?.status, 'unresolved');
    const blocked = completeActiveDelivery(state, '8:09 PM', {
      orderId,
      paymentMode: 'cash',
      cashCollectedConfirmed: true,
      proofPhotoVerified: true,
    });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.reason, 'pricing_unresolved');
  });

  it('11. unconfirmed cash blocked', () => {
    const { state, orderId } = withHandoffReady(1);
    const blocked = completeActiveDelivery(state, '8:10 PM', {
      orderId,
      paymentMode: 'cash',
      cashCollectedConfirmed: false,
      proofPhotoVerified: true,
    });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.reason, 'cod_not_confirmed');
  });

  it('12. QR displayed but demo payment not confirmed blocked', () => {
    const { state, orderId } = withHandoffReady(1);
    const blocked = completeActiveDelivery(state, '8:11 PM', {
      orderId,
      paymentMode: 'demo_scan_pay',
      demoScanPayConfirmed: false,
      proofPhotoVerified: true,
    });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.reason, 'demo_payment_not_confirmed');
  });

  it('13. return-pending blocked', () => {
    let { state, orderId } = withHandoffReady(1);
    state = reportDeliveryIssue(state, {
      orderId,
      reason: 'customer_refused',
    }).next;
    state = clearBusyOrder(startReturnToStore(state, orderId).next);
    assert.ok(state.runningById[orderId]!.returnFlow);
    const blocked = completeActiveDelivery(state, '8:12 PM', {
      orderId,
      paymentMode: 'cash',
      cashCollectedConfirmed: true,
      proofPhotoVerified: true,
    });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.reason, 'return_in_progress');
  });

  it('14. duplicate slide blocked', () => {
    const { state, orderId } = withHandoffReady(0);
    const first = completeActiveDelivery(state, '8:13 PM', {
      orderId,
      paymentMode: 'prepaid',
      proofPhotoVerified: true,
    });
    assert.equal(first.ok, true);
    if (!first.ok) return;
    const dup = completeActiveDelivery(first.next, '8:14 PM', {
      orderId,
      paymentMode: 'prepaid',
      proofPhotoVerified: true,
    });
    assert.equal(dup.ok, false);
    if (!dup.ok) {
      assert.ok(dup.reason === 'already_completed' || dup.reason === 'wrong_order');
    }
  });

  it('15. duplicate COD ledger blocked', () => {
    const { state, orderId } = withHandoffReady(1);
    const amount = state.runningById[orderId]!.collectAmount!;
    const done = completeActiveDelivery(state, '8:15 PM', {
      orderId,
      paymentMode: 'cash',
      cashCollectedConfirmed: true,
      proofPhotoVerified: true,
    });
    assert.equal(done.ok, true);
    if (!done.ok) return;
    assert.ok(done.codCollectionEvent);

    let ledger = createInitialCodLedger(false);
    const first = recordCodCollection(ledger, {
      orderId,
      storeId: 'store-1',
      storeName: 'Hub',
      collectAmountLabel: amount,
      driverEarningLabel: done.historyEntry.payout,
      collectedAtLabel: '8:15 PM',
    });
    assert.equal(first.ok, true);
    if (!first.ok) return;
    const dup = recordCodCollection(first.next, {
      orderId,
      storeId: 'store-1',
      storeName: 'Hub',
      collectAmountLabel: amount,
      driverEarningLabel: done.historyEntry.payout,
      collectedAtLabel: '8:16 PM',
    });
    assert.equal(dup.ok, false);
    if (!dup.ok) assert.equal(dup.reason, 'duplicate');
  });

  it('16. correct History status', () => {
    const { state, orderId } = withHandoffReady(0);
    const done = completeActiveDelivery(state, '8:17 PM', {
      orderId,
      paymentMode: 'prepaid',
      proofPhotoVerified: true,
      now: Date.now(),
    });
    assert.equal(done.ok, true);
    if (!done.ok) return;
    const entry = done.next.history.find((h) => h.id === orderId);
    assert.ok(entry);
    assert.equal(entry!.status, 'completed');
    assert.equal(entry!.source, 'session');
    assert.equal(entry!.earningsCredited, true);
  });

  it('17. earnings exactly once', () => {
    const { state, orderId } = withHandoffReady(0);
    const payout = state.runningById[orderId]!.payout!;
    const payoutPaise = parseInrToPaise(payout);
    assert.ok(payoutPaise != null && payoutPaise > 0);
    const now = Date.now();
    const done = completeActiveDelivery(state, '8:18 PM', {
      orderId,
      paymentMode: 'prepaid',
      proofPhotoVerified: true,
      now,
    });
    assert.equal(done.ok, true);
    if (!done.ok) return;
    const summary = buildEarningsSummary(done.next.history, now);
    const credited = done.next.history.filter(
      (h) => h.id === orderId && h.earningsCredited === true,
    );
    assert.equal(credited.length, 1);
    assert.ok(summary.todayPaise >= payoutPaise!);
  });

  it('18. multi-order isolation', () => {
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

    // Select B, complete A — B selection and payload must stay intact
    state = { ...state, selectedOrderId: b };
    const beforeB = structuredClone(state.runningById[b]!);

    const doneA = completeActiveDelivery(state, '8:19 PM', {
      orderId: a,
      paymentMode: 'prepaid',
      proofPhotoVerified: true,
    });
    assert.equal(doneA.ok, true);
    if (!doneA.ok) return;
    assert.equal(doneA.next.runningById[a], undefined);
    assert.ok(doneA.next.runningById[b]);
    assert.equal(doneA.next.selectedOrderId, b);
    assert.deepEqual(
      {
        payment: doneA.next.runningById[b]!.payment,
        collectAmount: doneA.next.runningById[b]!.collectAmount,
        proofPhotoDraft: doneA.next.runningById[b]!.proofPhotoDraft,
        contactAttempts: doneA.next.runningById[b]!.contactAttempts,
        pieceReviewConfirmed: doneA.next.runningById[b]!.pieceReviewConfirmed,
        items: doneA.next.runningById[b]!.items,
      },
      {
        payment: beforeB.payment,
        collectAmount: beforeB.collectAmount,
        proofPhotoDraft: beforeB.proofPhotoDraft,
        contactAttempts: beforeB.contactAttempts,
        pieceReviewConfirmed: beforeB.pieceReviewConfirmed,
        items: beforeB.items,
      },
    );
  });

  it('19. invalid orderId rejected', () => {
    const { state } = withHandoffReady(0);
    const blocked = completeActiveDelivery(state, '8:20 PM', {
      orderId: 'NOT-A-REAL-ORDER',
      paymentMode: 'prepaid',
      proofPhotoVerified: true,
    });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) {
      assert.ok(blocked.reason === 'wrong_order' || blocked.reason === 'empty');
    }
    // Original running order untouched
    assert.equal(Object.keys(blocked.next.runningById).length, Object.keys(state.runningById).length);
  });

  it('20. Android slider crash regression — worklet uses numeric threshold constant', () => {
    assert.equal(SLIDE_CONFIRM_THRESHOLD, 0.85);
    const source = readFileSync(
      join(__dirname, '../../components/ui/SlideToConfirm.tsx'),
      'utf8',
    );
    assert.match(source, /const SLIDE_THRESHOLD = SLIDE_CONFIRM_THRESHOLD/);
    assert.match(source, /progress >= SLIDE_THRESHOLD/);
    // Guard: worklet onEnd must not call isSlideConfirmComplete (JS helper)
    const onEndBlock = source.slice(source.indexOf('.onEnd(() => {'), source.indexOf('const thumbStyle'));
    assert.equal(onEndBlock.includes('isSlideConfirmComplete'), false);
    assert.equal(getArrivedCustomerCtaLabel({
      pieceReviewConfirmed: true,
      customerPaymentConfirmed: true,
      proofPhotoConfirmed: true,
      previewProofUploaded: false,
    }), 'Final Delivery Review');
    assert.equal(getArrivedCustomerCtaLabel({
      pieceReviewConfirmed: true,
      customerPaymentConfirmed: false,
      proofPhotoConfirmed: false,
      previewProofUploaded: false,
    }), 'Confirm Payment');
    assert.equal(getArrivedCustomerCtaLabel({
      pieceReviewConfirmed: true,
      customerPaymentConfirmed: true,
      proofPhotoConfirmed: false,
      previewProofUploaded: false,
    }), 'Take Product Photos');
  });

  it('retry does not create completion records; return stays running', () => {
    let { state, orderId } = withHandoffReady(1);
    state = reportDeliveryIssue(state, {
      orderId,
      reason: 'customer_unavailable',
    }).next;
    const beforeHistory = state.history.length;
    const retried = retryActiveDelivery(state, orderId);
    assert.equal(retried.ok, true);
    if (!retried.ok) return;
    assert.ok(retried.next.runningById[orderId]);
    assert.equal(retried.next.history.length, beforeHistory);
    assert.equal(
      retried.next.history.some((h) => h.id === orderId && h.status === 'completed'),
      false,
    );
  });

  it('exposes clear readiness messages for UI gates', () => {
    const { state, orderId } = withHandoffReady(0);
    const ok = evaluateDeliveryCompletionReadiness(state.runningById[orderId]!);
    assert.equal(ok.ok, true);
    assert.equal(primaryCompletionBlockerMessage(ok), null);
    assert.equal(canOpenCompleteDelivery(state.runningById[orderId]!), true);

    const midRoute = clearBusyOrder(
      acceptDemoOrder(activateOrderFeedOnCheckIn(createInitialDemoOrders()), orderId, true).next,
    );
    // Advance once if needed so stage is not arrived_customer
    let delivery = midRoute.runningById[orderId]!;
    if (delivery.stage === 'arrived_customer') {
      // shouldn't happen right after accept
    }
    const notReady = evaluateDeliveryCompletionReadiness(delivery);
    assert.equal(notReady.ok, false);
    assert.ok(primaryCompletionBlockerMessage(notReady));
  });
});
