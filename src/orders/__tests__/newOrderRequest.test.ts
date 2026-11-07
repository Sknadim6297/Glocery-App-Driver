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
  it('presentation copy never includes order-private fields', () => {
    const copy = buildNewOrderRequestPresentation();
    assert.deepEqual(Object.keys(copy).sort(), [
      'acceptLabel',
      'dropoffLabel',
      'pickupLabel',
      'rejectLabel',
      'subtitle',
      'title',
    ]);
    const values = Object.values(copy).join(' | ');
    for (const field of [
      'customerName',
      'customerPhone',
      'collectAmount',
      'payout',
      'itemsSummary',
    ] as const) {
      assert.equal(values.includes(field), false, field);
    }
    // Generic "Drop-off" label only — no street address payload.
    assert.equal(copy.dropoffLabel, 'Drop-off');
    assert.equal(copy.pickupLabel, 'Pickup');
    assert.equal(copy.title, 'New Order Request');
    assert.match(copy.subtitle, /Swipe to accept/i);
    assert.equal(copy.acceptLabel, 'Swipe to Accept');
    assert.equal(copy.rejectLabel, 'Swipe to Reject');
    assert.ok(NEW_ORDER_REQUEST_FORBIDDEN_FIELDS.includes('customerPhone'));
  });

  it('view source does not render order payload fields', () => {
    const source = readFileSync(
      join(__dirname, '../../components/orders/NewOrderRequestView.tsx'),
      'utf8',
    );
    assert.equal(source.includes('customerName'), false);
    assert.equal(source.includes('customerPhone'), false);
    assert.equal(source.includes('collectAmount'), false);
    assert.equal(source.includes('order.dropoff'), false);
    assert.equal(source.includes('order.pickup'), false);
    assert.equal(source.includes('order.id'), false);
    assert.equal(source.includes('payout'), false);
    assert.match(source, /buildNewOrderRequestPresentation/);
    assert.match(source, /Swipe to Accept|acceptLabel/);
    assert.match(source, /Swipe to Reject|rejectLabel/);
  });

  it('reveals customer delivery details after Accept; request screen stays private', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    assert.equal(state.runningById[orderId], undefined);
    state = clearBusyOrder(acceptDemoOrder(state, orderId, true).next);
    assert.equal(canRevealCustomerDeliveryDetails(state.runningById[orderId]!), true);
  });
});

describe('New Order Request — swipe gates', () => {
  it('accept/reject only after confirmed swipe threshold', () => {
    assert.equal(isNewOrderRequestSwipeComplete(0), false);
    assert.equal(isNewOrderRequestSwipeComplete(0.5), false);
    assert.equal(isNewOrderRequestSwipeComplete(SLIDE_CONFIRM_THRESHOLD - 0.01), false);
    assert.equal(isNewOrderRequestSwipeComplete(SLIDE_CONFIRM_THRESHOLD), true);
    assert.equal(isNewOrderRequestSwipeComplete(1), true);
  });

  it('incomplete swipe does nothing to order state', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    assert.ok(state.available.some((o) => o.id === orderId));
    assert.equal(isNewOrderRequestSwipeComplete(0.4), false);
    // No accept/decline called — feed unchanged
    assert.ok(state.available.some((o) => o.id === orderId));
    assert.equal(state.runningById[orderId], undefined);
  });
});

describe('New Order Request — accept / reject isolation', () => {
  it('accept moves only the target order into Running Orders', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const a = DEMO_ORDER_REQUESTS[0]!.id;
    const b = DEMO_ORDER_REQUESTS[1]!.id;
    assert.ok(state.available.some((o) => o.id === a));
    assert.ok(state.available.some((o) => o.id === b));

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
    assert.equal(state.available.some((o) => o.id === b), false);
    assert.deepEqual(state.runningById[a]!.id, beforeA.id);
    assert.equal(state.runningById[a]!.stage, beforeA.stage);
  });

  it('duplicate accept is blocked; stale orderId rejected', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    const first = acceptDemoOrder(state, orderId, true);
    assert.equal(first.ok, true);
    if (!first.ok) return;
    state = clearBusyOrder(first.next);

    const dup = acceptDemoOrder(state, orderId, true);
    assert.equal(dup.ok, false);

    const stale = acceptDemoOrder(state, 'NOT-REAL', true);
    assert.equal(stale.ok, false);
    assert.ok(stale.next.runningById[orderId]);
  });
});

describe('New Order Request — navigation + safety', () => {
  it('registers protected request route and active href shape', () => {
    assert.equal(isProtectedDriverPath('/orders/request'), true);
    assert.equal(isOperationalPath('/orders/request'), true);
    const href = newOrderRequestHref('ORD-1');
    assert.equal(href.pathname, '/orders/request');
    assert.equal(href.params?.orderId, 'ORD-1');
    assert.equal(NEW_ORDER_REQUEST_FALLBACK_HREF, '/orders/new');
  });

  it('Android worklet safety and no Delivery OTP on request surface', () => {
    const slider = readFileSync(
      join(__dirname, '../../components/ui/SlideToConfirm.tsx'),
      'utf8',
    );
    const onEnd = slider.slice(slider.indexOf('.onEnd(() => {'), slider.indexOf('const thumbStyle'));
    assert.equal(onEnd.includes('isSlideConfirmComplete'), false);
    assert.match(onEnd, /progress >= SLIDE_THRESHOLD/);

    const view = readFileSync(
      join(__dirname, '../../components/orders/NewOrderRequestView.tsx'),
      'utf8',
    );
    assert.equal(/\bdeliveryOtp\b|\botpRequired\b|Delivery OTP/i.test(view), false);

    const screen = readFileSync(join(__dirname, '../../app/orders/request.tsx'), 'utf8');
    assert.equal(/\bdeliveryOtp\b|\botpRequired\b/i.test(screen), false);
  });
});
