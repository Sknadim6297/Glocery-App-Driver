import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { buildPieceReviewItemsPayload } from '../auth/mapPieceReviewPayload';
import {
  inferPickupMethodHint,
  reportDriverOrderIssue,
  submitDriverPieceReview,
  verifyDriverPickup,
} from '../auth/ordersClient';
import { setDriverHttpFetch } from '../httpClient';
import { clearAuthHeaderProvider, setAuthHeaderProvider } from '../session/authHeaderProvider';
import type { DemoActiveDelivery } from '@/constants/dashboardDemo';

describe('Phase 5 pickup / piece-review / issues clients', () => {
  afterEach(() => {
    setDriverHttpFetch(null);
    clearAuthHeaderProvider();
  });

  it('infers methodHint candidates from code shape', () => {
    assert.equal(inferPickupMethodHint('4821'), 'box_code');
    assert.equal(inferPickupMethodHint('MB-PICKUP-ORD1'), 'qr');
    assert.equal(inferPickupMethodHint(''), 'unknown');
  });

  it('pickup verify posts PROPOSED body and rejects Failed', async () => {
    setAuthHeaderProvider(async () => ({ Authorization: 'Bearer t' }));
    let seen: unknown = null;
    setDriverHttpFetch(async (_url, init) => {
      seen = init?.body ? JSON.parse(String(init.body)) : null;
      return new Response(JSON.stringify({ Status: 'Failed', Message: 'unknown_payload' }), {
        status: 422,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    const result = await verifyDriverPickup('ORD-1', {
      code: 'MB-PICKUP-ORD-1',
      methodHint: 'qr',
    });
    assert.deepEqual(seen, { code: 'MB-PICKUP-ORD-1', methodHint: 'qr' });
    assert.equal(result.ok, false);
  });

  it('piece-review and issues post PROPOSED bodies without inventing success', async () => {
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

    const piece = await submitDriverPieceReview('ORD-2', {
      items: [
        { id: 'i1', consentedQty: 1, rejection: { reason: 'damaged_item', notes: 'Torn' } },
        { id: 'i2', consentedQty: 2 },
      ],
    });
    const issue = await reportDriverOrderIssue('ORD-2', {
      reason: 'customer_unavailable',
      notes: 'No answer',
      action: 'retry',
    });

    assert.equal(piece.ok, false);
    assert.equal(issue.ok, false);
    assert.match(String((bodies[0] as { path: string }).path), /\/piece-review/);
    assert.deepEqual((bodies[0] as { body: unknown }).body, {
      items: [
        { id: 'i1', consentedQty: 1, rejection: { reason: 'damaged_item', notes: 'Torn' } },
        { id: 'i2', consentedQty: 2 },
      ],
    });
    assert.match(String((bodies[1] as { path: string }).path), /\/issues/);
    assert.deepEqual((bodies[1] as { body: unknown }).body, {
      reason: 'customer_unavailable',
      action: 'retry',
      notes: 'No answer',
    });
  });
});

describe('buildPieceReviewItemsPayload', () => {
  it('builds items with rejection only when qty reduced', () => {
    const delivery = {
      id: 'ORD-9',
      stage: 'arrived_customer',
      pickup: 'Hub',
      pickupAddress: 'A',
      dropoff: 'B',
      payment: 'COD',
      itemCount: 2,
      itemsSummary: '2',
      items: [
        { id: 'i1', name: 'Milk', qty: 2, unitPricePaise: 1000 },
        { id: 'i2', name: 'Bread', qty: 1, unitPricePaise: 500 },
      ],
      pieceReviewDraft: { i1: 1, i2: 1 },
      pieceRejectionDraft: { i1: { reason: 'damaged_item', notes: 'Torn pack' } },
      previewPickupVerified: true,
      pieceReviewConfirmed: false,
      proofPhotoConfirmed: false,
      previewProofUploaded: false,
    } as DemoActiveDelivery;

    const built = buildPieceReviewItemsPayload(delivery);
    assert.equal(built.ok, true);
    if (!built.ok) return;
    assert.deepEqual(built.items, [
      { id: 'i1', consentedQty: 1, rejection: { reason: 'damaged_item', notes: 'Torn pack' } },
      { id: 'i2', consentedQty: 1 },
    ]);
  });

  it('requires rejection reason for partial qty', () => {
    const delivery = {
      id: 'ORD-9',
      stage: 'arrived_customer',
      pickup: 'Hub',
      pickupAddress: 'A',
      dropoff: 'B',
      payment: 'COD',
      itemCount: 1,
      itemsSummary: '1',
      items: [{ id: 'i1', name: 'Milk', qty: 2, unitPricePaise: 1000 }],
      pieceReviewDraft: { i1: 0 },
      pieceRejectionDraft: {},
      previewPickupVerified: true,
      pieceReviewConfirmed: false,
      proofPhotoConfirmed: false,
      previewProofUploaded: false,
    } as DemoActiveDelivery;

    const built = buildPieceReviewItemsPayload(delivery);
    assert.equal(built.ok, false);
    if (built.ok) return;
    assert.equal(built.reason, 'rejection_reason_required');
  });
});
