import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  resolveCheckedInHomePath,
  resolveDutyStatusAfterSuccessfulCheckIn,
  WAITING_FOR_ORDERS_HREF,
} from '../postCheckInNavigation';

describe('post-check-in navigation', () => {
  it('keeps checked_in even when GET /me still reports checked_out', () => {
    assert.equal(resolveDutyStatusAfterSuccessfulCheckIn('checked_out'), 'checked_in');
    assert.equal(resolveDutyStatusAfterSuccessfulCheckIn(null), 'checked_in');
    assert.equal(resolveDutyStatusAfterSuccessfulCheckIn('checked_in'), 'checked_in');
  });

  it('lands on Waiting for Orders', () => {
    assert.equal(resolveCheckedInHomePath(), WAITING_FOR_ORDERS_HREF);
    assert.equal(WAITING_FOR_ORDERS_HREF, '/orders/new');
  });
});
