import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { SLIDE_CONFIRM_THRESHOLD } from '../../constants/slideConfirm';
import { isProtectedDriverPath } from '../../navigation/driverMenu';
import { isOperationalPath } from '../../navigation/accessGuard';
import {
  acceptDemoOrder,
  activateOrderFeedOnCheckIn,
  clearBusyOrder,
  createInitialDemoOrders,
  declineDemoOrder,
} from '../demoOrderState';
import { canRevealCustomerDeliveryDetails } from '../mockDeliveryServices';
import {
  buildNewOrderRequestPresentation,
  isNewOrderRequestSwipeComplete,
  NEW_ORDER_REQUEST_FALLBACK_HREF,
  NEW_ORDER_REQUEST_FORBIDDEN_FIELDS,
  newOrderRequestHref,
} from '../newOrderRequest';
import { DEMO_ORDER_REQUESTS } from '../../constants/dashboardDemo';

describe('New Order Request — privacy before acceptance', () => {
  it('modal presentation never includes order details or customer fields', () => {
    const copy = buildNewOrderRequestPresentation({
      orderId: 'ORD-99',
      assignmentStatus: 'Assigned',
      pickupStore: 'Mayapur Bazaar Hub',
      deliveryArea: 'Gouranga Road area',
      itemCount: 3,
      paymentMethod: 'COD',
    });
    const values = Object.values(copy).join(' | ');
    assert.equal(copy.title, 'New Order Request');
    assert.equal(copy.acceptLabel, 'Accept');
    assert.equal(copy.rejectLabel, 'Reject');
    assert.equal(values.includes('ORD-99'), false);
    assert.equal(values.includes('Mayapur Bazaar Hub'), false);
    assert.equal(values.includes('Gouranga Road'), false);
    assert.equal(values.includes('COD'), false);
    for (const field of NEW_ORDER_REQUEST_FORBIDDEN_FIELDS) {
      assert.equal(values.includes(field), false, field);
    }
  });

  it('modal source does not render customer PII or pre-accept details', () => {
    const source = readFileSync(
      join(__dirname, '../../components/orders/NewOrderRequestModal.tsx'),
      'utf8',
    );
    assert.equal(source.includes('customerName'), false);
    assert.equal(source.includes('customerPhone'), false);
    assert.equal(source.includes('collectAmount'), false);
    assert.equal(source.includes('orderIdLabel'), false);
    assert.match(source, /Accept/);
    assert.match(source, /Reject/);
    assert.match(source, /package/);
    assert.match(source, /onRequestClose/);
  });

  it('reveals customer delivery details after Accept', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    assert.equal(state.runningById[orderId], undefined);
    state = clearBusyOrder(acceptDemoOrder(state, orderId, true).next);
    assert.equal(canRevealCustomerDeliveryDetails(state.runningById[orderId]!), true);
  });
});

describe('New Order Request — swipe helpers retained', () => {
  it('keeps swipe threshold helper for shared SlideToConfirm', () => {
    assert.equal(isNewOrderRequestSwipeComplete(0), false);
    assert.equal(isNewOrderRequestSwipeComplete(SLIDE_CONFIRM_THRESHOLD), true);
  });
});

describe('New Order Request — accept / reject isolation', () => {
  it('accept moves only the target order into Running Orders', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const a = DEMO_ORDER_REQUESTS[0]!.id;
    const b = DEMO_ORDER_REQUESTS[1]!.id;
    const done = acceptDemoOrder(state, a, true);
    assert.equal(done.ok, true);
    if (!done.ok) return;
    state = clearBusyOrder(done.next);
    assert.ok(state.runningById[a]);
    assert.equal(state.runningById[b], undefined);
    assert.ok(state.available.some((o) => o.id === b));
  });

  it('reject does not create a running order and leaves others unchanged', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const a = DEMO_ORDER_REQUESTS[0]!.id;
    const b = DEMO_ORDER_REQUESTS[1]!.id;
    state = clearBusyOrder(acceptDemoOrder(state, a, true).next);
    const beforeA = structuredClone(state.runningById[a]!);
    const declined = declineDemoOrder(state, b);
    assert.equal(declined.ok, true);
    state = declined.next;
    assert.equal(state.runningById[b], undefined);
    assert.deepEqual(state.runningById[a]!.id, beforeA.id);
  });
});

describe('New Order Request — modal presentation + safety', () => {
  it('keeps legacy request path as redirect to Waiting for Orders', () => {
    assert.equal(isProtectedDriverPath('/orders/request'), true);
    assert.equal(isOperationalPath('/orders/request'), true);
    const href = newOrderRequestHref('ORD-1');
    assert.equal(href.pathname, '/orders/request');
    assert.equal(NEW_ORDER_REQUEST_FALLBACK_HREF, '/orders/new');
    const screen = readFileSync(join(__dirname, '../../app/orders/request.tsx'), 'utf8');
    assert.match(screen, /Redirect/);
    assert.match(screen, /NEW_ORDER_REQUEST_FALLBACK_HREF|\/orders\/new/);
  });

  it('alert context presents modal without full-screen request navigation', () => {
    const alert = readFileSync(
      join(__dirname, '../../context/IncomingOrderAlertContext.tsx'),
      'utf8',
    );
    assert.match(alert, /NewOrderRequestModal/);
    assert.equal(alert.includes('router.push(href)'), false);
    assert.equal(alert.includes('newOrderRequestHref'), false);
    assert.match(alert, /duplicate popup|Already presenting/i);
    assert.match(alert, /dismissTo\(deliveryActiveHref/);
  });
});
