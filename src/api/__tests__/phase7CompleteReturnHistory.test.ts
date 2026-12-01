import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { mapDriverOrderHistory } from '../auth/mapDriverOrderHistory';
import {
  completeDriverOrder,
  completeDriverReturn,
  fetchOrderHistory,
  postDriverReturnAction,
} from '../auth/ordersClient';
import { setDriverHttpFetch } from '../httpClient';
import { clearAuthHeaderProvider, setAuthHeaderProvider } from '../session/authHeaderProvider';
import { evaluateDeliveryCompletionReadiness } from '@/orders/deliveryCompletion';
import type { DemoActiveDelivery } from '@/constants/dashboardDemo';

describe('Phase 7 complete / return / history clients', () => {
  afterEach(() => {
    setDriverHttpFetch(null);
    clearAuthHeaderProvider();
  });

  it('complete posts PROPOSED body + Idempotency-Key and rejects Failed', async () => {
    setAuthHeaderProvider(async () => ({ Authorization: 'Bearer t' }));
    let seenBody: unknown = null;
    let seenIdem: string | null = null;
    setDriverHttpFetch(async (_url, init) => {
      seenBody = init?.body ? JSON.parse(String(init.body)) : null;
      seenIdem = new Headers(init?.headers).get('Idempotency-Key');
      return new Response(JSON.stringify({ Status: 'Failed', Message: 'proof_required' }), {
        status: 422,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    const result = await completeDriverOrder('ORD-1', {
      clientCompletedAt: '2026-11-27T09:45:00Z',
      lat: 23.44,
      lng: 88.4,
      idempotencyKey: 'idem-complete-1',
    });
    assert.deepEqual(seenBody, {
      clientCompletedAt: '2026-11-27T09:45:00Z',
      lat: 23.44,
      lng: 88.4,
    });
    assert.equal(seenIdem, 'idem-complete-1');
    assert.equal(result.ok, false);
  });

  it('return start/advance and return complete use PROPOSED bodies', async () => {
    setAuthHeaderProvider(async () => ({ Authorization: 'Bearer t' }));
    const bodies: unknown[] = [];
    setDriverHttpFetch(async (url, init) => {
      bodies.push({
        path: String(url),
        body: init?.body ? JSON.parse(String(init.body)) : null,
      });
      return new Response(JSON.stringify({ Status: 'Failed' }), {
        status: 409,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const start = await postDriverReturnAction('ORD-2', {
      action: 'start',
      toStage: 'return_initiated',
    });
    const advance = await postDriverReturnAction('ORD-2', {
      action: 'advance',
      toStage: 'returning_to_store',
    });
    const done = await completeDriverReturn('ORD-2', { handoverConfirmed: true });

    assert.equal(start.ok, false);
    assert.equal(advance.ok, false);
    assert.equal(done.ok, false);
    assert.match(String((bodies[0] as { path: string }).path), /\/return$/);
    assert.deepEqual((bodies[0] as { body: unknown }).body, {
      action: 'start',
      toStage: 'return_initiated',
    });
    assert.deepEqual((bodies[1] as { body: unknown }).body, {
      action: 'advance',
      toStage: 'returning_to_store',
    });
    assert.match(String((bodies[2] as { path: string }).path), /\/return\/complete/);
    assert.deepEqual((bodies[2] as { body: unknown }).body, { handoverConfirmed: true });
  });

  it('history GET forwards from/to/limit/cursor without inventing success', async () => {
    setAuthHeaderProvider(async () => ({ Authorization: 'Bearer t' }));
    let seenUrl = '';
    setDriverHttpFetch(async (url) => {
      seenUrl = String(url);
      return new Response(JSON.stringify({ Status: 'Failed' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    const result = await fetchOrderHistory({
      from: '2026-11-01',
      to: '2026-11-27',
      limit: 50,
      cursor: 'cur-50',
    });
    assert.equal(result.ok, false);
    assert.match(seenUrl, /from=2026-11-01/);
    assert.match(seenUrl, /to=2026-11-27/);
    assert.match(seenUrl, /limit=50/);
    assert.match(seenUrl, /cursor=cur-50/);
    assert.doesNotMatch(seenUrl, /offset=/);
  });
});

describe('mapDriverOrderHistory', () => {
  it('maps present fields only', () => {
    const rows = mapDriverOrderHistory({
      Status: 'Success',
      History: [
        {
          OrderId: 'ORD-9',
          Status: 'returned',
          PaymentMode: 'COD',
          TotalAmount: '₹120',
          CompletedAt: '2026-11-27T10:00:00Z',
          DeliveryAddress: 'Lane 2',
        },
      ],
    });
    assert.equal(rows.length, 1);
    assert.equal(rows[0]?.id, 'ORD-9');
    assert.equal(rows[0]?.status, 'returned');
    assert.equal(rows[0]?.destination, 'Lane 2');
  });
});

describe('completion gates still enforce OTP + pickup + payment + proof', () => {
  it('requires delivery OTP among other gates', () => {
    const delivery = {
      id: 'ORD-1',
      stage: 'arrived_customer',
      pickup: 'Hub',
      pickupAddress: 'A',
      dropoff: 'B',
      payment: 'COD',
      itemCount: 1,
      itemsSummary: '1',
      items: [{ id: 'i1', name: 'X', qty: 1, consentedQty: 1, unitPricePaise: 100 }],
      previewPickupVerified: true,
      pieceReviewConfirmed: true,
      customerPaymentConfirmed: true,
      proofPhotoConfirmed: true,
      previewProofUploaded: true,
      proofPhotoDraft: [{ id: 'p1', uri: 'file://x', capturedAt: 1 }],
      deliveryOtpVerified: false,
    } as DemoActiveDelivery;
    const blocked = evaluateDeliveryCompletionReadiness(delivery);
    assert.equal(blocked.ok, false);
    if (!blocked.ok) {
      assert.ok(blocked.blockers.some((b) => b.code === 'delivery_otp_required'));
    }
  });
});
