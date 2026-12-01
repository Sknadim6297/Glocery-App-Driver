import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { mapDriverOrderDetailToDeliveryPatch } from '../auth/mapDriverOrderDetail';

describe('mapDriverOrderDetailToDeliveryPatch', () => {
  it('maps present PascalCase fields only', () => {
    const patch = mapDriverOrderDetailToDeliveryPatch({
      Status: 'Success',
      Order: {
        OrderId: 'ORD-55',
        DeliveryAddress: 'Goshala Road',
        CustomerName: 'Maya',
        CustomerPhone: '+919800000001',
        PaymentMode: 'COD',
        TotalAmount: 250,
        Stage: 'arrived_pickup',
        ItemCount: 3,
      },
    });
    assert.ok(patch);
    assert.equal(patch?.dropoff, 'Goshala Road');
    assert.equal(patch?.customerName, 'Maya');
    assert.equal(patch?.customerPhone, '+919800000001');
    assert.equal(patch?.payment, 'COD');
    assert.equal(patch?.stage, 'arrived_pickup');
    assert.equal(patch?.itemCount, 3);
    assert.match(patch?.collectAmount ?? '', /250/);
    assert.equal(patch?.storePhone, undefined);
  });

  it('returns null when nothing usable is present', () => {
    assert.equal(mapDriverOrderDetailToDeliveryPatch({ Status: 'Success' }), null);
  });
});
