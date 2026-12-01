import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { mapDriverAssignmentsToOffers } from '../auth/mapDriverAssignments';

describe('mapDriverAssignmentsToOffers', () => {
  it('maps PascalCase list without inventing phones or amounts', () => {
    const offers = mapDriverAssignmentsToOffers({
      Status: 'Success',
      Orders: [
        {
          OrderId: 'ORD-1001',
          DeliveryAddress: 'House 12, Mayapur',
          PaymentMode: 'COD',
          TotalAmount: 420,
          ItemCount: 2,
          CustomerName: 'Rahul',
        },
      ],
    });
    assert.equal(offers.length, 1);
    assert.equal(offers[0]?.id, 'ORD-1001');
    assert.equal(offers[0]?.dropoff, 'House 12, Mayapur');
    assert.equal(offers[0]?.payment, 'COD');
    assert.equal(offers[0]?.customerName, 'Rahul');
    assert.equal(offers[0]?.customerPhone, undefined);
    assert.match(offers[0]?.collectAmount ?? '', /420/);
  });

  it('returns empty when payload has no order ids', () => {
    assert.deepEqual(mapDriverAssignmentsToOffers({ Status: 'Success', Orders: [{}] }), []);
  });
});
