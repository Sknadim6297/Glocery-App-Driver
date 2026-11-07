import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DEMO_ORDER_REQUESTS } from '../../constants/dashboardDemo';
import {
  checkInDemoDuty,
  checkOutDemoDuty,
  clearDutyBusy,
  createInitialDemoDuty,
  simulateAdminApproval,
  submitDemoRegistration,
} from '../../duty/demoDutyState';
import {
  acceptDemoOrder,
  activateOrderFeedOnCheckIn,
  advanceReturnStage,
  advanceToCustomerHandoffReady,
  advanceToEnRouteWithPickupGates,
  clearBusyOrder,
  completeActiveDelivery,
  completeReturnToStore,
  createInitialDemoOrders,
  reportDeliveryIssue,
  startReturnToStore,
} from '../../orders/demoOrderState';
import {
  confirmCashierSettlement,
  createInitialCodLedger,
  evaluateCodCheckoutGate,
  finalizeCodSettlement,
  formatCodAmount,
  getCashInHandPaise,
  getPendingSettlementPaise,
  getSettledAmountPaise,
  hasOutstandingCodCash,
  recordCodCollection,
  recordCodDiscrepancy,
  selectedCollectionsTotalPaise,
  submitCodHandover,
} from '../codLedger';
import { parseInrToPaise, sumPaise } from '../money';

function enRouteCodOrder() {
  let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
  const codId = DEMO_ORDER_REQUESTS[1]!.id;
  const accepted = acceptDemoOrder(state, codId, true);
  assert.equal(accepted.ok, true);
  if (!accepted.ok) return state;
  const walked = advanceToEnRouteWithPickupGates(clearBusyOrder(accepted.next));
  assert.equal(walked.ok, true);
  return walked.ok ? walked.next : state;
}

function handoffReadyCodOrder() {
  let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
  const codId = DEMO_ORDER_REQUESTS[1]!.id;
  const accepted = acceptDemoOrder(state, codId, true);
  assert.equal(accepted.ok, true);
  if (!accepted.ok) return state;
  const ready = advanceToCustomerHandoffReady(clearBusyOrder(accepted.next), codId);
  assert.equal(ready.ok, true);
  return ready.ok ? ready.next : state;
}

describe('money helpers', () => {
  it('parses INR labels to integer paise without float drift', () => {
    assert.equal(parseInrToPaise('₹1,250'), 125000);
    assert.equal(parseInrToPaise('₹420'), 42000);
    assert.equal(parseInrToPaise('₹60'), 6000);
    assert.equal(sumPaise([125000, 6000]), 131000);
    assert.equal(formatCodAmount(125000), '₹1,250.00');
  });
});

describe('Phase 11 COD ledger', () => {
  it('records COD collection only after verified successful delivery path', () => {
    const orders = handoffReadyCodOrder();
    const orderId = orders.activeDelivery!.id;
    const done = completeActiveDelivery(orders, '3:00 PM', {
      cashCollectedConfirmed: true,
      proofPhotoVerified: true,
    });
    assert.equal(done.ok, true);
    if (!done.ok) return;
    assert.ok(done.codCollectionEvent);
    assert.equal(done.codCollectionEvent?.collectAmount, '₹420.00');
    assert.notEqual(done.codCollectionEvent?.collectAmount, done.codCollectionEvent?.driverPayout);

    let ledger = createInitialCodLedger();
    const recorded = recordCodCollection(ledger, {
      orderId,
      storeId: 'store-1',
      storeName: 'Mayapur Bazaar Hub',
      collectAmountLabel: done.codCollectionEvent!.collectAmount,
      driverEarningLabel: done.codCollectionEvent!.driverPayout,
      collectedAtLabel: '3:00 PM',
    });
    assert.equal(recorded.ok, true);
    if (!recorded.ok) return;
    assert.equal(getPendingSettlementPaise(recorded.next), 42000);
    assert.equal(recorded.record.driverEarningPaise, 11000);
    assert.notEqual(recorded.record.amountPaise, recorded.record.driverEarningPaise);
  });

  it('does not create COD collection for prepaid delivery', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders(), {
      includeSeedActive: true,
    });
    state = clearBusyOrder(state);
    const orderId = state.activeDelivery!.id;
    const ready = advanceToCustomerHandoffReady(state, orderId);
    assert.equal(ready.ok, true);
    if (!ready.ok) return;
    const done = completeActiveDelivery(ready.next, '3:05 PM', {
      proofPhotoVerified: true,
    });
    assert.equal(done.ok, true);
    if (!done.ok) return;
    assert.equal(done.codCollectionEvent, undefined);
  });

  it('emits discrepancy on return when cash was recorded; no ordinary collection', () => {
    let state = enRouteCodOrder();
    const orderId = state.activeDelivery!.id;
    state = reportDeliveryIssue(state, {
      orderId,
      reason: 'customer_refused',
      codCashRecorded: true,
    }).next;
    state = clearBusyOrder(startReturnToStore(state, orderId).next);
    state = clearBusyOrder(advanceReturnStage(state, orderId).next);
    state = clearBusyOrder(advanceReturnStage(state, orderId).next);

    const done = completeReturnToStore(state, '5:00 PM', {
      orderId,
      handoverConfirmed: true,
    });
    assert.equal(done.ok, true);
    if (!done.ok) return;
    assert.ok(done.codDiscrepancyEvent);
    assert.equal(done.historyEntry.status, 'returned');
    assert.equal(done.historyEntry.earningsCredited, false);

    const ledger = recordCodDiscrepancy(createInitialCodLedger(), {
      orderId: done.codDiscrepancyEvent!.orderId,
      storeId: 's1',
      storeName: done.codDiscrepancyEvent!.storeName,
      amountLabel: done.codDiscrepancyEvent!.amount,
      reason: 'cash_before_failed_delivery',
      note: done.codDiscrepancyEvent!.note,
      createdAtLabel: '5:00 PM',
    });
    assert.equal(ledger.ok, true);
    if (!ledger.ok) return;
    assert.equal(ledger.next.collections.length, 0);
    assert.equal(getCashInHandPaise(ledger.next), 0);
  });

  it('prevents duplicate collection and keeps payout separate across multiple orders', () => {
    let ledger = createInitialCodLedger();
    const first = recordCodCollection(ledger, {
      orderId: 'A1',
      storeId: 's1',
      storeName: 'Hub',
      collectAmountLabel: '₹1,250',
      driverEarningLabel: '₹60',
      collectedAtLabel: '1:00 PM',
    });
    assert.equal(first.ok, true);
    if (!first.ok) return;
    ledger = first.next;

    const dup = recordCodCollection(ledger, {
      orderId: 'A1',
      storeId: 's1',
      storeName: 'Hub',
      collectAmountLabel: '₹1,250',
      driverEarningLabel: '₹60',
      collectedAtLabel: '1:01 PM',
    });
    assert.equal(dup.ok, false);
    if (!dup.ok) assert.equal(dup.reason, 'duplicate');

    const second = recordCodCollection(ledger, {
      orderId: 'A2',
      storeId: 's1',
      storeName: 'Hub',
      collectAmountLabel: '₹420',
      driverEarningLabel: '₹110',
      collectedAtLabel: '2:00 PM',
    });
    assert.equal(second.ok, true);
    if (!second.ok) return;
    ledger = second.next;
    assert.equal(getPendingSettlementPaise(ledger), 125000 + 42000);
    assert.equal(sumPaise(ledger.collections.map((c) => c.driverEarningPaise)), 6000 + 11000);
  });

  it('supports selected-order handover and Pending → Submitted → Cashier → Settled', () => {
    let ledger = createInitialCodLedger();
    for (const [id, amount] of [
      ['B1', '₹100'],
      ['B2', '₹200'],
      ['B3', '₹300'],
    ] as const) {
      const row = recordCodCollection(ledger, {
        orderId: id,
        storeId: 's1',
        storeName: 'Hub',
        collectAmountLabel: amount,
        driverEarningLabel: '₹50',
        collectedAtLabel: 'noon',
      });
      assert.equal(row.ok, true);
      if (!row.ok) return;
      ledger = row.next;
    }

    const ids = ledger.collections.filter((c) => c.orderId !== 'B3').map((c) => c.id);
    assert.equal(selectedCollectionsTotalPaise(ledger, ids), 30000);

    const submitted = submitCodHandover(ledger, {
      collectionIds: ids,
      submittedAtLabel: '4:00 PM',
    });
    assert.equal(submitted.ok, true);
    if (!submitted.ok) return;
    ledger = submitted.next;
    assert.equal(submitted.settlement.status, 'handover_submitted');

    const again = submitCodHandover(ledger, {
      collectionIds: [ledger.collections.find((c) => c.orderId === 'B3')!.id],
      submittedAtLabel: '4:05 PM',
    });
    assert.equal(again.ok, false);
    if (!again.ok) assert.equal(again.reason, 'already_settling');

    const confirmed = confirmCashierSettlement(ledger, {
      settlementId: submitted.settlement.id,
      confirmedAtLabel: '4:10 PM',
    });
    assert.equal(confirmed.ok, true);
    if (!confirmed.ok) return;
    ledger = confirmed.next;
    assert.equal(confirmed.settlement.status, 'cashier_confirmed');

    const settled = finalizeCodSettlement(ledger, {
      settlementId: submitted.settlement.id,
      settledAtLabel: '4:11 PM',
    });
    assert.equal(settled.ok, true);
    if (!settled.ok) return;
    ledger = settled.next;
    assert.equal(getSettledAmountPaise(ledger), 30000);
    assert.equal(hasOutstandingCodCash(ledger), true);
    assert.equal(ledger.settlements[0]?.status, 'settled');
  });

  it('rejects mixed-store handover and empty selection', () => {
    let ledger = createInitialCodLedger();
    const a = recordCodCollection(ledger, {
      orderId: 'M1',
      storeId: 's1',
      storeName: 'Hub A',
      collectAmountLabel: '₹100',
      collectedAtLabel: '1 PM',
    });
    assert.equal(a.ok, true);
    if (!a.ok) return;
    ledger = a.next;
    const b = recordCodCollection(ledger, {
      orderId: 'M2',
      storeId: 's2',
      storeName: 'Hub B',
      collectAmountLabel: '₹100',
      collectedAtLabel: '1 PM',
    });
    assert.equal(b.ok, true);
    if (!b.ok) return;
    ledger = b.next;

    const mixed = submitCodHandover(ledger, {
      collectionIds: ledger.collections.map((c) => c.id),
      submittedAtLabel: '2 PM',
    });
    assert.equal(mixed.ok, false);
    if (!mixed.ok) assert.equal(mixed.reason, 'mixed_stores');

    const empty = submitCodHandover(ledger, {
      collectionIds: [],
      submittedAtLabel: '2 PM',
    });
    assert.equal(empty.ok, false);
  });

  it('enforces checkout COD policy without erasing obligations', () => {
    let ledger = createInitialCodLedger(true);
    const collected = recordCodCollection(ledger, {
      orderId: 'C1',
      storeId: 's1',
      storeName: 'Hub',
      collectAmountLabel: '₹500',
      driverEarningLabel: '₹70',
      collectedAtLabel: '1:00 PM',
    });
    assert.equal(collected.ok, true);
    if (!collected.ok) return;
    ledger = collected.next;

    const strictGate = evaluateCodCheckoutGate(ledger, { acknowledgePendingCod: true });
    assert.equal(strictGate.ok, false);
    if (!strictGate.ok) assert.equal(strictGate.reason, 'cod_settlement_required');

    ledger = { ...ledger, requireSettledCodBeforeCheckout: false };
    assert.equal(evaluateCodCheckoutGate(ledger, { acknowledgePendingCod: false }).ok, false);
    assert.equal(evaluateCodCheckoutGate(ledger, { acknowledgePendingCod: true }).ok, true);

    let duty = simulateAdminApproval(submitDemoRegistration(createInitialDemoDuty()));
    const checkedIn = checkInDemoDuty(duty, { slideProgress: 1, timeLabel: '9:00 AM' });
    assert.equal(checkedIn.ok, true);
    if (!checkedIn.ok) return;
    duty = clearDutyBusy(checkedIn.next);

    const blockedCod = checkOutDemoDuty(duty, {
      hasActiveDelivery: false,
      hasOutstandingCod: true,
      requireSettledCodBeforeCheckout: true,
      timeLabel: '6:00 PM',
    });
    assert.equal(blockedCod.ok, false);
    if (!blockedCod.ok) assert.equal(blockedCod.reason, 'cod_settlement_required');

    const ackCheckout = checkOutDemoDuty(duty, {
      hasActiveDelivery: false,
      hasOutstandingCod: true,
      requireSettledCodBeforeCheckout: false,
      acknowledgePendingCod: true,
      timeLabel: '6:00 PM',
    });
    assert.equal(ackCheckout.ok, true);
    assert.equal(hasOutstandingCodCash(ledger), true);
  });
});
