import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import {
  createCodSettlement,
  fetchCodLedger,
  fetchEarningsSummary,
  fetchFinanceTransactions,
} from '../auth/financeClient';
import {
  applyLiveEarningsSummary,
  mapFinanceTransactions,
  mergeLiveCodLedger,
  readNextCursor,
} from '../auth/mapFinancePayloads';
import { setDriverHttpFetch } from '../httpClient';
import { clearAuthHeaderProvider, setAuthHeaderProvider } from '../session/authHeaderProvider';
import { createInitialCodLedger } from '@/finance/codLedger';
import { buildEarningsSummary } from '@/finance/earnings';

describe('Phase 8 earnings / COD / finance clients', () => {
  afterEach(() => {
    setDriverHttpFetch(null);
    clearAuthHeaderProvider();
  });

  it('earnings summary GET forwards period and rejects Failed', async () => {
    setAuthHeaderProvider(async () => ({ Authorization: 'Bearer t' }));
    let seenUrl = '';
    setDriverHttpFetch(async (url) => {
      seenUrl = String(url);
      return new Response(JSON.stringify({ Status: 'Failed', Message: 'denied' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    const result = await fetchEarningsSummary('week');
    assert.equal(result.ok, false);
    assert.match(seenUrl, /\/earnings\/summary/);
    assert.match(seenUrl, /period=week/);
  });

  it('COD ledger GET uses limit+cursor (not offset)', async () => {
    setAuthHeaderProvider(async () => ({ Authorization: 'Bearer t' }));
    let seenUrl = '';
    setDriverHttpFetch(async (url) => {
      seenUrl = String(url);
      return new Response(JSON.stringify({ Status: 'Failed' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    const result = await fetchCodLedger({ limit: 25, cursor: 'abc' });
    assert.equal(result.ok, false);
    assert.match(seenUrl, /\/cod\/ledger/);
    assert.match(seenUrl, /limit=25/);
    assert.match(seenUrl, /cursor=abc/);
    assert.doesNotMatch(seenUrl, /offset=/);
  });

  it('COD settlement POST sends proposed body and requires Success', async () => {
    setAuthHeaderProvider(async () => ({ Authorization: 'Bearer t' }));
    let seenBody: unknown = null;
    setDriverHttpFetch(async (_url, init) => {
      seenBody = init?.body ? JSON.parse(String(init.body)) : null;
      return new Response(JSON.stringify({ Status: 'Failed', Message: 'busy' }), {
        status: 409,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    const result = await createCodSettlement({
      storeId: 'store-1',
      collectionIds: ['c1', 'c2'],
      idempotencyKey: 'idem-1',
    });
    assert.equal(result.ok, false);
    assert.deepEqual(seenBody, {
      storeId: 'store-1',
      collectionIds: ['c1', 'c2'],
      idempotencyKey: 'idem-1',
    });
  });

  it('finance transactions GET forwards from/to/limit', async () => {
    setAuthHeaderProvider(async () => ({ Authorization: 'Bearer t' }));
    let seenUrl = '';
    setDriverHttpFetch(async (url) => {
      seenUrl = String(url);
      return new Response(JSON.stringify({ Status: 'Success', Transactions: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    const result = await fetchFinanceTransactions({
      from: '2026-01-01',
      to: '2026-12-01',
      limit: 40,
    });
    assert.equal(result.ok, true);
    assert.match(seenUrl, /\/finance\/transactions/);
    assert.match(seenUrl, /from=2026-01-01/);
    assert.match(seenUrl, /to=2026-12-01/);
    assert.match(seenUrl, /limit=40/);
  });

  it('mappers apply only present server fields (no fabricated balances)', () => {
    const base = buildEarningsSummary([]);
    const applied = applyLiveEarningsSummary(
      base,
      { Status: 'Success', summary: { earningsPaise: 12500, deliveredCount: 3 } },
      'today',
    );
    assert.equal(applied.todayPaise, 12500);
    assert.equal(applied.completedDeliveryCount, 3);
    assert.equal(applied.weekPaise, base.weekPaise);

    const prev = createInitialCodLedger();
    const merged = mergeLiveCodLedger(prev, {
      Status: 'Success',
      collections: [
        {
          id: 'col-1',
          orderId: 'ORD-1',
          storeId: 's1',
          storeName: 'Store',
          amountPaise: 5000,
          status: 'pending_settlement',
        },
      ],
    });
    assert.equal(merged.collections.length, 1);
    assert.equal(merged.collections[0]?.amountPaise, 5000);
    assert.equal(merged.settlements.length, 0);

    const emptyMap = mapFinanceTransactions({ Status: 'Success', Transactions: [{ title: 'x' }] });
    assert.equal(emptyMap.length, 0);

    const mapped = mapFinanceTransactions({
      Status: 'Success',
      Transactions: [{ id: 't1', amountPaise: 100, category: 'earnings', status: 'credited' }],
      nextCursor: 'n1',
    });
    assert.equal(mapped.length, 1);
    assert.equal(mapped[0]?.id, 't1');
    assert.equal(readNextCursor({ nextCursor: 'n1' }), 'n1');
  });
});
