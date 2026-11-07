import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  DEMO_ORDER_REQUESTS,
  DEMO_SEED_ACTIVE_DELIVERY,
  DELIVERY_STAGE_LABELS,
  buildTelUrl,
  getArrivedCustomerCtaLabel,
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
  advanceToCustomerHandoffReady,
  advanceToEnRouteWithPickupGates,
  clearActiveDelivery,
  clearBusyOrder,
  clearVisibleOffersOnCheckout,
  completeActiveDelivery,
  addProofPhoto,
  confirmCustomerPayment,
  confirmPieceReview,
  confirmProofPhotos,
  createInitialDemoOrders,
  declineDemoOrder,
  ensurePieceReviewDraft,
  expireDemoOrder,
  getDemoOrdersOverview,
  getLatestAcceptedId,
  getNextDeliveryStage,
  hasActiveDelivery,
  isDriverBusyWithActiveOrder,
  isOrderExclusive,
  refreshDemoOrders,
  removeProofPhoto,
  replaceProofPhoto,
  setPieceRejectionReason,
  setPieceReviewItemQty,
  stampOfferDeadlines,
  sweepExpiredOffers,
  verifyAllActiveBagsPreview,
} from '../demoOrderState';
import { INCOMING_ORDER_ALERT_MS } from '../../constants/incomingOrderAlert';
import { MAX_PROOF_PHOTOS, sumPieceReviewDelivered } from '../mockDeliveryServices';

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
    assert.equal(result.next.activeDelivery?.stage, 'arrived_pickup');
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

describe('Phase 5 demo order Decline (F0 store-assigned)', () => {
  it('declines store-assigned orders from the available queue', () => {
    const initial = withCheckedInFeed();
    const target = DEMO_ORDER_REQUESTS[1]!.id;
    const result = declineDemoOrder(initial, target);

    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.next.available.some((o) => o.id === target), false);
    assert.deepEqual(result.next.declinedIds, [target]);
  });

  it('does not list an opened assignment as available', () => {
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
  it('keeps overview counts coherent after opening an assignment', () => {
    let state = withCheckedInFeed();
    const before = getDemoOrdersOverview(state);
    assert.equal(before.available, DEMO_ORDER_REQUESTS.length);

    const declined = declineDemoOrder(state, DEMO_ORDER_REQUESTS[2]!.id);
    assert.equal(declined.ok, true);
    if (declined.ok) state = declined.next;

    const accepted = acceptDemoOrder(state, DEMO_ORDER_REQUESTS[0]!.id, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    state = clearBusyOrder(accepted.next);

    const after = getDemoOrdersOverview(state);
    // Declined + accepted removed; unrelated offer remains until refresh suppress (Step 2B).
    assert.equal(after.available, 1);
    assert.equal(after.acceptedToday, before.acceptedToday + 1);
    assert.equal(getLatestAcceptedId(state), DEMO_ORDER_REQUESTS[0]!.id);
  });

  it('refresh restores assigned seed requests except opened assignments', () => {
    let state = withCheckedInFeed();
    const acceptId = DEMO_ORDER_REQUESTS[0]!.id;
    const otherId = DEMO_ORDER_REQUESTS[1]!.id;

    const accepted = acceptDemoOrder(state, acceptId, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    state = clearBusyOrder(accepted.next);

    state = refreshDemoOrders(state, true);
    // Step 2B: refresh keeps unrelated offers while a running order exists.
    assert.equal(state.available.some((o) => o.id === acceptId), false);
    assert.equal(state.available.some((o) => o.id === otherId), true);

    state = clearActiveDelivery(state);
    state = refreshDemoOrders(state, true);

    assert.equal(state.available.some((o) => o.id === acceptId), false);
    assert.equal(state.available.some((o) => o.id === otherId), true);
    assert.ok(state.available.every((o) => o.storeAssigned));
  });
});

describe('Phase 5 New Orders navigation targets', () => {
  it('keeps New Orders and Active Delivery on protected routes', () => {
    assert.equal(isProtectedDriverPath('/orders/new'), true);
    assert.equal(isProtectedDriverPath('/delivery/active'), true);
    assert.equal(isProtectedDriverPath('/delivery/pickup-scan'), true);
    assert.equal(isProtectedDriverPath('/delivery/piece-review'), true);
    assert.equal(getActiveMenuItemId('/orders/new'), 'new-orders');
    assert.equal(getActiveMenuItemId('/delivery/active'), 'active-delivery');
  });
});

describe('Phase 6 delivery stage transitions', () => {
  it('walks Arrived Pickup → Picked Up → En Route with contextual CTAs', () => {
    let state = withCheckedInFeed();
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    const accepted = acceptDemoOrder(state, orderId, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    state = clearBusyOrder(accepted.next);

    // Store check-in already places the driver at the hub — no "I've Arrived at Store".
    assert.equal(state.activeDelivery?.stage, 'arrived_pickup');
    assert.notEqual(getStageCtaLabel('accepted'), "I've Arrived at Store");
    assert.equal(getStageCtaLabel('arrived_pickup'), 'Confirm Pickup');

    const blockedPickup = advanceDeliveryStage(state);
    assert.equal(blockedPickup.ok, false);
    if (!blockedPickup.ok) assert.equal(blockedPickup.reason, 'pickup_unverified');

    const walked = advanceToEnRouteWithPickupGates(state);
    assert.equal(walked.ok, true);
    if (!walked.ok) return;
    state = walked.next;
    assert.equal(state.activeDelivery?.stage, 'en_route');
    assert.equal(getStageCtaLabel('en_route'), 'Reached Customer');
    assert.equal(getStageCtaLabel('picked_up'), 'Start Delivery');

    const reached = advanceDeliveryStage(state);
    assert.equal(reached.ok, true);
    if (!reached.ok) return;
    state = clearBusyOrder(reached.next);
    assert.equal(state.activeDelivery?.stage, 'arrived_customer');
    assert.equal(getStageCtaLabel('arrived_customer'), 'Review items');
  });

  it('allows only valid forward stage transitions', () => {
    assert.equal(getNextDeliveryStage('accepted'), 'arrived_pickup');
    assert.equal(getNextDeliveryStage('en_route'), 'arrived_customer');
    assert.equal(getNextDeliveryStage('arrived_customer'), 'delivered');
    assert.equal(getNextDeliveryStage('delivered'), null);

    let state = withSeedActiveEnRoute();
    assert.equal(state.activeDelivery?.id, DEMO_SEED_ACTIVE_DELIVERY.id);
    assert.equal(state.activeDelivery?.stage, 'en_route');

    const reached = advanceDeliveryStage(state);
    assert.equal(reached.ok, true);
    if (!reached.ok) return;
    assert.equal(reached.stage, 'arrived_customer');
    state = clearBusyOrder(reached.next);
    assert.equal(state.activeDelivery?.stage, 'arrived_customer');

    // Delivered must go through completeActiveDelivery — not stage advance.
    const advanced = advanceDeliveryStage(state);
    assert.equal(advanced.ok, false);
    if (!advanced.ok) assert.equal(advanced.reason, 'invalid');
    assert.equal(state.activeDelivery?.stage, 'arrived_customer');
  });

  it('rejects invalid / terminal stage advances', () => {
    let state = withSeedActiveEnRoute();
    const toCustomer = advanceDeliveryStage(state);
    assert.equal(toCustomer.ok, true);
    if (!toCustomer.ok) return;
    state = clearBusyOrder(toCustomer.next);

    const toDelivered = advanceDeliveryStage(state);
    assert.equal(toDelivered.ok, false);
    if (!toDelivered.ok) assert.equal(toDelivered.reason, 'invalid');
    assert.equal(state.activeDelivery?.stage, 'arrived_customer');

    const empty = advanceDeliveryStage(clearActiveDelivery(state));
    assert.equal(empty.ok, false);
    if (empty.ok) return;
    assert.equal(empty.reason, 'empty');
  });

  it('protects against duplicate stage transitions', () => {
    let state = withCheckedInFeed();
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    const accepted = acceptDemoOrder(state, orderId, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    state = clearBusyOrder(accepted.next);
    state = verifyAllActiveBagsPreview(state);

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
  it('completes from customer handoff into history and clears Active Delivery', () => {
    let state = withCheckedInFeed();
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    const accepted = acceptDemoOrder(state, orderId, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    const walked = advanceToCustomerHandoffReady(clearBusyOrder(accepted.next), orderId);
    assert.equal(walked.ok, true);
    if (!walked.ok) return;
    state = walked.next;

    assert.equal(state.history.some((h) => h.id === orderId && h.source === 'session'), false);
    assert.equal(state.activeDelivery?.stage, 'arrived_customer');

    const completed = completeActiveDelivery(state, '3:00 PM', {
      proofPhotoVerified: true,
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

  it('rejects completing before customer handoff', () => {
    let state = withCheckedInFeed();
    const accepted = acceptDemoOrder(state, DEMO_ORDER_REQUESTS[0]!.id, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    state = clearBusyOrder(accepted.next);
    assert.equal(state.activeDelivery?.stage, 'arrived_pickup');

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
    const walked = advanceToCustomerHandoffReady(clearBusyOrder(accepted.next), orderId);
    assert.equal(walked.ok, true);
    if (!walked.ok) return;
    state = walked.next;
    assert.equal(state.activeDelivery?.stage, 'arrived_customer');
    assert.equal(state.activeDelivery?.payment, 'COD');
    assert.equal(state.activeDelivery?.collectAmount, '₹420');

    // Explicit false overrides the stored Confirm Payment cash flag.
    const missingConfirm = completeActiveDelivery(state, '3:05 PM', {
      paymentMode: 'cash',
      cashCollectedConfirmed: false,
      proofPhotoVerified: true,
    });
    assert.equal(missingConfirm.ok, false);
    if (missingConfirm.ok) return;
    assert.equal(missingConfirm.reason, 'cod_not_confirmed');

    const done = completeActiveDelivery(state, '3:06 PM', {
      paymentMode: 'cash',
      cashCollectedConfirmed: true,
      proofPhotoVerified: true,
    });
    assert.equal(done.ok, true);
    if (!done.ok) return;
    assert.equal(hasActiveDelivery(done.next), false);
    assert.equal(done.next.history[0]?.total, '₹420.00');
  });

  it('blocks COD completion when collect amount is missing', () => {
    let state = withCheckedInFeed();
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    const accepted = acceptDemoOrder(state, orderId, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    const walked = advanceToCustomerHandoffReady(clearBusyOrder(accepted.next), orderId);
    assert.equal(walked.ok, true);
    if (!walked.ok) return;
    state = walked.next;
    const current = state.runningById[orderId]!;
    const patched = {
      ...current,
      payment: 'COD' as const,
      collectAmount: undefined,
      originalBillPaise: undefined,
      customerPaymentRecord: {
        orderId,
        mode: 'cash' as const,
        amountLabel: '',
        writesCodLedger: true,
        recordedAt: Date.now(),
      },
      billSnapshot: {
        status: 'no_adjustment' as const,
        unresolvedReasons: [] as string[],
        hasRejections: false,
        prepaidReconciliationNeeded: false,
      },
    };
    state = {
      ...state,
      runningById: { ...state.runningById, [orderId]: patched },
      activeDelivery: patched,
    };

    const blocked = completeActiveDelivery(state, '3:10 PM', {
      orderId,
      paymentMode: 'cash',
      cashCollectedConfirmed: true,
      proofPhotoVerified: true,
    });
    assert.equal(blocked.ok, false);
    if (blocked.ok) return;
    assert.equal(blocked.reason, 'cod_missing');
    assert.equal(hasActiveDelivery(blocked.next), true);
  });

  it('rejects completion for a stale / missing order id', () => {
    let state = withCheckedInFeed();
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    const accepted = acceptDemoOrder(state, orderId, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    const walked = advanceToCustomerHandoffReady(clearBusyOrder(accepted.next), orderId);
    assert.equal(walked.ok, true);
    if (!walked.ok) return;
    state = walked.next;

    const stale = completeActiveDelivery(state, '3:20 PM', {
      orderId: 'OTHER-ORDER',
      proofPhotoVerified: true,
    });
    assert.equal(stale.ok, false);
    if (!stale.ok) assert.equal(stale.reason, 'wrong_order');
  });
});

describe('Phase 6 active-order conflict and sync', () => {
  it('preserves an existing running order when accepting another (multi-order)', () => {
    let state = withSeedActiveEnRoute();
    assert.equal(state.activeDelivery?.id, DEMO_SEED_ACTIVE_DELIVERY.id);
    assert.equal(isDriverBusyWithActiveOrder(state), true);
    // Step 2B: seed-active check-in still loads remaining store-assigned offers.
    assert.ok(state.available.length >= 1);

    const extra = state.available[0]!;
    const accepted = acceptDemoOrder(state, extra.id, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    state = clearBusyOrder(accepted.next);

    assert.equal(state.runningOrderIds.length, 2);
    assert.ok(state.runningById[DEMO_SEED_ACTIVE_DELIVERY.id]);
    assert.ok(state.runningById[extra.id]);
    assert.equal(state.selectedOrderId, extra.id);
    assert.equal(state.activeDelivery?.id, extra.id);
    assert.equal(
      state.runningById[DEMO_SEED_ACTIVE_DELIVERY.id]?.stage,
      DEMO_SEED_ACTIVE_DELIVERY.stage,
    );
  });

  it('keeps New Orders queue synchronized when accepting into empty active slot', () => {
    let state = withCheckedInFeed();
    const id = DEMO_ORDER_REQUESTS[1]!.id;
    const accepted = acceptDemoOrder(state, id, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    state = clearBusyOrder(accepted.next);

    assert.equal(state.available.some((o) => o.id === id), false);
    assert.ok(state.available.length >= 1);
    assert.equal(isDriverBusyWithActiveOrder(state), true);
    assert.equal(state.activeDelivery?.id, id);
    assert.equal(state.runningById[id]?.payment, 'COD');
    assert.equal(state.activeDelivery?.payment, 'COD');
    assert.equal(state.activeDelivery?.collectAmount, '₹420');
    assert.notEqual(state.activeDelivery?.collectAmount, state.activeDelivery?.payout);
  });

  it('keeps unrelated offers available while running and restores after completion', () => {
    let state = withCheckedInFeed();
    assert.ok(state.available.length > 1);
    const orderId = DEMO_ORDER_REQUESTS[0]!.id;
    const accepted = acceptDemoOrder(state, orderId, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    state = clearBusyOrder(accepted.next);
    // Step 2B: unrelated offers remain while running orders exist.
    assert.equal(state.available.some((o) => o.id === orderId), false);
    assert.ok(state.available.length >= 1);

    state = refreshDemoOrders(state, true);
    assert.equal(state.available.some((o) => o.id === orderId), false);
    assert.ok(state.available.length >= 1);

    const walked = advanceToCustomerHandoffReady(state, orderId);
    assert.equal(walked.ok, true);
    if (!walked.ok) return;
    state = walked.next;

    const done = completeActiveDelivery(state, '4:00 PM', {
      cashCollectedConfirmed: state.activeDelivery?.payment === 'COD',
      proofPhotoVerified: true,
    });
    assert.equal(done.ok, true);
    if (!done.ok) return;
    state = done.next;
    assert.equal(hasActiveDelivery(state), false);
    assert.equal(state.available.some((o) => o.id === orderId), false);
    assert.ok(state.available.length >= 1);
  });

  it('preserves active delivery while finishing without check-in eligibility for new accepts', () => {
    let state = withSeedActiveEnRoute();
    const activeId = state.activeDelivery!.id;

    const blocked = acceptDemoOrder(state, DEMO_ORDER_REQUESTS[0]!.id, false);
    assert.equal(blocked.ok, false);
    assert.equal(blocked.next.activeDelivery?.id, activeId);

    const ready = advanceToCustomerHandoffReady(state, activeId);
    assert.equal(ready.ok, true);
    if (!ready.ok) return;
    const done = completeActiveDelivery(ready.next, '4:10 PM', {
      proofPhotoVerified: true,
    });
    assert.equal(done.ok, true);
    if (!done.ok) return;
    assert.equal(hasActiveDelivery(done.next), false);
    assert.ok(done.next.history.some((h) => h.id === activeId && h.source === 'session'));
  });

  it('exposes empty active-delivery state after completion', () => {
    let state = withSeedActiveEnRoute();
    const activeId = state.activeDelivery!.id;
    const ready = advanceToCustomerHandoffReady(state, activeId);
    assert.equal(ready.ok, true);
    if (!ready.ok) return;
    const done = completeActiveDelivery(ready.next, '5:00 PM', {
      proofPhotoVerified: true,
    });
    assert.equal(done.ok, true);
    if (!done.ok) return;
    assert.equal(hasActiveDelivery(done.next), false);
    assert.equal(done.next.activeDelivery, null);
  });

  it('keeps stage labels and progress coherent', () => {
    assert.equal(DELIVERY_STAGE_LABELS.en_route, 'En Route');
    assert.equal(DELIVERY_STAGE_LABELS.arrived_customer, 'Reached Customer');
    assert.ok(getDeliveryProgress('en_route') > 0);
    assert.ok(getDeliveryProgress('en_route') < 1);
    assert.equal(getDeliveryProgress('arrived_customer'), 1);
    assert.equal(getDeliveryProgress('delivered'), 1);
  });

  it('uses fixture phones only — never invents numbers in helpers', () => {
    assert.equal(isValidPhone(undefined), false);
    assert.equal(isValidPhone(''), false);
    assert.equal(isValidPhone('123'), false);
    assert.equal(isValidPhone('+91 98765 43210'), true);
    assert.ok(DEMO_ORDER_REQUESTS.every((o) => isValidPhone(o.customerPhone)));
    assert.ok(isValidPhone(DEMO_SEED_ACTIVE_DELIVERY.customerPhone));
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
    assert.ok(isValidPhone(active.customerPhone));
    const fromOrder = resolveCustomerDialTarget(active.customerPhone, '9111111111');
    assert.equal(fromOrder.ok, true);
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

  it('keeps undeclined store-assigned orders after checkout/check-in', () => {
    let state = withCheckedInFeed();
    const keepId = DEMO_ORDER_REQUESTS[0]!.id;
    const declineId = DEMO_ORDER_REQUESTS[1]!.id;
    const declined = declineDemoOrder(state, declineId);
    assert.equal(declined.ok, true);
    if (!declined.ok) return;
    state = declined.next;
    state = clearVisibleOffersOnCheckout(state);
    state = activateOrderFeedOnCheckIn(state);
    assert.equal(state.available.some((o) => o.id === keepId), true);
    assert.equal(state.available.some((o) => o.id === declineId), false);
  });
});

describe('Incoming offer expiry (F0 assignment model)', () => {
  it('does not expire store-assigned orders and still allows opening them', () => {
    let state = withCheckedInFeed();
    const target = DEMO_ORDER_REQUESTS[0]!.id;
    const expired = expireDemoOrder(state, target);
    assert.equal(expired.ok, false);
    state = expired.next;
    assert.equal(state.available.some((o) => o.id === target), true);
    assert.equal(state.expiredIds.includes(target), false);

    const accepted = acceptDemoOrder(state, target, true);
    assert.equal(accepted.ok, true);
  });

  it('keeps assigned orders across refresh and re-check-in', () => {
    let state = withCheckedInFeed();
    const target = DEMO_ORDER_REQUESTS[0]!.id;
    state = refreshDemoOrders(state, true);
    assert.equal(state.available.some((o) => o.id === target), true);
    state = clearVisibleOffersOnCheckout(state);
    state = activateOrderFeedOnCheckIn(state);
    assert.equal(state.available.some((o) => o.id === target), true);
  });

  it('does not stamp radar deadlines on store-assigned check-in feed', () => {
    const now = 1_700_000_000_000;
    const state = activateOrderFeedOnCheckIn(createInitialDemoOrders(), undefined, now);
    assert.ok(state.available.length >= 2);
    assert.ok(state.available.every((o) => o.storeAssigned && o.offerDeadlineAt == null));

    const afterSweep = sweepExpiredOffers(state, now + INCOMING_ORDER_ALERT_MS + 1);
    assert.equal(afterSweep.available.length, state.available.length);
    assert.equal(afterSweep.expiredIds.length, 0);
  });

  it('stampOfferDeadlines still works for legacy timed offers', () => {
    const now = 5_000;
    const stamped = stampOfferDeadlines(
      DEMO_ORDER_REQUESTS.slice(0, 3).map((o) => ({ ...o, storeAssigned: false })),
      now,
    );
    assert.equal(stamped.length, 3);
    assert.ok(stamped.every((order) => typeof order.offerDeadlineAt === 'number'));
  });
});

describe('Step 4 piece review', () => {
  function withArrivedCustomer() {
    let state = withCheckedInFeed();
    const target = DEMO_ORDER_REQUESTS[0]!.id;
    const accepted = acceptDemoOrder(state, target, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) throw new Error('accept failed');
    state = clearBusyOrder(accepted.next);
    const walked = advanceToEnRouteWithPickupGates(state);
    assert.equal(walked.ok, true);
    if (!walked.ok) throw new Error('pickup walk failed');
    state = walked.next;
    const reached = advanceDeliveryStage(state);
    assert.equal(reached.ok, true);
    if (!reached.ok) throw new Error('reach customer failed');
    return clearBusyOrder(reached.next);
  }

  it('protects piece-review route', () => {
    assert.equal(isProtectedDriverPath('/delivery/piece-review'), true);
    assert.equal(isProtectedDriverPath('/delivery/proof-of-delivery'), true);
  });

  it('seeds a draft from ordered qty and preserves edits across ensure', () => {
    let state = withArrivedCustomer();
    const orderId = state.activeDelivery!.id;
    assert.ok((state.activeDelivery!.items?.length ?? 0) > 0);
    assert.equal(getArrivedCustomerCtaLabel(state.activeDelivery!), 'Review items');

    const seeded = ensurePieceReviewDraft(state, orderId);
    assert.equal(seeded.ok, true);
    state = seeded.next;
    const item = state.activeDelivery!.items![0]!;
    assert.equal(state.activeDelivery!.pieceReviewDraft![item.id], item.qty);

    const again = ensurePieceReviewDraft(state, orderId);
    assert.equal(again.ok, true);
    assert.equal(again.next, state);

    const reduced = setPieceReviewItemQty(state, orderId, item.id, 0);
    assert.equal(reduced.ok, true);
    state = clearBusyOrder(reduced.next);
    assert.equal(state.activeDelivery!.pieceReviewDraft![item.id], 0);
    assert.equal(state.activeDelivery!.pieceReviewConfirmed, false);

    const preserved = ensurePieceReviewDraft(state, orderId);
    assert.equal(preserved.ok, true);
    assert.equal(preserved.next.activeDelivery!.pieceReviewDraft![item.id], 0);
  });

  it('rejects qty above ordered, wrong order, and wrong stage', () => {
    let state = withArrivedCustomer();
    const orderId = state.activeDelivery!.id;
    state = ensurePieceReviewDraft(state, orderId).next;
    const item = state.activeDelivery!.items![0]!;

    const over = setPieceReviewItemQty(state, orderId, item.id, item.qty + 1);
    assert.equal(over.ok, false);
    if (!over.ok) assert.equal(over.reason, 'invalid_qty');

    const wrong = setPieceReviewItemQty(state, 'OTHER', item.id, 0);
    assert.equal(wrong.ok, false);
    if (!wrong.ok) assert.equal(wrong.reason, 'wrong_order');

    const enRoute = withSeedActiveEnRoute();
    const early = ensurePieceReviewDraft(enRoute, enRoute.activeDelivery!.id);
    assert.equal(early.ok, false);
    if (!early.ok) assert.equal(early.reason, 'not_at_customer');
  });

  it('confirms review without completing delivery and flips CTA label', () => {
    let state = withArrivedCustomer();
    const orderId = state.activeDelivery!.id;
    const collectBefore = state.activeDelivery!.collectAmount;
    const paymentBefore = state.activeDelivery!.payment;
    state = ensurePieceReviewDraft(state, orderId).next;
    const item = state.activeDelivery!.items![0]!;
    const other = state.activeDelivery!.items![1];

    state = clearBusyOrder(setPieceReviewItemQty(state, orderId, item.id, 0).next);
    const missingReason = confirmPieceReview(state, orderId);
    assert.equal(missingReason.ok, false);
    if (!missingReason.ok) assert.equal(missingReason.reason, 'rejection_reason_required');

    state = clearBusyOrder(
      setPieceRejectionReason(state, orderId, item.id, {
        reason: 'customer_refused',
      }).next,
    );
    if (other) {
      state = clearBusyOrder(setPieceReviewItemQty(state, orderId, other.id, other.qty).next);
    }

    const confirmed = confirmPieceReview(state, orderId);
    assert.equal(confirmed.ok, true);
    state = confirmed.next;
    assert.equal(state.activeDelivery!.stage, 'arrived_customer');
    assert.equal(state.activeDelivery!.pieceReviewConfirmed, true);
    assert.equal(state.activeDelivery!.items!.find((row) => row.id === item.id)?.consentedQty, 0);
    assert.equal(state.activeDelivery!.collectAmount, collectBefore);
    assert.equal(state.activeDelivery!.payment, paymentBefore);
    assert.equal(getArrivedCustomerCtaLabel(state.activeDelivery!), 'Confirm Payment');
    const orderedSum = state.activeDelivery!.items!.reduce((sum, row) => sum + row.qty, 0);
    assert.equal(sumPieceReviewDelivered(state.activeDelivery!), orderedSum - item.qty);

    const cleared = clearActiveDelivery(state);
    assert.equal(cleared.activeDelivery, null);
    const nextAccept = acceptDemoOrder(
      activateOrderFeedOnCheckIn(cleared),
      DEMO_ORDER_REQUESTS.find((o) => o.id !== orderId)!.id,
      true,
    );
    assert.equal(nextAccept.ok, true);
    if (!nextAccept.ok) return;
    assert.equal(nextAccept.next.activeDelivery!.pieceReviewConfirmed, false);
    assert.equal(nextAccept.next.activeDelivery!.pieceReviewDraft, undefined);
  });
});

describe('Step 5 proof of delivery photos', () => {
  function withPieceReviewAndPaymentConfirmed() {
    let state = withCheckedInFeed();
    const target = DEMO_ORDER_REQUESTS[0]!.id;
    const accepted = acceptDemoOrder(state, target, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) throw new Error('accept failed');
    state = clearBusyOrder(accepted.next);
    const walked = advanceToEnRouteWithPickupGates(state);
    assert.equal(walked.ok, true);
    if (!walked.ok) throw new Error('pickup walk failed');
    state = walked.next;
    const reached = advanceDeliveryStage(state);
    assert.equal(reached.ok, true);
    if (!reached.ok) throw new Error('reach customer failed');
    state = clearBusyOrder(reached.next);
    state = ensurePieceReviewDraft(state, target).next;
    const confirmed = confirmPieceReview(state, target);
    assert.equal(confirmed.ok, true);
    state = confirmed.next;
    const delivery = state.activeDelivery!;
    const paid = confirmCustomerPayment(
      state,
      target,
      delivery.payment === 'Prepaid'
        ? { paymentMode: 'prepaid' }
        : { paymentMode: 'cash', cashCollectedConfirmed: true },
    );
    assert.equal(paid.ok, true);
    if (!paid.ok) throw new Error('payment confirm failed');
    return clearBusyOrder(paid.next);
  }

  it('blocks proof photos before piece review confirmation', () => {
    let state = withCheckedInFeed();
    const target = DEMO_ORDER_REQUESTS[0]!.id;
    const accepted = acceptDemoOrder(state, target, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    state = clearBusyOrder(accepted.next);
    const walked = advanceToEnRouteWithPickupGates(state);
    assert.equal(walked.ok, true);
    if (!walked.ok) return;
    state = walked.next;
    const reached = advanceDeliveryStage(state);
    assert.equal(reached.ok, true);
    if (!reached.ok) return;
    state = clearBusyOrder(reached.next);

    const blocked = addProofPhoto(state, target, 'file://local/proof-1.jpg');
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.reason, 'piece_review_required');
  });

  it('blocks proof photos until payment is confirmed', () => {
    let state = withCheckedInFeed();
    const target = DEMO_ORDER_REQUESTS[0]!.id;
    const accepted = acceptDemoOrder(state, target, true);
    assert.equal(accepted.ok, true);
    if (!accepted.ok) return;
    state = clearBusyOrder(accepted.next);
    const walked = advanceToEnRouteWithPickupGates(state);
    assert.equal(walked.ok, true);
    if (!walked.ok) return;
    state = walked.next;
    const reached = advanceDeliveryStage(state);
    assert.equal(reached.ok, true);
    if (!reached.ok) return;
    state = clearBusyOrder(reached.next);
    state = ensurePieceReviewDraft(state, target).next;
    state = confirmPieceReview(state, target).next;
    assert.equal(getArrivedCustomerCtaLabel(state.activeDelivery!), 'Confirm Payment');

    const blocked = addProofPhoto(state, target, 'file://local/proof-1.jpg');
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.reason, 'payment_required');
  });

  it('enforces min 1 and max 3 photos, retake, remove, and order binding', () => {
    let state = withPieceReviewAndPaymentConfirmed();
    const orderId = state.activeDelivery!.id;
    assert.equal(getArrivedCustomerCtaLabel(state.activeDelivery!), 'Take Product Photos');

    const emptyConfirm = confirmProofPhotos(state, orderId);
    assert.equal(emptyConfirm.ok, false);
    if (!emptyConfirm.ok) assert.equal(emptyConfirm.reason, 'min_photos');

    const wrong = addProofPhoto(state, 'OTHER', 'file://local/proof-x.jpg');
    assert.equal(wrong.ok, false);
    if (!wrong.ok) assert.equal(wrong.reason, 'wrong_order');

    state = addProofPhoto(state, orderId, 'file://local/proof-1.jpg', 1000).next;
    state = addProofPhoto(state, orderId, 'file://local/proof-2.jpg', 1001).next;
    state = addProofPhoto(state, orderId, 'file://local/proof-3.jpg', 1002).next;
    assert.equal(state.activeDelivery!.proofPhotoDraft?.length, MAX_PROOF_PHOTOS);

    const over = addProofPhoto(state, orderId, 'file://local/proof-4.jpg', 1003);
    assert.equal(over.ok, false);
    if (!over.ok) assert.equal(over.reason, 'max_photos');

    const firstId = state.activeDelivery!.proofPhotoDraft![0]!.id;
    const retaken = replaceProofPhoto(state, orderId, firstId, 'file://local/proof-1b.jpg', 1004);
    assert.equal(retaken.ok, true);
    state = retaken.next;
    assert.equal(state.activeDelivery!.proofPhotoDraft![0]!.uri, 'file://local/proof-1b.jpg');
    assert.equal(state.activeDelivery!.proofPhotoDraft!.length, 3);

    const removed = removeProofPhoto(state, orderId, firstId);
    assert.equal(removed.ok, true);
    state = removed.next;
    assert.equal(state.activeDelivery!.proofPhotoDraft!.length, 2);

    // Survive "navigation" by re-reading the same snapshot fields.
    assert.equal(state.activeDelivery!.proofPhotoDraft![0]!.uri.includes('proof'), true);
  });

  it('confirms photos without completing delivery and flips CTA to Final Delivery Review', () => {
    let state = withPieceReviewAndPaymentConfirmed();
    const orderId = state.activeDelivery!.id;
    const collectBefore = state.activeDelivery!.collectAmount;
    const paymentBefore = state.activeDelivery!.payment;

    state = addProofPhoto(state, orderId, 'file://local/proof-1.jpg', 2000).next;
    const confirmed = confirmProofPhotos(state, orderId);
    assert.equal(confirmed.ok, true);
    state = confirmed.next;

    assert.equal(state.activeDelivery!.stage, 'arrived_customer');
    assert.equal(state.activeDelivery!.proofPhotoConfirmed, true);
    assert.equal(state.activeDelivery!.previewProofUploaded, true);
    assert.equal(state.activeDelivery!.pieceReviewConfirmed, true);
    assert.equal(state.activeDelivery!.collectAmount, collectBefore);
    assert.equal(state.activeDelivery!.payment, paymentBefore);
    assert.equal(getArrivedCustomerCtaLabel(state.activeDelivery!), 'Final Delivery Review');

    // Confirming photos alone does not auto-complete — explicit complete is still required.
    assert.equal(hasActiveDelivery(state), true);

    const cleared = clearActiveDelivery(state);
    const nextAccept = acceptDemoOrder(
      activateOrderFeedOnCheckIn(cleared),
      DEMO_ORDER_REQUESTS.find((o) => o.id !== orderId)!.id,
      true,
    );
    assert.equal(nextAccept.ok, true);
    if (!nextAccept.ok) return;
    assert.equal(nextAccept.next.activeDelivery!.proofPhotoConfirmed, false);
    assert.equal(nextAccept.next.activeDelivery!.proofPhotoDraft, undefined);
  });
});
