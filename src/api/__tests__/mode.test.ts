import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  DRIVER_AUTH_TEST_ENABLED,
  LIVE_DRIVER_API_ENABLED,
  assertAuthModeConfiguration,
  assertLiveDriverApiEnabled,
  assertNoDemoFallbackInLiveMode,
  getDriverDataMode,
  isDemoAuthAllowed,
  isDemoDataMode,
  isLiveDriverAuthEnabled,
} from '../mode';

describe('driver data mode', () => {
  it('defaults to demo with live API disabled', () => {
    assert.equal(LIVE_DRIVER_API_ENABLED, false);
    assert.equal(DRIVER_AUTH_TEST_ENABLED, false);
    assert.equal(getDriverDataMode(), 'demo');
    assert.equal(isDemoDataMode(), true);
    assert.equal(isLiveDriverAuthEnabled(), false);
  });

  it('blocks live business requests while disabled', () => {
    assert.throws(() => assertLiveDriverApiEnabled('test'), /Live Driver API is disabled/);
  });

  it('allows demo fallback paths while in demo mode', () => {
    assert.doesNotThrow(() => assertNoDemoFallbackInLiveMode('demo-path'));
  });

  it('allows demo auth only while live auth is disabled', () => {
    assert.equal(isDemoAuthAllowed(), true);
    assert.doesNotThrow(() => assertAuthModeConfiguration());
  });
});
