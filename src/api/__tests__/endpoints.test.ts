import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  DRIVER_ENDPOINT_IDS,
  DRIVER_ENDPOINTS,
  countDriverEndpoints,
  resolveDriverEndpointPath,
} from '../endpoints';

describe('driver endpoint registry', () => {
  it('contains exactly 32 registered Help routes', () => {
    assert.equal(countDriverEndpoints(), 32);
    assert.equal(DRIVER_ENDPOINT_IDS.length, 32);
  });

  it('marks every endpoint as CONTRACT_MISSING until verified', () => {
    for (const id of DRIVER_ENDPOINT_IDS) {
      assert.equal(DRIVER_ENDPOINTS[id].integrationStatus, 'CONTRACT_MISSING');
      assert.match(DRIVER_ENDPOINTS[id].pathTemplate, /^\/api\/driver\/v1\//);
    }
  });

  it('resolves order path params', () => {
    assert.equal(
      resolveDriverEndpointPath('orders.accept', { orderId: 'ord-1' }),
      '/api/driver/v1/orders/ord-1/accept',
    );
  });

  it('rejects missing path params', () => {
    assert.throws(() => resolveDriverEndpointPath('orders.detail'), /Missing path parameter/);
  });

  it('includes auth.refresh and delivery verify-otp from Help inventory', () => {
    assert.equal(DRIVER_ENDPOINTS['auth.refresh'].method, 'POST');
    assert.equal(
      DRIVER_ENDPOINTS['orders.deliveryVerifyOtp'].pathTemplate,
      '/api/driver/v1/orders/{orderId}/delivery/verify-otp',
    );
    assert.equal(
      DRIVER_ENDPOINTS['registration.profilePicture'].pathTemplate,
      '/api/driver/v1/registration/profile-picture',
    );
  });
});
