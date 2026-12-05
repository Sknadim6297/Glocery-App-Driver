import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { isExpoGoRemotePushUnavailable } from '../pushNotificationLogic';

describe('isExpoGoRemotePushUnavailable', () => {
  it('blocks Expo Go / storeClient runtimes', () => {
    assert.equal(isExpoGoRemotePushUnavailable({ appOwnership: 'expo' }), true);
    assert.equal(
      isExpoGoRemotePushUnavailable({ executionEnvironment: 'storeClient' }),
      true,
    );
  });

  it('allows standalone / development builds', () => {
    assert.equal(isExpoGoRemotePushUnavailable({ appOwnership: 'standalone' }), false);
    assert.equal(
      isExpoGoRemotePushUnavailable({ executionEnvironment: 'standalone' }),
      false,
    );
    assert.equal(
      isExpoGoRemotePushUnavailable({ executionEnvironment: 'bare' }),
      false,
    );
  });
});
