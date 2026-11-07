import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  DEMO_ORDER_REQUESTS,
  type DemoOrderRequest,
} from '../../constants/dashboardDemo';
import { SLIDE_CONFIRM_THRESHOLD } from '../../constants/slideConfirm';
import {
  checkInDemoDuty,
  checkOutDemoDuty,
  clearDutyBusy,
  createInitialDemoDuty,
  simulateAdminApproval,
  submitDemoRegistration,
} from '../../duty/demoDutyState';
import {
  createInitialCodLedger,
  recordCodCollection,
} from '../../finance/codLedger';
import { buildEarningsSummary } from '../../finance/earnings';
import { parseInrToPaise } from '../../finance/money';
import {
  acceptDemoOrder,
  activateOrderFeedOnCheckIn,
  advanceDeliveryStage,
  advanceReturnStage,
  advanceToCustomerHandoffReady,
  clearBusyOrder,
  completeActiveDelivery,
  completeReturnToStore,
  confirmPieceReview,
  createInitialDemoOrders,
  reportDeliveryIssue,
  seedAvailableOrdersForTests,
  selectRunningOrder,
  setPieceRejectionReason,
  setPieceReviewItemQty,
  startReturnToStore,
  syncSnapshotDerivedFields,
  type DemoOrdersSnapshot,
} from '../demoOrderState';
import {
  canRevealCustomerDeliveryDetails,
  formatOfferDropoffPreview,
  isPickupVerifiedPreview,
} from '../mockDeliveryServices';

function makeStressRequest(id: string, index: number): DemoOrderRequest {
  const template = DEMO_ORDER_REQUESTS[index % DEMO_ORDER_REQUESTS.length]!;
  return {
    ...template,
    id,
    storeAssigned: true,
    offerDeadlineAt: undefined,
  };
}

/** Ensure synthetic ids still have local pickup gates + at least one line item. */
function ensurePickupAndItems(
  state: DemoOrdersSnapshot,
  orderId: string,
  index: number,
): DemoOrdersSnapshot {
  const active = state.runningById[orderId];
  if (!active) return state;
  const box = String(1000 + (index % 9000)).padStart(4, '0');
  return {
    ...state,
    runningById: {
      ...state.runningById,
      [orderId]: {
        ...active,
        pickupBoxNumber: active.pickupBoxNumber ?? box,
        pickupQrPayload: active.pickupQrPayload ?? `MB-PICKUP-${orderId}`,
        items:
          active.items && active.items.length > 0
            ? active.items
            : [
                {
                  id: `${orderId}-line-1`,
                  name: 'Demo item',
                  qty: 1,
                  consentedQty: 1,
                },
              ],
        itemCount: active.items?.length ? active.itemCount : 1,
      },
    },
  };
}

function withManyRunning(count: number): {
  state: DemoOrdersSnapshot;
  ids: string[];
} {
  let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
  const extras: DemoOrderRequest[] = [];
  for (let i = 0; i < count; i += 1) {
    const existing = DEMO_ORDER_REQUESTS[i];
    extras.push(
      existing
        ? { ...existing, offerDeadlineAt: undefined }
        : makeStressRequest(`STRESS-${String(i + 1).padStart(3, '0')}`, i),
    );
  }
  state = seedAvailableOrdersForTests({ ...state, available: [] }, extras);
  const ids: string[] = [];
  for (let i = 0; i < extras.length; i += 1) {
    const order = extras[i]!;
    const accepted = acceptDemoOrder(state, order.id, true);
    assert.equal(accepted.ok, true, order.id);
    if (!accepted.ok) throw new Error(`accept ${order.id}`);
    state = clearBusyOrder(accepted.next);
    state = ensurePickupAndItems(state, order.id, i);
    ids.push(order.id);
  }
  return { state, ids };
}

describe('Phase 8 — advance cannot bypass completion gates', () => {
  it('blocks arrived_customer → delivered via advanceDeliveryStage', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    state = clearBusyOrder(acceptDemoOrder(state, orderId, true).next);
    const ready = advanceToCustomerHandoffReady(state, orderId);
    assert.equal(ready.ok, true);
    if (!ready.ok) return;
    state = ready.next;

    const bypass = advanceDeliveryStage(state, orderId);
    assert.equal(bypass.ok, false);
    if (!bypass.ok) assert.equal(bypass.reason, 'invalid');
    assert.ok(bypass.next.runningById[orderId]);
    assert.equal(bypass.next.runningById[orderId]!.stage, 'arrived_customer');
    assert.equal(
      bypass.next.history.some((h) => h.id === orderId && h.status === 'completed'),
      false,
    );

    const done = completeActiveDelivery(state, '9:00 AM', {
      orderId,
      paymentMode: 'prepaid',
      proofPhotoVerified: true,
    });
    assert.equal(done.ok, true);
  });
});

describe('Phase 8 — offer privacy (pre-pickup)', () => {
  it('masks street dropoff on offers; never exposes phone', () => {
    const order = DEMO_ORDER_REQUESTS[0]!;
    assert.ok(order.dropoff.includes('Road') || order.dropoff.length > 8);
    const preview = formatOfferDropoffPreview(order);
    assert.equal(preview.includes(order.dropoff), false);
    assert.match(preview, /^Area ·/);

    const cardSource = readFileSync(
      join(__dirname, '../../components/orders/OrderOfferCard.tsx'),
      'utf8',
    );
    assert.equal(cardSource.includes('order.dropoff'), false);
    assert.equal(cardSource.includes('customerPhone'), false);
    assert.match(cardSource, /formatOfferDropoffPreview/);
  });

  it('keeps customer details locked until confirm pickup on running delivery', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const orderId = DEMO_ORDER_REQUESTS[1]!.id;
    state = clearBusyOrder(acceptDemoOrder(state, orderId, true).next);
    const delivery = state.runningById[orderId]!;
    assert.equal(isPickupVerifiedPreview(delivery), false);
    assert.equal(canRevealCustomerDeliveryDetails(delivery), false);
  });
});

describe('Phase 8 — multi-order stress (10+ running)', () => {
  it('isolates complete / return / reject / payment across 10 orders', () => {
    let { state, ids } = withManyRunning(10);
    assert.equal(state.runningOrderIds.length, 10);

    const [a, b, c, d, ...rest] = ids;
    assert.ok(a && b && c && d);

    // Bring four orders to handoff; leave others untouched at pickup.
    for (const id of [a, b, c, d]) {
      const ready = advanceToCustomerHandoffReady(state, id);
      assert.equal(ready.ok, true, id);
      if (!ready.ok) return;
      state = ready.next;
    }

    // Reject items on C (pricing unresolved for COD if applicable).
    const cDelivery = state.runningById[c]!;
    const item = cDelivery.items?.[0];
    if (item && cDelivery.payment === 'COD') {
      state = setPieceReviewItemQty(state, c, item.id, Math.max(0, item.qty - 1)).next;
      state = setPieceRejectionReason(state, c, item.id, {
        reason: 'quality_issue',
      }).next;
      state = confirmPieceReview(state, c).next;
    } else if (item) {
      // Prepaid: reject one line but keep another accepted when possible
      state = attachPrices(state, c);
      state = setPieceReviewItemQty(state, c, item.id, 0).next;
      state = setPieceRejectionReason(state, c, item.id, {
        reason: 'damaged_item',
      }).next;
      const other = state.runningById[c]!.items?.find((line) => line.id !== item.id);
      if (other) {
        state = setPieceReviewItemQty(state, c, other.id, other.qty).next;
      }
      state = confirmPieceReview(state, c).next;
    }

    // Snapshot B before mutating A
    const beforeB = structuredClone(state.runningById[b]!);
    state = selectRunningOrder(state, b).next;

    // Complete prepaid-capable A (force prepaid path if COD by using cash)
    const paymentA =
      state.runningById[a]!.payment === 'COD'
        ? ({
            paymentMode: 'cash' as const,
            cashCollectedConfirmed: true,
          } as const)
        : ({ paymentMode: 'prepaid' as const } as const);

    const doneA = completeActiveDelivery(state, '9:10 AM', {
      orderId: a,
      ...paymentA,
      proofPhotoVerified: true,
      now: Date.now(),
    });
    assert.equal(doneA.ok, true);
    if (!doneA.ok) return;
    state = doneA.next;
    assert.equal(state.runningById[a], undefined);
    assert.equal(state.runningOrderIds.length, 9);
    assert.equal(state.selectedOrderId, b);
    assert.deepEqual(state.runningById[b]!.proofPhotoDraft, beforeB.proofPhotoDraft);
    assert.deepEqual(state.runningById[b]!.items, beforeB.items);

    // Return D
    state = reportDeliveryIssue(state, {
      orderId: d,
      reason: 'customer_refused',
    }).next;
    state = clearBusyOrder(startReturnToStore(state, d).next);
    assert.ok(state.runningById[d]!.returnFlow);
    // Advance return to handover
    let cursor = state;
    for (let i = 0; i < 4; i += 1) {
      const step = advanceReturnStage(cursor, d);
      if (step.ok) cursor = clearBusyOrder(step.next);
    }
    state = cursor;
    const returned = completeReturnToStore(state, '9:15 AM', {
      orderId: d,
      handoverConfirmed: true,
    });
    assert.equal(returned.ok, true);
    if (!returned.ok) return;
    state = returned.next;
    assert.equal(state.runningById[d], undefined);
    assert.equal(returned.historyEntry.earningsCredited, false);
    assert.notEqual(returned.historyEntry.status, 'completed');

    // B still runnable and unchanged in isolation from C
    assert.ok(state.runningById[b]);
    assert.ok(state.runningById[c]);
    assert.ok(rest.every((id) => state.runningById[id]));

    // Checkout blocked while running remain
    assert.ok(state.runningOrderIds.length > 0);
    let duty = simulateAdminApproval(submitDemoRegistration(createInitialDemoDuty()));
    const checkedIn = checkInDemoDuty(duty, {
      timeLabel: '9:00 AM',
      slideProgress: 1,
    });
    assert.equal(checkedIn.ok, true);
    if (!checkedIn.ok) return;
    duty = clearDutyBusy(checkedIn.next);
    const blockedCheckout = checkOutDemoDuty(duty, {
      hasActiveDelivery: true,
      timeLabel: '9:30 AM',
    });
    assert.equal(blockedCheckout.ok, false);
    if (!blockedCheckout.ok) assert.equal(blockedCheckout.reason, 'active_delivery');

    // Stale id fails safely
    const stale = completeActiveDelivery(state, '9:20 AM', {
      orderId: a,
      paymentMode: 'prepaid',
      proofPhotoVerified: true,
    });
    assert.equal(stale.ok, false);

    // Earnings: only successful completed (A), not returned D
    const summary = buildEarningsSummary(state.history, Date.now());
    const creditedIds = state.history
      .filter((h) => h.earningsCredited === true)
      .map((h) => h.id);
    assert.ok(creditedIds.includes(a));
    assert.equal(creditedIds.includes(d), false);
    assert.ok(summary.completedDeliveryCount >= 1);
  });
});

describe('Phase 8 — financial integrity smoke', () => {
  it('COD cash once; prepaid and demo scan never write cash ledger from completion', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const prepaidId = DEMO_ORDER_REQUESTS[0]!.id;
    const codId = DEMO_ORDER_REQUESTS[1]!.id;

    state = clearBusyOrder(acceptDemoOrder(state, prepaidId, true).next);
    state = clearBusyOrder(acceptDemoOrder(state, codId, true).next);
    state = advanceToCustomerHandoffReady(state, prepaidId).next;
    state = advanceToCustomerHandoffReady(state, codId).next;

    const prepaidDone = completeActiveDelivery(state, '10:00 AM', {
      orderId: prepaidId,
      paymentMode: 'prepaid',
      proofPhotoVerified: true,
    });
    assert.equal(prepaidDone.ok, true);
    if (!prepaidDone.ok) return;
    assert.equal(prepaidDone.codCollectionEvent, undefined);

    const demoDone = completeActiveDelivery(prepaidDone.next, '10:01 AM', {
      orderId: codId,
      paymentMode: 'demo_scan_pay',
      demoScanPayConfirmed: true,
      proofPhotoVerified: true,
    });
    assert.equal(demoDone.ok, true);
    if (!demoDone.ok) return;
    assert.equal(demoDone.codCollectionEvent, undefined);

    // Fresh COD for cash path
    let cashState = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    cashState = clearBusyOrder(acceptDemoOrder(cashState, codId, true).next);
    cashState = advanceToCustomerHandoffReady(cashState, codId).next;
    const amount = cashState.runningById[codId]!.collectAmount!;
    const cashDone = completeActiveDelivery(cashState, '10:05 AM', {
      orderId: codId,
      paymentMode: 'cash',
      cashCollectedConfirmed: true,
      proofPhotoVerified: true,
    });
    assert.equal(cashDone.ok, true);
    if (!cashDone.ok) return;
    assert.ok(cashDone.codCollectionEvent);

    let ledger = createInitialCodLedger(false);
    const first = recordCodCollection(ledger, {
      orderId: codId,
      storeId: 'store-1',
      storeName: 'Hub',
      collectAmountLabel: amount,
      driverEarningLabel: cashDone.historyEntry.payout,
      collectedAtLabel: '10:05 AM',
    });
    assert.equal(first.ok, true);
    if (!first.ok) return;
    const dup = recordCodCollection(first.next, {
      orderId: codId,
      storeId: 'store-1',
      storeName: 'Hub',
      collectAmountLabel: amount,
      collectedAtLabel: '10:06 AM',
    });
    assert.equal(dup.ok, false);
    if (!dup.ok) assert.equal(dup.reason, 'duplicate');

    const payoutPaise = parseInrToPaise(cashDone.historyEntry.payout);
    assert.ok(payoutPaise != null && payoutPaise > 0);
  });
});

describe('Phase 8 — gesture / worklet regression guard', () => {
  it('SlideToConfirm worklet stays free of JS helper calls', () => {
    assert.equal(SLIDE_CONFIRM_THRESHOLD, 0.85);
    const source = readFileSync(
      join(__dirname, '../../components/ui/SlideToConfirm.tsx'),
      'utf8',
    );
    assert.match(source, /const SLIDE_THRESHOLD = SLIDE_CONFIRM_THRESHOLD/);
    const onEnd = source.slice(source.indexOf('.onEnd(() => {'), source.indexOf('const thumbStyle'));
    assert.equal(onEnd.includes('isSlideConfirmComplete'), false);
    assert.match(onEnd, /progress >= SLIDE_THRESHOLD/);
    assert.match(source, /reduceMotion/);
    assert.match(source, /a11y-confirm/);
  });
});

function attachPrices(state: DemoOrdersSnapshot, orderId: string): DemoOrdersSnapshot {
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
