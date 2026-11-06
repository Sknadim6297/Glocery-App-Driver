import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  DEMO_ORDER_REQUESTS,
  DEMO_SEED_ACTIVE_DELIVERY,
  DELIVERY_STAGE_LABELS,
  buildTelUrl,
  getDeliveryProgress,
  getStageCtaLabel,
  isValidPhone,
  normalizePhoneDigits,
  normalizeTelTarget,
  resolveCustomerDialTarget,
  resolveStoreDialTarget,
  toActiveDeliveryFromRequest,
} from '../../constants/dashboardDemo';
import { isProtectedDriverPath, getActiveMenuItemId } from '../../navigation/driverMenu';
import {
  acceptDemoOrder,
  activateOrderFeedOnCheckIn,
  advanceDeliveryStage,
  clearActiveDelivery,
  clearBusyOrder,
  clearVisibleOffersOnCheckout,
  completeActiveDelivery,
  createInitialDemoOrders,
  declineDemoOrder,
  expireDemoOrder,
  getDemoOrdersOverview,
  getLatestAcceptedId,
  getNextDeliveryStage,
  hasActiveDelivery,
  isOrderExclusive,
  refreshDemoOrders,
  stampOfferDeadlines,
  sweepExpiredOffers,
} from '../demoOrderState';
import { INCOMING_ORDER_ALERT_MS } from '../../constants/incomingOrderAlert';

function withCheckedInFeed(options?: { includeSeedActive?: boolean }) {
  return activateOrderFeedOnCheckIn(createInitialDemoOrders(), options);
}

function withSeedActiveEnRoute() {
  return withCheckedInFeed({ includeSeedActive: true });
}

describe('Phase 5 demo order Accept', () => {
  it('accepts an available request and removes it from the queue', () => {
    const initial = withCheckedInFeed();
    const target = DEMO_ORDER_REQUESTS[0]!.id;
    const result = acceptDemoOrder(initial, target, true);

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.navigateToActive, true);
    assert.equal(result.next.available.some((o) => o.id === target), false);
    assert.deepEqual(result.next.acceptedIds, [target]);
    assert.equal(result.next.activeDelivery?.id, target);
    assert.equal(result.next.activeDelivery?.stage, 'accepted');
    assert.equal(isOrderExclusive(result.next, target), true);
  });

  it('blocks Accept while checked out', () => {
    const initial = withCheckedInFeed();
    const target = DEMO_ORDER_REQUESTS[0]!.id;
    const result = acceptDemoOrder(initial, target, false);

    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.reason, 'not_checked_in');
    assert.equal(result.next.available.length, initial.available.length);
    assert.deepEqual(result.next.acceptedIds, []);
  });

  it('disables duplicate Accept taps via busy lock', () => {
    let state = withCheckedInFeed();
    const first = DEMO_ORDER_REQUESTS[0]!.id;
    const second = DEMO_ORDER_REQUESTS[1]!.id;
    const accepted = acceptDemoOrder(state, first, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;

    const duplicate = acceptDemoOrder(accepted.next, second, true);
    assert.equal(duplicate.ok, false);
    if (duplicate.ok) return;
    assert.equal(duplicate.reason, 'busy');

    state = clearBusyOrder(accepted.next);
    state = clearActiveDelivery(state);
    const nextAccept = acceptDemoOrder(state, second, true);
    assert.equal(nextAccept.ok, true);
  });
});

describe('Phase 5 demo order Decline', () => {
  it('removes a declined request from the available queue', () => {
    const initial = withCheckedInFeed();
    const target = DEMO_ORDER_REQUESTS[1]!.id;
    const result = declineDemoOrder(initial, target);

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.next.available.some((o) => o.id === target), false);
    assert.deepEqual(result.next.declinedIds, [target]);
    assert.deepEqual(result.next.acceptedIds, []);
  });

  it('does not list an accepted order as available', () => {
    let state = withCheckedInFeed();
    const target = DEMO_ORDER_REQUESTS[0]!.id;
    const accepted = acceptDemoOrder(state, target, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    state = clearBusyOrder(accepted.next);

    assert.equal(state.available.some((o) => o.id === target), false);
    assert.equal(state.acceptedIds.includes(target), true);
    assert.equal(isOrderExclusive(state, target), true);

    const again = acceptDemoOrder(state, target, true);
    assert.equal(again.ok, false);
    if (again.ok) return;
    assert.ok(again.reason === 'already_accepted' || again.reason === 'active_exists');
  });
});

describe('Phase 5 order state consistency', () => {
  it('keeps overview counts coherent after accept and decline', () => {
    let state = withCheckedInFeed();
    const before = getDemoOrdersOverview(state);
    assert.equal(before.available, DEMO_ORDER_REQUESTS.length);

    const declined = declineDemoOrder(state, DEMO_ORDER_REQUESTS[2]!.id);
    assert.equal(declined.ok, true);
    if (!declined.ok) return;
    state = declined.next;

    const accepted = acceptDemoOrder(state, DEMO_ORDER_REQUESTS[0]!.id, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    state = clearBusyOrder(accepted.next);

    const after = getDemoOrdersOverview(state);
    assert.equal(after.available, DEMO_ORDER_REQUESTS.length - 2);
    assert.equal(after.acceptedToday, before.acceptedToday + 1);
    assert.equal(getLatestAcceptedId(state), DEMO_ORDER_REQUESTS[0]!.id);
  });

  it('refresh restores seed requests except accepted or declined', () => {
    let state = withCheckedInFeed();
    const acceptId = DEMO_ORDER_REQUESTS[0]!.id;
    const declineId = DEMO_ORDER_REQUESTS[1]!.id;

    const accepted = acceptDemoOrder(state, acceptId, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    state = clearBusyOrder(accepted.next);

    const declined = declineDemoOrder(state, declineId);
    assert.equal(declined.ok, true);
    if (!declined.ok) return;
    state = declined.next;

    state = { ...state, available: [] };
    state = refreshDemoOrders(state, true);

    assert.equal(state.available.some((o) => o.id === acceptId), false);
    assert.equal(state.available.some((o) => o.id === declineId), false);
    assert.ok(state.available.length >= 1);
  });
});

describe('Phase 5 New Orders navigation targets', () => {
  it('keeps New Orders and Active Delivery on protected routes', () => {
    assert.equal(isProtectedDriverPath('/orders/new'), true);
    assert.equal(isProtectedDriverPath('/delivery/active'), true);
    assert.equal(getActiveMenuItemId('/orders/new'), 'new-orders');
    assert.equal(getActiveMenuItemId('/delivery/active'), 'active-delivery');
  });
});

describe('Phase 6 delivery stage transitions', () => {
  it('walks Accepted → Arrived → Picked Up → En Route with contextual CTAs', () => {
    let state = withCheckedInFeed();
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    const accepted = acceptDemoOrder(state, orderId, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    state = clearBusyOrder(accepted.next);

    assert.equal(state.activeDelivery?.stage, 'accepted');
    assert.equal(getStageCtaLabel('accepted'), "I've Arrived at Store");

    const arrived = advanceDeliveryStage(state);
    assert.equal(arrived.ok, true);
    if (!arrived.ok) return;
    state = clearBusyOrder(arrived.next);
    assert.equal(state.activeDelivery?.stage, 'arrived_pickup');
    assert.equal(getStageCtaLabel('arrived_pickup'), 'Confirm Pickup');

    const picked = advanceDeliveryStage(state);
    assert.equal(picked.ok, true);
    if (!picked.ok) return;
    state = clearBusyOrder(picked.next);
    assert.equal(state.activeDelivery?.stage, 'picked_up');
    assert.equal(getStageCtaLabel('picked_up'), 'Start Delivery');

    const enRoute = advanceDeliveryStage(state);
    assert.equal(enRoute.ok, true);
    if (!enRoute.ok) return;
    state = clearBusyOrder(enRoute.next);
    assert.equal(state.activeDelivery?.stage, 'en_route');
    assert.equal(getStageCtaLabel('en_route'), 'Complete Delivery');
  });

  it('allows only valid forward stage transitions', () => {
    assert.equal(getNextDeliveryStage('accepted'), 'arrived_pickup');
    assert.equal(getNextDeliveryStage('en_route'), 'delivered');
    assert.equal(getNextDeliveryStage('delivered'), null);

    let state = withSeedActiveEnRoute();
    assert.equal(state.activeDelivery?.id, DEMO_SEED_ACTIVE_DELIVERY.id);
    assert.equal(state.activeDelivery?.stage, 'en_route');

    const advanced = advanceDeliveryStage(state);
    assert.equal(advanced.ok, true);
    if (!advanced.ok) return;
    assert.equal(advanced.stage, 'delivered');
    state = clearBusyOrder(advanced.next);
    assert.equal(state.activeDelivery?.stage, 'delivered');
  });

  it('rejects invalid / terminal stage advances', () => {
    let state = withSeedActiveEnRoute();
    const toDelivered = advanceDeliveryStage(state);
    assert.equal(toDelivered.ok, true);
    if (!toDelivered.ok) return;
    state = clearBusyOrder(toDelivered.next);

    const terminal = advanceDeliveryStage(state);
    assert.equal(terminal.ok, false);
    if (terminal.ok) return;
    assert.equal(terminal.reason, 'terminal');

    const empty = advanceDeliveryStage(clearActiveDelivery(state));
    assert.equal(empty.ok, false);
    if (empty.ok) return;
    assert.equal(empty.reason, 'empty');
  });

  it('protects against duplicate stage transitions', () => {
    let state = withCheckedInFeed();
    const accepted = acceptDemoOrder(state, DEMO_ORDER_REQUESTS[0]!.id, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    state = clearBusyOrder(accepted.next);

    const first = advanceDeliveryStage(state);
    assert.equal(first.ok, true);
    if (!first.ok) return;

    const duplicate = advanceDeliveryStage(first.next);
    assert.equal(duplicate.ok, false);
    if (duplicate.ok) return;
    assert.equal(duplicate.reason, 'busy');
  });
});

describe('Phase 6 completed delivery history', () => {
  it('completes from En Route into history and clears Active Delivery', () => {
    let state = withCheckedInFeed();
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    const accepted = acceptDemoOrder(state, orderId, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    state = clearBusyOrder(accepted.next);

    assert.equal(state.history.some((h) => h.id === orderId && h.source === 'session'), false);

    for (let i = 0; i < 3; i += 1) {
      const step = advanceDeliveryStage(state);
      assert.equal(step.ok, true);
      if (!step.ok) return;
      state = clearBusyOrder(step.next);
    }
    assert.equal(state.activeDelivery?.stage, 'en_route');

    const completed = completeActiveDelivery(state, '3:00 PM', {
      deliveryOtpVerified: true,
      deliveryOtpOrderId: orderId,
    });
    assert.equal(completed.ok, true);
    if (!completed.ok) return;
    state = completed.next;

    assert.equal(hasActiveDelivery(state), false);
    assert.equal(state.history[0]?.id, orderId);
    assert.equal(state.history[0]?.status, 'completed');
    assert.equal(state.history[0]?.source, 'session');
    assert.equal(state.acceptedIds.includes(orderId), true);
  });

  it('rejects completing before En Route', () => {
    let state = withCheckedInFeed();
    const accepted = acceptDemoOrder(state, DEMO_ORDER_REQUESTS[0]!.id, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    state = clearBusyOrder(accepted.next);
    assert.equal(state.activeDelivery?.stage, 'accepted');

    const early = completeActiveDelivery(state, '3:00 PM');
    assert.equal(early.ok, false);
    if (early.ok) return;
    assert.equal(early.reason, 'not_en_route');
    assert.equal(hasActiveDelivery(early.next), true);
  });

  it('requires cash collected confirmation for COD with collect amount', () => {
    let state = withCheckedInFeed();
    const orderId = DEMO_ORDER_REQUESTS[1]!.id;
    const accepted = acceptDemoOrder(state, orderId, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    state = clearBusyOrder(accepted.next);

    for (let i = 0; i < 3; i += 1) {
      const step = advanceDeliveryStage(state);
      assert.equal(step.ok, true);
      if (!step.ok) return;
      state = clearBusyOrder(step.next);
    }
    assert.equal(state.activeDelivery?.stage, 'en_route');
    assert.equal(state.activeDelivery?.payment, 'COD');
    assert.equal(state.activeDelivery?.collectAmount, '₹420');

    const missingOtp = completeActiveDelivery(state, '3:04 PM', {
      cashCollectedConfirmed: true,
    });
    assert.equal(missingOtp.ok, false);
    if (!missingOtp.ok) assert.equal(missingOtp.reason, 'otp_required');

    const missingConfirm = completeActiveDelivery(state, '3:05 PM', {
      deliveryOtpVerified: true,
      deliveryOtpOrderId: orderId,
    });
    assert.equal(missingConfirm.ok, false);
    if (missingConfirm.ok) return;
    assert.equal(missingConfirm.reason, 'cod_not_confirmed');

    const done = completeActiveDelivery(state, '3:06 PM', {
      cashCollectedConfirmed: true,
      deliveryOtpVerified: true,
      deliveryOtpOrderId: orderId,
    });
    assert.equal(done.ok, true);
    if (!done.ok) return;
    assert.equal(hasActiveDelivery(done.next), false);
    assert.equal(done.next.history[0]?.total, '₹420');
  });

  it('blocks COD completion when collect amount is missing', () => {
    let state = withCheckedInFeed();
    const accepted = acceptDemoOrder(state, DEMO_ORDER_REQUESTS[0]!.id, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    state = clearBusyOrder(accepted.next);
    state = {
      ...state,
      activeDelivery: {
        ...state.activeDelivery!,
        payment: 'COD',
        collectAmount: undefined,
        stage: 'en_route',
      },
    };

    const blocked = completeActiveDelivery(state, '3:10 PM', {
      cashCollectedConfirmed: true,
      deliveryOtpVerified: true,
      deliveryOtpOrderId: DEMO_ORDER_REQUESTS[0]!.id,
    });
    assert.equal(blocked.ok, false);
    if (blocked.ok) return;
    assert.equal(blocked.reason, 'cod_missing');
    assert.equal(hasActiveDelivery(blocked.next), true);
  });

  it('rejects OTP verified for a different order id', () => {
    let state = withCheckedInFeed();
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    const accepted = acceptDemoOrder(state, orderId, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    state = clearBusyOrder(accepted.next);
    for (let i = 0; i < 3; i += 1) {
      const step = advanceDeliveryStage(state);
      assert.equal(step.ok, true);
      if (!step.ok) return;
      state = clearBusyOrder(step.next);
    }

    const mismatched = completeActiveDelivery(state, '3:20 PM', {
      deliveryOtpVerified: true,
      deliveryOtpOrderId: 'OTHER-ORDER',
    });
    assert.equal(mismatched.ok, false);
    if (!mismatched.ok) assert.equal(mismatched.reason, 'otp_order_mismatch');
  });
});

describe('Phase 6 active-order conflict and sync', () => {
  it('does not overwrite an existing active delivery on accept', () => {
    const state = withSeedActiveEnRoute();
    assert.equal(state.activeDelivery?.id, DEMO_SEED_ACTIVE_DELIVERY.id);
    const conflict = acceptDemoOrder(state, DEMO_ORDER_REQUESTS[0]!.id, true);
    assert.equal(conflict.ok, false);
    if (conflict.ok) return;
    assert.equal(conflict.reason, 'active_exists');
    assert.equal(conflict.next.activeDelivery?.id, DEMO_SEED_ACTIVE_DELIVERY.id);
    assert.equal(conflict.next.available.some((o) => o.id === DEMO_ORDER_REQUESTS[0]!.id), true);
  });

  it('keeps New Orders queue synchronized when accepting into empty active slot', () => {
    let state = withCheckedInFeed();
    const id = DEMO_ORDER_REQUESTS[1]!.id;
    const accepted = acceptDemoOrder(state, id, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    state = clearBusyOrder(accepted.next);

    assert.equal(state.available.some((o) => o.id === id), false);
    assert.equal(state.activeDelivery?.id, id);
    assert.equal(state.activeDelivery?.payment, 'COD');
    assert.equal(state.activeDelivery?.collectAmount, '₹420');
    assert.notEqual(state.activeDelivery?.collectAmount, state.activeDelivery?.payout);
  });

  it('preserves active delivery while finishing without check-in eligibility for new accepts', () => {
    let state = withSeedActiveEnRoute();
    const activeId = state.activeDelivery!.id;

    const blocked = acceptDemoOrder(state, DEMO_ORDER_REQUESTS[0]!.id, false);
    assert.equal(blocked.ok, false);
    assert.equal(blocked.next.activeDelivery?.id, activeId);

    const done = completeActiveDelivery(state, '4:10 PM', {
      deliveryOtpVerified: true,
      deliveryOtpOrderId: activeId,
    });
    assert.equal(done.ok, true);
    if (!done.ok) return;
    assert.equal(hasActiveDelivery(done.next), false);
    assert.ok(done.next.history.some((h) => h.id === activeId && h.source === 'session'));
  });

  it('exposes empty active-delivery state after completion', () => {
    let state = withSeedActiveEnRoute();
    const done = completeActiveDelivery(state, '5:00 PM', {
      deliveryOtpVerified: true,
      deliveryOtpOrderId: state.activeDelivery!.id,
    });
    assert.equal(done.ok, true);
    if (!done.ok) return;
    assert.equal(hasActiveDelivery(done.next), false);
    assert.equal(done.next.activeDelivery, null);
  });

  it('keeps stage labels and progress coherent', () => {
    assert.equal(DELIVERY_STAGE_LABELS.en_route, 'En Route');
    assert.ok(getDeliveryProgress('en_route') > 0);
    assert.equal(getDeliveryProgress('en_route'), 1);
    assert.equal(getDeliveryProgress('delivered'), 1);
  });

  it('does not invent phone numbers for call actions', () => {
    assert.equal(isValidPhone(undefined), false);
    assert.equal(isValidPhone(''), false);
    assert.equal(isValidPhone('123'), false);
    assert.equal(isValidPhone('+91 98765 43210'), true);
    assert.equal(DEMO_ORDER_REQUESTS.every((o) => !o.storePhone && !o.customerPhone), true);
    assert.equal(DEMO_SEED_ACTIVE_DELIVERY.storePhone, undefined);
    assert.equal(DEMO_SEED_ACTIVE_DELIVERY.customerPhone, undefined);
  });
});

describe('Customer call dial helpers', () => {
  it('normalizes and validates phone numbers for tel URLs', () => {
    assert.equal(normalizePhoneDigits('+91 98765-43210'), '919876543210');
    assert.equal(normalizeTelTarget('+91 98765 43210'), '+919876543210');
    assert.equal(normalizeTelTarget('09876543210'), '09876543210');
    assert.equal(buildTelUrl('+91 98765 43210'), 'tel:+919876543210');
    assert.equal(buildTelUrl('12345'), null);
    assert.equal(buildTelUrl(undefined), null);
  });

  it('marks missing customer numbers as unavailable', () => {
    const missing = resolveCustomerDialTarget(undefined, '9876543210');
    assert.equal(missing.ok, false);
    if (missing.ok) return;
    assert.equal(missing.reason, 'missing');

    const active = toActiveDeliveryFromRequest(DEMO_ORDER_REQUESTS[0]!);
    assert.equal(active.customerPhone, undefined);
    const fromOrder = resolveCustomerDialTarget(active.customerPhone);
    assert.equal(fromOrder.ok, false);
  });

  it('never uses the driver registered number as the customer dial target', () => {
    const driver = '9876543210';
    const exact = resolveCustomerDialTarget(driver, driver);
    assert.equal(exact.ok, false);
    if (exact.ok) return;
    assert.equal(exact.reason, 'driver_number');

    const withCountry = resolveCustomerDialTarget('+91 98765 43210', '9876543210');
    assert.equal(withCountry.ok, false);
    if (withCountry.ok) return;
    assert.equal(withCountry.reason, 'driver_number');
  });

  it('resolves a valid distinct customer number for dialer open', () => {
    const result = resolveCustomerDialTarget('+91 99887 76655', '9876543210');
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.telUrl, 'tel:+919988776655');
  });

  it('keeps store dial separate from customer dial', () => {
    assert.equal(resolveStoreDialTarget(undefined).ok, false);
    const store = resolveStoreDialTarget('033 1234 5678');
    assert.equal(store.ok, true);
    if (!store.ok) return;
    assert.equal(store.telUrl, 'tel:03312345678');
  });
});

describe('Store duty order feed gating', () => {
  it('starts with no visible offers until check-in', () => {
    const initial = createInitialDemoOrders();
    assert.equal(initial.available.length, 0);
    assert.equal(initial.activeDelivery, null);
  });

  it('check-in does not manufacture an active delivery by default', () => {
    const state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    assert.equal(state.activeDelivery, null);
    assert.ok(state.available.length >= 1);
  });

  it('checked-out driver receives no new order requests', () => {
    let state = withCheckedInFeed();
    assert.ok(state.available.length > 0);
    state = clearVisibleOffersOnCheckout(state);
    assert.equal(state.available.length, 0);
    state = refreshDemoOrders(state, false);
    assert.equal(state.available.length, 0);
  });

  it('checked-in driver can receive eligible preview requests', () => {
    const state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    assert.ok(state.available.length >= 1);
    assert.ok(state.available.every((o) => DEMO_ORDER_REQUESTS.some((s) => s.id === o.id)));
  });

  it('does not resurrect declined orders after duty transitions', () => {
    let state = withCheckedInFeed();
    const declineId = DEMO_ORDER_REQUESTS[0]!.id;
    const declined = declineDemoOrder(state, declineId);
    assert.equal(declined.ok, true);
    if (!declined.ok) return;
    state = clearVisibleOffersOnCheckout(declined.next);
    state = activateOrderFeedOnCheckIn(state);
    assert.equal(state.available.some((o) => o.id === declineId), false);
  });
});

describe('Incoming offer expiry', () => {
  it('expires an available offer and blocks later accept', () => {
    let state = withCheckedInFeed();
    const target = DEMO_ORDER_REQUESTS[0]!.id;
    const expired = expireDemoOrder(state, target);
    assert.equal(expired.ok, true);
    if (!expired.ok) return;
    state = expired.next;
    assert.equal(state.available.some((o) => o.id === target), false);
    assert.equal(state.expiredIds.includes(target), true);

    const accepted = acceptDemoOrder(state, target, true);
    assert.equal(accepted.ok, false);
    if (accepted.ok) return;
    assert.equal(accepted.reason, 'expired');
  });

  it('does not resurrect expired offers on refresh or re-check-in', () => {
    let state = withCheckedInFeed();
    const target = DEMO_ORDER_REQUESTS[0]!.id;
    const expired = expireDemoOrder(state, target);
    assert.equal(expired.ok, true);
    if (!expired.ok) return;
    state = refreshDemoOrders(expired.next, true);
    assert.equal(state.available.some((o) => o.id === target), false);
    state = clearVisibleOffersOnCheckout(state);
    state = activateOrderFeedOnCheckIn(state);
    assert.equal(state.available.some((o) => o.id === target), false);
  });

  it('stamps staggered radar deadlines on check-in and sweeps expired offers', () => {
    const now = 1_700_000_000_000;
    const state = activateOrderFeedOnCheckIn(createInitialDemoOrders(), undefined, now);
    assert.ok(state.available.length >= 2);
    assert.equal(state.available[0]!.offerDeadlineAt, now + INCOMING_ORDER_ALERT_MS);
    assert.ok(
      (state.available[1]!.offerDeadlineAt ?? 0) >
        (state.available[0]!.offerDeadlineAt ?? 0),
    );

    const afterFirst = sweepExpiredOffers(state, now + INCOMING_ORDER_ALERT_MS + 1);
    assert.equal(afterFirst.available.some((o) => o.id === state.available[0]!.id), false);
    assert.equal(afterFirst.expiredIds.includes(state.available[0]!.id), true);
    assert.ok(afterFirst.available.length >= 1);
  });

  it('stampOfferDeadlines assigns absolute windows to every order', () => {
    const now = 5_000;
    const stamped = stampOfferDeadlines(DEMO_ORDER_REQUESTS.slice(0, 3), now);
    assert.equal(stamped.length, 3);
    assert.ok(stamped.every((order) => typeof order.offerDeadlineAt === 'number'));
  });
});
