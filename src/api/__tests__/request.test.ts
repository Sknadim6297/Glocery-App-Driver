import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { setDriverHttpFetch } from '../httpClient';
import { requestDriverEndpoint } from '../request';
import { clearAuthHeaderProvider } from '../session/authHeaderProvider';

describe('requestDriverEndpoint', () => {
  afterEach(() => {
    setDriverHttpFetch(null);
    clearAuthHeaderProvider();
  });

  it('fails closed while LIVE_DRIVER_API_ENABLED is false', async () => {
    const result = await requestDriverEndpoint('me');
    assert.equal(result.ok, false);
    assert.equal(result.error?.code, 'live_api_disabled');
  });

  it('does not invent success when bypassing the gate without auth provider', async () => {
    const result = await requestDriverEndpoint('me', { bypassLiveApiGate: true });
    assert.equal(result.ok, false);
    assert.equal(result.error?.code, 'auth_not_configured');
  });

  it('does not auto-retry mutations on failure', async () => {
    let calls = 0;
    setDriverHttpFetch(async () => {
      calls += 1;
      return new Response('', { status: 500 });
    });
    const result = await requestDriverEndpoint('orders.accept', {
      bypassLiveApiGate: true,
      authenticated: false,
      pathParams: { orderId: 'o1' },
    });
    assert.equal(result.ok, false);
    assert.equal(result.status, 500);
    assert.equal(calls, 1);
  });
});
