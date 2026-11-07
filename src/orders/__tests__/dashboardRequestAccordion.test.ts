import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { DEMO_ORDER_REQUESTS } from '../../constants/dashboardDemo';
import {
  isSlideConfirmComplete,
  SLIDE_CONFIRM_THRESHOLD,
} from '../../constants/slideConfirm';
import {
  acceptDemoOrder,
  activateOrderFeedOnCheckIn,
  advanceToCustomerHandoffReady,
  clearBusyOrder,
  completeActiveDelivery,
  createInitialDemoOrders,
  selectRunningOrder,
} from '../demoOrderState';
import { canRevealCustomerDeliveryDetails } from '../mockDeliveryServices';
import { buildNewOrderRequestPresentation } from '../newOrderRequest';

describe('Dashboard + New Order Request exclusivity', () => {
  it('1–4. Dashboard / Waiting screens never render pending offer cards', () => {
    const dashboard = readFileSync(join(__dirname, '../../app/dashboard.tsx'), 'utf8');
    assert.equal(dashboard.includes('OrderOfferCard'), false);
    assert.match(dashboard, /WaitingForOrdersCard/);
    assert.match(dashboard, /DashboardRunningOrdersAccordion/);
    assert.match(dashboard, /openNextPendingRequest/);

    const waiting = readFileSync(join(__dirname, '../../app/orders/new.tsx'), 'utf8');
    assert.equal(waiting.includes('OrderOfferCard'), false);
    assert.equal(waiting.includes('DeclineConfirmation'), false);
    assert.match(waiting, /Open New Order Request/);
    assert.match(waiting, /privacy-note|privacyNote/);
  });

  it('3. no private order details before Accept on request presentation', () => {
    const copy = buildNewOrderRequestPresentation();
    assert.equal(copy.title, 'New Order Request');
    assert.equal('customerName' in copy, false);
    assert.equal('dropoff' in copy, false);
    assert.equal('collectAmount' in copy, false);
  });

  it('12. new assignment feed can coexist with running orders (state isolation)', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const a = DEMO_ORDER_REQUESTS[0]!.id;
    const b = DEMO_ORDER_REQUESTS[1]!.id;
    state = clearBusyOrder(acceptDemoOrder(state, a, true).next);
    assert.ok(state.runningById[a]);
    assert.ok(state.available.some((o) => o.id === b));
    assert.equal(state.runningById[b], undefined);
  });
});

describe('Dashboard running accordion data rules', () => {
  it('5–6. lists all running orders with Order N labels from position', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const a = DEMO_ORDER_REQUESTS[0]!.id;
    const b = DEMO_ORDER_REQUESTS[1]!.id;
    state = clearBusyOrder(acceptDemoOrder(state, a, true).next);
    state = clearBusyOrder(acceptDemoOrder(state, b, true).next);

    const ids = state.runningOrderIds;
    assert.equal(ids.length, 2);
    const labels = ids.map((id, index) => {
      const display = String(index + 1).padStart(2, '0');
      return `${display} Order #${id}`;
    });
    assert.equal(labels[0], `01 Order #${a}`);
    assert.equal(labels[1], `02 Order #${b}`);

    const source = readFileSync(
      join(__dirname, '../../components/orders/DashboardRunningOrdersAccordion.tsx'),
      'utf8',
    );
    assert.match(source, /Order #\{delivery\.id\}/);
    assert.match(source, /formatDisplayIndex/);
    assert.match(source, /key=\{delivery\.id\}/);
    assert.equal(source.includes('key={index}'), false);
    // Light theme — no dark navy Running Orders shell.
    assert.equal(source.includes('backgroundColor: colors.ink'), false);
    assert.match(source, /backgroundColor: colors\.white/);
    assert.match(source, /colors\.primary/);
  });

  it('7–8. expansion is local — selectRunningOrder is not required to expand', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const a = DEMO_ORDER_REQUESTS[0]!.id;
    const b = DEMO_ORDER_REQUESTS[1]!.id;
    state = clearBusyOrder(acceptDemoOrder(state, a, true).next);
    state = clearBusyOrder(acceptDemoOrder(state, b, true).next);
    assert.equal(state.selectedOrderId, b);

    // Expanding A in UI must not be modeled as select — selected stays B until explicit select.
    const before = state.selectedOrderId;
    assert.equal(before, b);
    // Explicit select is a separate action:
    state = selectRunningOrder(state, a).next;
    assert.equal(state.selectedOrderId, a);

    const source = readFileSync(
      join(__dirname, '../../components/orders/DashboardRunningOrdersAccordion.tsx'),
      'utf8',
    );
    assert.equal(source.includes('selectOrder'), false);
    assert.equal(source.includes('selectRunningOrder'), false);
    assert.match(source, /setExpandedId/);
  });

  it('9–10. resume/details use orderId hrefs; privacy before accept only', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const a = DEMO_ORDER_REQUESTS[0]!.id;
    state = clearBusyOrder(acceptDemoOrder(state, a, true).next);
    // Accepted running orders reveal customer delivery details.
    assert.equal(canRevealCustomerDeliveryDetails(state.runningById[a]!), true);

    const source = readFileSync(
      join(__dirname, '../../components/orders/DashboardRunningOrdersAccordion.tsx'),
      'utf8',
    );
    assert.match(source, /deliveryActiveHref\(delivery\.id\)/);
    assert.match(source, /canRevealCustomerDeliveryDetails/);
    assert.match(source, /Customer location unlocks after you accept/);
    assert.equal(source.includes('customerPhone'), false);
    // No invented elapsed-time without reliable timestamps.
    assert.equal(/Since:/.test(source), false);
  });

  it('light accordion owns single Open count badge (no nested duplicate)', () => {
    const accordion = readFileSync(
      join(__dirname, '../../components/orders/DashboardRunningOrdersAccordion.tsx'),
      'utf8',
    );
    const dashboard = readFileSync(join(__dirname, '../../app/dashboard.tsx'), 'utf8');
    assert.match(accordion, /\{orders\.length\} Open/);
    assert.match(accordion, /dashboard-running-orders-link/);
    // When orders exist, dashboard does not render a second Running Orders count row.
    assert.match(
      dashboard,
      /runningOrders\.length > 0 \? \(\s*<DashboardRunningOrdersAccordion/,
    );
  });

  it('11. completing A keeps B in running list', () => {
    let state = activateOrderFeedOnCheckIn(createInitialDemoOrders());
    const a = DEMO_ORDER_REQUESTS[0]!.id;
    const b = DEMO_ORDER_REQUESTS[1]!.id;
    state = clearBusyOrder(acceptDemoOrder(state, a, true).next);
    state = clearBusyOrder(acceptDemoOrder(state, b, true).next);
    state = advanceToCustomerHandoffReady(state, a).next;
    const payment =
      state.runningById[a]!.payment === 'COD'
        ? ({ paymentMode: 'cash' as const, cashCollectedConfirmed: true } as const)
        : ({ paymentMode: 'prepaid' as const } as const);
    const done = completeActiveDelivery(state, '11:00 AM', {
      orderId: a,
      ...payment,
      proofPhotoVerified: true,
    });
    assert.equal(done.ok, true);
    if (!done.ok) return;
    assert.equal(done.next.runningById[a], undefined);
    assert.ok(done.next.runningById[b]);
    assert.equal(done.next.runningOrderIds.includes(b), true);
  });
});

describe('Update-loop + gesture safeguards', () => {
  it('13. request screen avoids sessionGone Redirect race', () => {
    const source = readFileSync(join(__dirname, '../../app/orders/request.tsx'), 'utf8');
    assert.match(source, /awaitingSession/);
    assert.match(source, /deepLinkDead/);
    assert.equal(source.includes('sessionGone'), false);
    assert.match(source, /do NOT Redirect while context is still attaching/i);

    const alert = readFileSync(
      join(__dirname, '../../context/IncomingOrderAlertContext.tsx'),
      'utf8',
    );
    assert.match(alert, /Navigate only after current \+ sheetVisible have committed/);
    assert.match(alert, /lastRoutedIdRef/);
    assert.match(alert, /sameIdList/);
  });

  it('13b. scoped delivery selects only while focused (no stacked select loop)', () => {
    const scoped = readFileSync(
      join(__dirname, '../useScopedRunningDelivery.ts'),
      'utf8',
    );
    assert.match(scoped, /useFocusEffect/);
    assert.equal(scoped.includes('}, [explicitOrderId, runningById, selectedOrderId, selectOrder]);'), false);

    const alert = readFileSync(
      join(__dirname, '../../context/IncomingOrderAlertContext.tsx'),
      'utf8',
    );
    assert.match(alert, /dismissTo\(deliveryActiveHref/);
    assert.match(alert, /Never auto-reject store-assigned/);
  });

  it('14–15. SlideToConfirm remains crash-safe; no delivery OTP', () => {
    assert.equal(isSlideConfirmComplete(0), false);
    assert.equal(isSlideConfirmComplete(SLIDE_CONFIRM_THRESHOLD), true);
    const slider = readFileSync(
      join(__dirname, '../../components/ui/SlideToConfirm.tsx'),
      'utf8',
    );
    const onEnd = slider.slice(slider.indexOf('.onEnd(() => {'), slider.indexOf('const thumbStyle'));
    assert.equal(onEnd.includes('isSlideConfirmComplete'), false);
    assert.match(onEnd, /progress >= SLIDE_THRESHOLD/);
    assert.equal(/\bdeliveryOtp\b/i.test(slider), false);
  });
});
