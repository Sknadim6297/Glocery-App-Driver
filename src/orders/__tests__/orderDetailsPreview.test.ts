import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DEMO_ORDER_REQUESTS, toActiveDeliveryFromRequest } from '../../constants/dashboardDemo';
import { deliveryActiveHref } from '../runningOrderNav';
import {
  canRevealCustomerDeliveryDetails,
  listActiveOrderItems,
  previewRunningOrderItem,
  resolveCustomerOrderAmountLabel,
  resolveDeliveryPickupBoxNumber,
  resolveDeliveryPickupQrPayload,
  resolveDeliveryPickupTableLabel,
  resolveLineUnitPriceLabel,
  resolvePickupNote,
  resolveProductImageUri,
} from '../mockDeliveryServices';

describe('Order details preview', () => {
  it('opens the accepted order on its active delivery route', () => {
    const order = DEMO_ORDER_REQUESTS[0]!;
    const href = deliveryActiveHref(order.id);
    assert.equal(typeof href, 'object');
    if (typeof href === 'string') return;
    assert.equal(href.pathname, '/delivery/active');
    assert.equal(href.params.orderId, order.id);
  });

  it('lists packed items with ordered quantity, fixture images, and explicit unit prices', () => {
    for (const order of DEMO_ORDER_REQUESTS) {
      const delivery = toActiveDeliveryFromRequest(order);
      const items = listActiveOrderItems(delivery);
      assert.ok(items.length >= 1);
      for (const item of items) {
        assert.ok(item.name.trim().length > 0);
        assert.ok(item.qty >= 1);
        assert.ok(resolveLineUnitPriceLabel(item));
        assert.ok(typeof item.unitPricePaise === 'number');
        const uri = resolveProductImageUri(item.imageUrl);
        assert.ok(uri);
        assert.match(uri!, /^https:\/\//i);
      }
    }
  });

  it('shows a customer order amount only for COD collect totals', () => {
    const prepaid = toActiveDeliveryFromRequest(DEMO_ORDER_REQUESTS[0]!);
    const cod = toActiveDeliveryFromRequest(DEMO_ORDER_REQUESTS[1]!);
    assert.equal(prepaid.payment, 'Prepaid');
    assert.equal(resolveCustomerOrderAmountLabel(prepaid), null);
    assert.equal(cod.payment, 'COD');
    assert.equal(resolveCustomerOrderAmountLabel(cod), '₹420');
    assert.notEqual(resolveCustomerOrderAmountLabel(cod), cod.payout);
  });

  it('reveals customer details after accept and previews the first item', () => {
    const delivery = toActiveDeliveryFromRequest(DEMO_ORDER_REQUESTS[0]!);
    assert.equal(canRevealCustomerDeliveryDetails(delivery), true);
    const preview = previewRunningOrderItem(delivery);
    assert.equal(preview?.id, listActiveOrderItems(delivery)[0]?.id);
    assert.equal(resolvePickupNote(DEMO_ORDER_REQUESTS[1]!.id), 'COD — confirm cash before handoff');
    assert.equal(resolvePickupNote(DEMO_ORDER_REQUESTS[0]!.id), null);
  });

  it('accepts only real image URIs and an explicit unit price label', () => {
    assert.equal(resolveProductImageUri(undefined), null);
    assert.equal(resolveProductImageUri('   '), null);
    assert.equal(resolveProductImageUri('grocery.jpg'), null);
    assert.equal(resolveProductImageUri('file:///local/oil.png'), 'file:///local/oil.png');
    const priced = {
      ...listActiveOrderItems(toActiveDeliveryFromRequest(DEMO_ORDER_REQUESTS[0]!))[0]!,
      unitPriceLabel: ' ₹120 ',
    };
    assert.equal(resolveLineUnitPriceLabel(priced), '₹120');
  });

  it('does not seed fixture details when creating a live accepted delivery', () => {
    const source = DEMO_ORDER_REQUESTS[0]!;
    const order = {
      ...source,
      customerName: 'API Customer',
      customerPhone: '+919800000001',
      storePhone: undefined,
    };
    const delivery = toActiveDeliveryFromRequest(order, false);

    assert.equal(delivery.customerName, 'API Customer');
    assert.equal(delivery.storePhone, undefined);
    assert.equal(delivery.items, undefined);
    assert.equal(delivery.pickupBoxNumber, undefined);
    assert.equal(delivery.pickupTableLabel, undefined);
    assert.equal(delivery.pickupQrPayload, undefined);
    assert.deepEqual(listActiveOrderItems(delivery, true), []);
    assert.equal(resolveDeliveryPickupBoxNumber(delivery, true), '');
    assert.equal(resolveDeliveryPickupTableLabel(delivery, true), 'Unavailable');
    assert.equal(resolveDeliveryPickupQrPayload(delivery, true), '');
  });
});
