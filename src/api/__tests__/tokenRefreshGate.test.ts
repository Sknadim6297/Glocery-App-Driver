import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { TokenRefreshGate } from '../session/tokenRefreshGate';

describe('TokenRefreshGate', () => {
  it('does not run refresh while disabled', async () => {
    let calls = 0;
    const gate = new TokenRefreshGate({
      enabled: false,
      refresh: async () => {
        calls += 1;
        return true;
      },
    });
    assert.equal(await gate.runExclusive(), false);
    assert.equal(calls, 0);
  });

  it('coalesces concurrent refresh calls when enabled', async () => {
    let calls = 0;
    let release!: (value: boolean) => void;
    const gate = new TokenRefreshGate({
      enabled: true,
      refresh: () =>
        new Promise<boolean>((resolve) => {
          calls += 1;
          release = resolve;
        }),
    });

    const first = gate.runExclusive();
    const second = gate.runExclusive();
    assert.equal(gate.hasInFlight(), true);
    release(true);
    const [a, b] = await Promise.all([first, second]);
    assert.equal(a, true);
    assert.equal(b, true);
    assert.equal(calls, 1);
  });
});
