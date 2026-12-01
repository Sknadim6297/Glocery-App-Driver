import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import {
  confirmDriverPayment,
  uploadDriverDeliveryProof,
  verifyDriverDeliveryOtp,
} from '../auth/ordersClient';
import { setDriverHttpFetch } from '../httpClient';
import { clearAuthHeaderProvider, setAuthHeaderProvider } from '../session/authHeaderProvider';
import { evaluateDeliveryCompletionReadiness } from '@/orders/deliveryCompletion';
import type { DemoActiveDelivery } from '@/constants/dashboardDemo';

describe('Phase 6 payment / proof / delivery OTP clients', () => {
  afterEach(() => {
    setDriverHttpFetch(null);
    clearAuthHeaderProvider();
  });

  it('payment confirm posts PROPOSED cash/prepaid body and rejects Failed', async () => {
    setAuthHeaderProvider(async () => ({ Authorization: 'Bearer t' }));
    let seen: unknown = null;
    setDriverHttpFetch(async (_url, init) => {
      seen = init?.body ? JSON.parse(String(init.body)) : null;
      return new Response(JSON.stringify({ Status: 'Failed', Message: 'AMOUNT_MISMATCH' }), {
        status: 422,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    const result = await confirmDriverPayment('ORD-1', { mode: 'cash', amountPaise: 38000 });
    assert.deepEqual(seen, { mode: 'cash', amountPaise: 38000 });
    assert.equal(result.ok, false);
  });

  it('delivery OTP posts UNVERIFIED candidate {otp} without inventing success', async () => {
    setAuthHeaderProvider(async () => ({ Authorization: 'Bearer t' }));
    let seen: unknown = null;
    setDriverHttpFetch(async (_url, init) => {
      seen = init?.body ? JSON.parse(String(init.body)) : null;
      return new Response(JSON.stringify({ Status: 'Failed' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    const result = await verifyDriverDeliveryOtp('ORD-2', { otp: '482913' });
    assert.deepEqual(seen, { otp: '482913' });
    assert.equal(result.ok, false);
  });

  it('proof upload sends multipart FormData with photos field', async () => {
    setAuthHeaderProvider(async () => ({ Authorization: 'Bearer t' }));
    let contentType = '';
    let isForm = false;
    setDriverHttpFetch(async (_url, init) => {
      const headers = new Headers(init?.headers);
      contentType = headers.get('Content-Type') ?? '';
      isForm = typeof FormData !== 'undefined' && init?.body instanceof FormData;
      return new Response(JSON.stringify({ Status: 'Success', Message: 'Proof uploaded' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const result = await uploadDriverDeliveryProof('ORD-3', [
      {
        uri: 'data:image/jpeg;base64,/9j/4AAQ',
        fileName: 'proof-1.jpg',
        mimeType: 'image/jpeg',
        capturedAt: Date.now(),
      },
    ]);
    assert.equal(result.ok, true);
    assert.equal(isForm, true);
    // browser/node FormData should omit forced json content-type from our client path
    assert.equal(/application\/json/i.test(contentType), false);
  });
});

describe('delivery OTP completion gate', () => {
  it('blocks completion until deliveryOtpVerified', () => {
    const base = {
      id: 'ORD-9',
      stage: 'arrived_customer',
      pickup: 'Hub',
      pickupAddress: 'A',
      dropoff: 'B',
      payment: 'Prepaid',
      itemCount: 1,
      itemsSummary: '1',
      items: [{ id: 'i1', name: 'Milk', qty: 1, consentedQty: 1, unitPricePaise: 100 }],
      previewPickupVerified: true,
      pieceReviewConfirmed: true,
      customerPaymentConfirmed: true,
      proofPhotoConfirmed: true,
      previewProofUploaded: true,
      proofPhotoDraft: [{ id: 'p1', uri: 'file://x.jpg', capturedAt: 1 }],
      deliveryOtpVerified: false,
    } as DemoActiveDelivery;

    const blocked = evaluateDeliveryCompletionReadiness(base);
    assert.equal(blocked.ok, false);
    if (!blocked.ok) {
      assert.ok(blocked.blockers.some((b) => b.code === 'delivery_otp_required'));
    }

    const ready = evaluateDeliveryCompletionReadiness({
      ...base,
      deliveryOtpVerified: true,
    });
    assert.equal(ready.ok, true);
  });
});
