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

  it('maps items, landmark, payment status and coordinates when present', () => {
    const patch = mapDriverOrderDetailToDeliveryPatch({
      OrderId: 'ORD-88',
      StoreName: 'Mayapur Hub',
      StoreAddress: 'Temple Road',
      Landmark: 'Near Goshala',
      DeliveryInstructions: 'Call at gate',
      PaymentMethod: 'COD',
      PaymentStatus: 'Pending',
      AmountToCollect: 420,
      ItemCount: 2,
      DropoffLatitude: 23.42,
      DropoffLongitude: 88.39,
      Items: [
        {
          ProductId: 'p1',
          ProductName: 'Milk',
          Variant: '1L',
          Quantity: 2,
          Price: 55,
          ImageUrl: 'https://cdn.example/milk.jpg',
        },
        {
          ProductId: 'p2',
          Name: 'Bread',
          Qty: 1,
          UnitPricePaise: 4000,
        },
      ],
    });
    assert.ok(patch);
    assert.equal(patch?.pickup, 'Mayapur Hub');
    assert.equal(patch?.pickupAddress, 'Temple Road');
    assert.equal(patch?.landmark, 'Near Goshala');
    assert.equal(patch?.deliveryInstructions, 'Call at gate');
    assert.equal(patch?.payment, 'COD');
    assert.equal(patch?.paymentStatus, 'Pending');
    assert.match(patch?.collectAmount ?? '', /420/);
    assert.equal(patch?.dropoffLatitude, 23.42);
    assert.equal(patch?.dropoffLongitude, 88.39);
    assert.equal(patch?.itemCount, 2);
    assert.equal(patch?.items?.length, 2);
    assert.equal(patch?.items?.[0]?.name, 'Milk (1L)');
    assert.equal(patch?.items?.[0]?.qty, 2);
    assert.equal(patch?.items?.[0]?.imageUrl, 'https://cdn.example/milk.jpg');
    assert.equal(patch?.items?.[0]?.unitPricePaise, 5500);
    assert.equal(patch?.items?.[1]?.unitPricePaise, 4000);
    assert.match(patch?.itemsSummary ?? '', /Milk/);
  });

  it('returns null when nothing usable is present', () => {
    assert.equal(mapDriverOrderDetailToDeliveryPatch({ Status: 'Success' }), null);
  });

  it('does not invent missing order or line-item values', () => {
    const patch = mapDriverOrderDetailToDeliveryPatch({
      OrderId: 'ORD-EMPTY',
      PaymentMode: 'Unpaid',
      Items: [{ ProductId: 'p1' }],
    });

    assert.ok(patch);
    assert.equal(patch?.payment, undefined);
    assert.equal(patch?.customerName, undefined);
    assert.equal(patch?.customerPhone, undefined);
    assert.equal(patch?.pickup, undefined);
    assert.equal(patch?.pickupAddress, undefined);
    assert.equal(patch?.itemCount, undefined);
    assert.equal(patch?.orderTotal, undefined);
    assert.equal(patch?.items?.[0]?.name, undefined);
    assert.equal(patch?.items?.[0]?.qty, undefined);
    assert.equal(patch?.items?.[0]?.unitPriceLabel, undefined);
    assert.equal(patch?.items?.[0]?.imageUrl, undefined);
  });

  it('maps an explicit total separately from the COD collection amount', () => {
    const patch = mapDriverOrderDetailToDeliveryPatch({
      OrderId: 'ORD-TOTAL',
      OrderTotalPaise: 12345,
      AmountToCollect: 10000,
    });

    assert.equal(patch?.orderTotal, '₹123.45');
    assert.match(patch?.collectAmount ?? '', /10,000/);
  });
});
