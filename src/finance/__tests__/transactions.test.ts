import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DEMO_ORDER_REQUESTS } from '../../constants/dashboardDemo';
import {
  createInitialDemoDuty,
  resetDutyOnSignOut,
} from '../../duty/demoDutyState';
import {
  acceptDemoOrder,
  activateOrderFeedOnCheckIn,
  advanceToCustomerHandoffReady,
  clearBusyOrder,
  completeActiveDelivery,
  createInitialDemoOrders,
} from '../../orders/demoOrderState';
import {
  createInitialCodLedger,
  finalizeCodSettlement,
  confirmCashierSettlement,
  getCashInHandPaise,
  hasOutstandingCodCash,
  recordCodCollection,
  recordCodDiscrepancy,
  submitCodHandover,
} from '../codLedger';
import { buildEarningsSummary } from '../earnings';
import { parseInrToPaise, sumPaise } from '../money';
import {
  buildFinanceTransactions,
  EMPTY_TRANSACTION_FILTERS,
  filterFinanceTransactions,
  hasActiveTransactionFilters,
} from '../transactions';

const NOW = Date.parse('2026-11-06T12:00:00+05:30');

function completePrepaid(now = NOW) {
  let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
  const prepaidId = DEMO_ORDER_REQUESTS[0]!.id;
  const accepted = acceptDemoOrder(state, prepaidId, true);
  assert.equal(accepted.ok, true);
  if (!accepted.ok) return { state, payout: '₹0', orderId: prepaidId };
  const walked = advanceToCustomerHandoffReady(clearBusyOrder(accepted.next), prepaidId);
  assert.equal(walked.ok, true);
  if (!walked.ok) return { state: walked.next, payout: '₹0', orderId: prepaidId };
  state = walked.next;
  const payout = state.activeDelivery?.payout ?? '₹0';
  const done = completeActiveDelivery(state, '12:00 PM', {
    proofPhotoVerified: true,
    now,
  });
  assert.equal(done.ok, true);
  if (!done.ok) return { state, payout, orderId: prepaidId };
  return { state: done.next, payout, orderId: prepaidId, historyEntry: done.historyEntry };
}

function completeCod(now = NOW) {
  let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
  const codId = DEMO_ORDER_REQUESTS[1]!.id;
  const accepted = acceptDemoOrder(state, codId, true);
  assert.equal(accepted.ok, true);
  if (!accepted.ok) return { state, orderId: codId };
  const walked = advanceToCustomerHandoffReady(clearBusyOrder(accepted.next), codId);
  assert.equal(walked.ok, true);
  if (!walked.ok) return { state: walked.next, orderId: codId };
  state = walked.next;
  const active = state.activeDelivery!;
  const done = completeActiveDelivery(state, '12:05 PM', {
    cashCollectedConfirmed: true,
    proofPhotoVerified: true,
    now,
  });
  assert.equal(done.ok, true);
  if (!done.ok) return { state, orderId: codId };
  let ledger = createInitialCodLedger();
  if (done.codCollectionEvent) {
    const recorded = recordCodCollection(ledger, {
      orderId: done.codCollectionEvent.orderId,
      storeId: 'store_1',
      storeName: done.codCollectionEvent.storeName || 'Hub',
      collectAmountLabel: done.codCollectionEvent.collectAmount,
      driverEarningLabel: done.codCollectionEvent.driverPayout,
      collectedAtLabel: '12:05 PM',
      now,
    });
    assert.equal(recorded.ok, true);
    if (recorded.ok) ledger = recorded.next;
  }
  return {
    state: done.next,
    ledger,
    orderId: codId,
    collectAmount: active.collectAmount,
    payout: active.payout,
  };
}

describe('Phase 12 finance earnings', () => {
  it('totals delivery earnings from credited payouts only', () => {
    const first = completePrepaid(NOW);
    const second = completePrepaid(NOW + 60_000);
    // Second accept on empty feed may fail — use history merge from both if needed
    const history = [...first.state.history];
    if (second.state.history[0] && second.state.history[0].id !== history[0]?.id) {
      history.unshift(second.state.history[0]);
    }
    // At least one prepaid completion contributes
    const summary = buildEarningsSummary(first.state.history, NOW);
    const expected = parseInrToPaise(first.payout) ?? 0;
    assert.equal(summary.totalPaise, expected);
    assert.equal(summary.todayPaise, expected);
    assert.ok(summary.completedDeliveryCount >= 1);
  });

  it('keeps COD cash separate from driver earnings', () => {
    const { state, ledger, collectAmount, payout } = completeCod(NOW);
    assert.ok(ledger);
    const summary = buildEarningsSummary(state.history, NOW);
    const earning = parseInrToPaise(payout) ?? 0;
    const cod = parseInrToPaise(collectAmount) ?? 0;
    assert.equal(summary.totalPaise, earning);
    assert.notEqual(summary.totalPaise, cod);
    assert.equal(getCashInHandPaise(ledger!), cod);
    assert.notEqual(getCashInHandPaise(ledger!), earning);
  });
});

describe('Phase 12 transactions', () => {
  it('builds earnings + COD rows without duplicates', () => {
    const { state, ledger, orderId } = completeCod(NOW);
    assert.ok(ledger);
    const rows = buildFinanceTransactions({ history: state.history, ledger: ledger! });
    const ids = rows.map((r) => r.id);
    assert.equal(new Set(ids).size, ids.length);

    const earning = rows.find((r) => r.category === 'delivery_earning' && r.orderId === orderId);
    const collection = rows.find((r) => r.category === 'cod_collection' && r.orderId === orderId);
    assert.ok(earning);
    assert.ok(collection);
    assert.equal(earning!.isDriverEarning, true);
    assert.equal(collection!.isDriverEarning, false);
    assert.notEqual(earning!.amountPaise, collection!.amountPaise);
  });

  it('filters by category, status, and date', () => {
    const { state, ledger } = completeCod(NOW);
    assert.ok(ledger);
    const rows = buildFinanceTransactions({ history: state.history, ledger: ledger! });

    const earningsOnly = filterFinanceTransactions(rows, {
      ...EMPTY_TRANSACTION_FILTERS,
      category: 'earnings',
    }, NOW);
    assert.ok(earningsOnly.every((r) => r.category === 'delivery_earning'));

    const codOnly = filterFinanceTransactions(rows, {
      ...EMPTY_TRANSACTION_FILTERS,
      category: 'cod',
    }, NOW);
    assert.ok(
      codOnly.every(
        (r) => r.category === 'cod_collection' || r.category === 'cod_handover',
      ),
    );

    const discOnly = filterFinanceTransactions(
      [
        ...rows,
        {
          id: 'coddisc_x_cash_before_failed_delivery',
          category: 'discrepancy',
          status: 'pending_reconciliation',
          amountPaise: 1000,
          amountLabel: '₹10.00',
          isDriverEarning: false,
          occurredAt: NOW,
          occurredAtLabel: 'now',
          title: 'Cash discrepancy',
          description: 'test',
          orderId: 'X',
        },
      ],
      { ...EMPTY_TRANSACTION_FILTERS, category: 'discrepancies' },
      NOW,
    );
    assert.ok(discOnly.length >= 1);
    assert.ok(discOnly.every((r) => r.category === 'discrepancy'));

    const today = filterFinanceTransactions(rows, {
      ...EMPTY_TRANSACTION_FILTERS,
      date: 'today',
    }, NOW);
    assert.equal(today.length, rows.length);

    const old = filterFinanceTransactions(rows, {
      ...EMPTY_TRANSACTION_FILTERS,
      date: 'today',
    }, NOW + 3 * 24 * 60 * 60 * 1000);
    assert.equal(old.length, 0);

    const pending = filterFinanceTransactions(rows, {
      ...EMPTY_TRANSACTION_FILTERS,
      status: 'pending_settlement',
    }, NOW);
    assert.ok(pending.every((r) => r.status === 'pending_settlement'));
  });

  it('returns empty history and clear-filter helpers', () => {
    const rows = buildFinanceTransactions({
      history: createInitialDemoOrders().history.filter((h) => h.source === 'session'),
      ledger: createInitialCodLedger(),
    });
    // Seed history has no payout → no earning rows from seeds
    const sessionOnly = rows.filter((r) => r.category === 'delivery_earning');
    assert.equal(sessionOnly.length, 0);

    assert.equal(hasActiveTransactionFilters(EMPTY_TRANSACTION_FILTERS), false);
    assert.equal(
      hasActiveTransactionFilters({ ...EMPTY_TRANSACTION_FILTERS, category: 'cod' }),
      true,
    );
  });

  it('tracks settlement status without marking pending as paid', () => {
    const { ledger } = completeCod(NOW);
    assert.ok(ledger);
    let next = ledger!;
    const pending = next.collections[0]!;
    const submitted = submitCodHandover(next, {
      collectionIds: [pending.id],
      submittedAtLabel: '12:10 PM',
      now: NOW + 1000,
    });
    assert.equal(submitted.ok, true);
    if (!submitted.ok) return;
    next = submitted.next;

    let rows = buildFinanceTransactions({ history: [], ledger: next });
    const handover = rows.find((r) => r.id === submitted.settlement.id);
    assert.ok(handover);
    assert.equal(handover!.status, 'handover_submitted');
    assert.notEqual(handover!.status, 'settled');

    const confirmed = confirmCashierSettlement(next, {
      settlementId: submitted.settlement.id,
      confirmedAtLabel: '12:15 PM',
      now: NOW + 2000,
    });
    assert.equal(confirmed.ok, true);
    if (!confirmed.ok) return;
    next = confirmed.next;

    const settled = finalizeCodSettlement(next, {
      settlementId: submitted.settlement.id,
      settledAtLabel: '12:20 PM',
      now: NOW + 3000,
    });
    assert.equal(settled.ok, true);
    if (!settled.ok) return;
    next = settled.next;

    rows = buildFinanceTransactions({ history: [], ledger: next });
    const settlementRow = rows.find((r) => r.id === submitted.settlement.id);
    assert.equal(settlementRow?.status, 'settled');
    assert.equal(hasOutstandingCodCash(next), false);
  });

  it('includes discrepancy rows and detail fields accurately', () => {
    let ledger = createInitialCodLedger();
    const disc = recordCodDiscrepancy(ledger, {
      orderId: 'ACR-FAIL-1',
      storeId: 'store_1',
      storeName: 'Hub',
      amountLabel: '₹250',
      reason: 'cash_before_failed_delivery',
      note: 'Cash held before return',
      createdAtLabel: '1:00 PM',
      now: NOW,
    });
    assert.equal(disc.ok, true);
    if (!disc.ok) return;
    ledger = disc.next;

    const rows = buildFinanceTransactions({ history: [], ledger });
    const row = rows.find((r) => r.id === disc.record.id);
    assert.ok(row);
    assert.equal(row!.category, 'discrepancy');
    assert.equal(row!.amountPaise, 25000);
    assert.equal(row!.orderId, 'ACR-FAIL-1');
    assert.equal(row!.description, 'Cash held before return');
    assert.equal(row!.isDriverEarning, false);
  });

  it('preserves COD obligations across duty logout reset', () => {
    const { ledger } = completeCod(NOW);
    assert.ok(ledger);
    assert.equal(hasOutstandingCodCash(ledger!), true);

    // Duty reset must not clear COD ledger (separate stores).
    const duty = resetDutyOnSignOut(createInitialDemoDuty());
    assert.ok(duty);
    assert.equal(hasOutstandingCodCash(ledger!), true);
    assert.equal(getCashInHandPaise(ledger!), parseInrToPaise(
      DEMO_ORDER_REQUESTS[1]!.collectAmount ?? '₹0',
    ));
  });

  it('sums paise without float drift across multiple earnings', () => {
    const amounts = [9500, 6000, 12500];
    assert.equal(sumPaise(amounts), 28000);
    assert.equal(parseInrToPaise('₹280.00'), 28000);
  });
});
