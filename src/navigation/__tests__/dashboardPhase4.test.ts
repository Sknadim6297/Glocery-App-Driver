import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  DEMO_ACTIVE_DELIVERY,
  DEMO_ORDER_REQUESTS,
  DEMO_TODAY_STATS,
} from '../../constants/dashboardDemo';
import { colors } from '../../constants/theme';
import { getActiveMenuItemId, isProtectedDriverPath } from '../driverMenu';

describe('Phase 4 dashboard demo data', () => {
  it('exposes labeled today stats without inventing live feeds', () => {
    assert.ok(DEMO_TODAY_STATS.deliveries);
    assert.ok(DEMO_TODAY_STATS.earnings.startsWith('₹'));
    assert.ok(DEMO_TODAY_STATS.pending);
  });

  it('provides demo order requests with pickup and drop-off', () => {
    assert.ok(DEMO_ORDER_REQUESTS.length >= 1);
    for (const order of DEMO_ORDER_REQUESTS) {
      assert.ok(order.pickup.length > 0);
      assert.ok(order.pickupAddress.length > 0);
      assert.ok(order.dropoff.length > 0);
      assert.ok(order.itemCount > 0);
      assert.ok(order.itemsSummary.length > 0);
      assert.ok(order.payment === 'COD' || order.payment === 'Prepaid');
      if (order.payout) assert.ok(order.payout.startsWith('₹'));
      if (order.payment === 'COD' && order.collectAmount) {
        assert.notEqual(order.collectAmount, order.payout);
      }
    }
  });

  it('keeps active delivery progress in 0–1 range', () => {
    assert.ok(DEMO_ACTIVE_DELIVERY.progress > 0);
    assert.ok(DEMO_ACTIVE_DELIVERY.progress <= 1);
  });
});

describe('Phase 4 dashboard navigation targets', () => {
  it('routes quick actions to protected destinations', () => {
    const targets = ['/orders/new', '/earnings', '/orders/history', '/support', '/delivery/active'];
    for (const path of targets) {
      assert.equal(isProtectedDriverPath(path), true);
    }
    assert.equal(getActiveMenuItemId('/dashboard'), 'home');
  });
});

describe('Phase 4 brand tokens', () => {
  it('uses brand yellow and warm neutral canvas', () => {
    assert.equal(colors.primary, '#FFD633');
    assert.equal(colors.cream, '#F8F9F6');
    assert.equal(colors.canvas, '#F8F9F6');
    assert.equal(colors.text, '#171A20');
    assert.equal(colors.border, '#E5E7EB');
  });
});
