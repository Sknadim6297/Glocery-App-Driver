import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  DRIVER_MENU_COUNT,
  DRIVER_MENU_ITEMS,
  DRIVER_MENU_SECTIONS,
  getActiveMenuItemId,
  getDrawerWidth,
  getNavigableMenuItems,
  isProtectedDriverPath,
  normalizePathname,
  PROTECTED_DRIVER_PATHS,
} from '../driverMenu';

describe('driverMenu config', () => {
  it('exposes Flipkart-style menu entries including duty action and essentials', () => {
    assert.equal(DRIVER_MENU_ITEMS.length, DRIVER_MENU_COUNT);
    assert.equal(DRIVER_MENU_COUNT, 20);
    assert.ok(DRIVER_MENU_ITEMS.some((item) => item.isDutyAction));
    assert.ok(DRIVER_MENU_ITEMS.some((item) => item.id === 'home'));
    assert.ok(DRIVER_MENU_ITEMS.some((item) => item.id === 'new-orders'));
    assert.ok(DRIVER_MENU_ITEMS.some((item) => item.id === 'running-orders'));
    assert.ok(DRIVER_MENU_ITEMS.some((item) => item.id === 'active-delivery'));
    assert.ok(DRIVER_MENU_ITEMS.some((item) => item.id === 'support'));
    assert.ok(DRIVER_MENU_ITEMS.some((item) => item.id === 'settings'));
  });

  it('keeps unique ids and labels', () => {
    const ids = DRIVER_MENU_ITEMS.map((item) => item.id);
    const labels = DRIVER_MENU_ITEMS.map((item) => item.label);
    assert.equal(new Set(ids).size, ids.length);
    assert.equal(new Set(labels).size, labels.length);
  });

  it('maps all navigable items to valid protected routes without duplicates', () => {
    const navigable = getNavigableMenuItems();
    assert.equal(navigable.length, DRIVER_MENU_COUNT - 1);
    const hrefs = navigable.map((item) => String(item.href));
    assert.equal(new Set(hrefs).size, hrefs.length);
    for (const item of navigable) {
      assert.ok(item.href, `${item.id} missing href`);
      const path = String(item.href);
      assert.ok(
        (PROTECTED_DRIVER_PATHS as readonly string[]).includes(path),
        `${path} is not in PROTECTED_DRIVER_PATHS`,
      );
    }
  });

  it('includes a single logout action without href', () => {
    const logoutItems = DRIVER_MENU_ITEMS.filter((item) => item.isLogout);
    assert.equal(logoutItems.length, 1);
    assert.equal(logoutItems[0]?.href, null);
    assert.equal(logoutItems[0]?.id, 'logout');
  });

  it('groups sections without dropping items', () => {
    const grouped = DRIVER_MENU_SECTIONS.flatMap((section) => section.items);
    assert.equal(grouped.length, DRIVER_MENU_ITEMS.length);
  });
});

describe('active menu highlighting', () => {
  it('highlights the matching route', () => {
    assert.equal(getActiveMenuItemId('/dashboard'), 'home');
    assert.equal(getActiveMenuItemId('/orders/new'), 'new-orders');
    assert.equal(getActiveMenuItemId('/orders/running'), 'running-orders');
    assert.equal(getActiveMenuItemId('/delivery/active'), 'active-delivery');
    assert.equal(getActiveMenuItemId('/orders/history'), 'order-history');
    assert.equal(getActiveMenuItemId('/earnings'), 'finance');
    assert.equal(getActiveMenuItemId('/profile'), 'profile');
    assert.equal(getActiveMenuItemId('/attendance'), 'shifts');
    assert.equal(getActiveMenuItemId('/partner/referral'), 'referral');
  });

  it('returns null for public auth routes', () => {
    assert.equal(getActiveMenuItemId('/welcome'), null);
    assert.equal(getActiveMenuItemId('/login'), null);
    assert.equal(getActiveMenuItemId('/otp'), null);
  });
});

describe('drawer helpers', () => {
  it('caps drawer width at 320 and uses ~78% of screen', () => {
    assert.equal(getDrawerWidth(300), Math.min(320, Math.round(300 * 0.78)));
    assert.equal(getDrawerWidth(360), Math.round(360 * 0.78));
    assert.equal(getDrawerWidth(400), Math.round(400 * 0.78));
    assert.equal(getDrawerWidth(420), 320);
  });

  it('normalizes pathnames', () => {
    assert.equal(normalizePathname('/dashboard/'), '/dashboard');
    assert.equal(normalizePathname('earnings'), '/earnings');
    assert.equal(normalizePathname('/profile?x=1'), '/profile');
  });

  it('detects protected driver paths', () => {
    assert.equal(isProtectedDriverPath('/dashboard'), true);
    assert.equal(isProtectedDriverPath('/partner/invoice'), true);
    assert.equal(isProtectedDriverPath('/settings'), true);
    assert.equal(isProtectedDriverPath('/settings/'), true);
    assert.equal(isProtectedDriverPath('/settings/notifications'), true);
    assert.equal(isProtectedDriverPath('/welcome'), false);
    assert.equal(isProtectedDriverPath('/onboarding/documents'), false);
  });
});

describe('session protection expectations', () => {
  it('keeps onboarding documents off the protected list', () => {
    assert.equal(isProtectedDriverPath('/onboarding/documents'), false);
    assert.equal(isProtectedDriverPath('/documents'), true);
  });

  it('requires logout confirmation behavior via dedicated action item', () => {
    const logout = DRIVER_MENU_ITEMS.find((item) => item.id === 'logout');
    assert.ok(logout?.isLogout);
    assert.equal(logout?.section, 'action');
  });
});
