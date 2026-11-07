import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DEMO_ORDER_REQUESTS, toActiveDeliveryFromRequest } from '../../constants/dashboardDemo';
import { deliveryActiveHref } from '../runningOrderNav';
import {
  canRevealCustomerDeliveryDetails,
  listActiveOrderItems,
  previewRunningOrderItem,
  resolveCustomerOrderAmountLabel,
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

  it('lists packed items with ordered quantity and no invented unit price or image', () => {
    for (const order of DEMO_ORDER_REQUESTS) {
      const delivery = toActiveDeliveryFromRequest(order);
      const items = listActiveOrderItems(delivery);
      assert.ok(items.length >= 1);
      for (const item of items) {
        assert.ok(item.name.trim().length > 0);
        assert.ok(item.qty >= 1);
        assert.equal(resolveLineUnitPriceLabel(item), null);
        assert.equal(resolveProductImageUri(item.imageUrl), null);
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

  it('keeps customer details locked until confirm pickup and previews the first item', () => {
    const delivery = toActiveDeliveryFromRequest(DEMO_ORDER_REQUESTS[0]!);
    assert.equal(canRevealCustomerDeliveryDetails(delivery), false);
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
});
