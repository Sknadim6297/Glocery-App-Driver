import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import {
  acceptDriverOrder,
  advanceDriverOrderStage,
  createOrderIdempotencyKey,
  fetchOrderDetail,
  rejectDriverOrder,
} from '../auth/ordersClient';
import { setDriverHttpFetch } from '../httpClient';
import { clearAuthHeaderProvider, setAuthHeaderProvider } from '../session/authHeaderProvider';

describe('ordersClient mutations', () => {
  afterEach(() => {
    setDriverHttpFetch(null);
    clearAuthHeaderProvider();
  });

  it('accept posts Postman body + Idempotency-Key and rejects Failed envelopes', async () => {
    setAuthHeaderProvider(async () => ({ Authorization: 'Bearer test-token' }));
    let seenPath = '';
    let seenBody: unknown = null;
    let seenIdem: string | null = null;
    setDriverHttpFetch(async (input, init) => {
      seenPath = String(input);
      seenBody = init?.body ? JSON.parse(String(init.body)) : null;
      const headers = new Headers(init?.headers);
      seenIdem = headers.get('Idempotency-Key');
      return new Response(JSON.stringify({ Status: 'Failed', Message: 'not assigned' }), {
        status: 422,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const result = await acceptDriverOrder('ORD-9', {
      checkedIn: true,
      clientAcceptedAt: '2026-11-27T09:06:00Z',
      idempotencyKey: 'idem-1',
    });

    assert.match(seenPath, /\/api\/driver\/v1\/orders\/ORD-9\/accept/);
    assert.deepEqual(seenBody, {
      checkedIn: true,
      clientAcceptedAt: '2026-11-27T09:06:00Z',
    });
    assert.equal(seenIdem, 'idem-1');
    assert.equal(result.ok, false);
    assert.equal(result.status, 422);
  });

  it('accept returns ok on Success envelope and sparse Message Accepted', async () => {
    setAuthHeaderProvider(async () => ({ Authorization: 'Bearer test-token' }));
    setDriverHttpFetch(async () =>
      new Response(JSON.stringify({ Status: 'Success', Message: 'Accepted' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const result = await acceptDriverOrder('ORD-1', {
      checkedIn: true,
      clientAcceptedAt: '2026-11-27T09:06:00Z',
      idempotencyKey: createOrderIdempotencyKey('ORD-1'),
    });
    assert.equal(result.ok, true);

    setDriverHttpFetch(async () =>
      new Response(JSON.stringify({ Message: 'Accepted' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const sparse = await acceptDriverOrder('A7743AC46EE5B4A719A', {
      checkedIn: true,
      clientAcceptedAt: '2026-12-05T11:10:00Z',
      idempotencyKey: createOrderIdempotencyKey('A7743AC46EE5B4A719A'),
    });
    assert.equal(sparse.ok, true);

    setDriverHttpFetch(async () =>
      new Response(JSON.stringify({ Status: 'Failed', Message: 'Already accepted', ErrorCode: 'ALREADY_ACCEPTED' }), {
        status: 409,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const again = await acceptDriverOrder('A7743AC46EE5B4A719A', {
      checkedIn: true,
      clientAcceptedAt: '2026-12-05T11:11:00Z',
      idempotencyKey: createOrderIdempotencyKey('A7743AC46EE5B4A719A'),
    });
    assert.equal(again.ok, true);
  });

  it('reject and stage use Postman candidate bodies without inventing success', async () => {
    setAuthHeaderProvider(async () => ({ Authorization: 'Bearer test-token' }));
    const bodies: unknown[] = [];
    setDriverHttpFetch(async (input, init) => {
      bodies.push({
        path: String(input),
        body: init?.body ? JSON.parse(String(init.body)) : null,
      });
      return new Response(JSON.stringify({ Status: 'Failed' }), {
        status: 409,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const reject = await rejectDriverOrder('ORD-2', { reason: 'too_far', notes: '' });
    const stage = await advanceDriverOrderStage('ORD-2', {
      toStage: 'en_route',
      lat: 23.43,
      lng: 88.39,
      clientEventAt: '2026-11-27T09:20:00Z',
    });

    assert.equal(reject.ok, false);
    assert.equal(stage.ok, false);
    assert.match(String((bodies[0] as { path: string }).path), /\/orders\/ORD-2\/reject/);
    assert.deepEqual((bodies[0] as { body: unknown }).body, { reason: 'too_far', notes: '' });
    assert.match(String((bodies[1] as { path: string }).path), /\/orders\/ORD-2\/stage/);
    assert.deepEqual((bodies[1] as { body: unknown }).body, {
      toStage: 'en_route',
      lat: 23.43,
      lng: 88.39,
      clientEventAt: '2026-11-27T09:20:00Z',
    });
  });

  it('detail GET does not invent success on Failed', async () => {
    setAuthHeaderProvider(async () => ({ Authorization: 'Bearer test-token' }));
    setDriverHttpFetch(async () =>
      new Response(JSON.stringify({ Status: 'Failed', Message: 'missing' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const result = await fetchOrderDetail('missing-id');
    assert.equal(result.ok, false);
    assert.equal(result.status, 404);
  });
});
