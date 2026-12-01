import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { gpsFailureMessage, isValidGpsFix } from '../locationHeartbeatLogic';

describe('GPS read safety helpers', () => {
  it('rejects fabricated zero and invalid fixes', () => {
    assert.equal(isValidGpsFix({ lat: 0, lng: 0, recordedAtMs: 1 }), false);
    assert.equal(isValidGpsFix({ lat: 91, lng: 0, recordedAtMs: 1 }), false);
    assert.equal(isValidGpsFix({ lat: 23.42, lng: 88.39, recordedAtMs: 1 }), true);
  });

  it('exposes clear permission/unavailable messages', () => {
    assert.match(gpsFailureMessage('permission_denied'), /permission/i);
    assert.match(gpsFailureMessage('unavailable'), /GPS/i);
  });
});
