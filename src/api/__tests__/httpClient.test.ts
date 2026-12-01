import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { buildDriverApiUrl, driverHttpRequest, setDriverHttpFetch } from '../httpClient';
import {
  clearAuthHeaderProvider,
  setAuthHeaderProvider,
} from '../session/authHeaderProvider';

describe('driverHttpRequest', () => {
  afterEach(() => {
    setDriverHttpFetch(null);
    clearAuthHeaderProvider();
  });

  it('builds HTTPS URLs with query params', () => {
    const url = buildDriverApiUrl('/api/driver/v1/orders/assignments', {
      status: 'all',
      empty: '',
      skip: undefined,
    });
    assert.match(url, /^https:\/\/api\.supertrading\.online\/api\/driver\/v1\/orders\/assignments\?/);
    assert.match(url, /status=all/);
    assert.equal(url.includes('empty='), false);
  });

  it('returns auth_not_configured when authenticated without provider', async () => {
    const result = await driverHttpRequest({
      method: 'GET',
      path: '/api/driver/v1/me',
      authenticated: true,
    });
    assert.equal(result.ok, false);
    assert.equal(result.error?.code, 'auth_not_configured');
  });

  it('parses JSON success without inventing fields', async () => {
    setDriverHttpFetch(async () =>
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const result = await driverHttpRequest({
      method: 'GET',
      path: '/api/driver/v1/me',
      authenticated: false,
    });
    assert.equal(result.ok, true);
    assert.equal(result.status, 200);
    assert.deepEqual(result.body, { ok: true });
  });

  it('normalizes HTTP 401 failures', async () => {
    setDriverHttpFetch(async () => new Response('', { status: 401 }));
    const result = await driverHttpRequest({
      method: 'GET',
      path: '/api/driver/v1/me',
      authenticated: false,
    });
    assert.equal(result.ok, false);
    assert.equal(result.status, 401);
    assert.equal(result.error?.code, 'http');
    assert.equal(result.error?.retryable, false);
  });

  it('merges provider Authorization header when configured', async () => {
    const seen: string[] = [];
    setAuthHeaderProvider(() => ({ Authorization: 'Bearer opaque-value' }));
    setDriverHttpFetch(async (_url, init) => {
      const headers = new Headers(init?.headers);
      seen.push(headers.get('Authorization') ?? '');
      return new Response('{}', {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    const result = await driverHttpRequest({
      method: 'GET',
      path: '/api/driver/v1/me',
      authenticated: true,
    });
    assert.equal(result.ok, true);
    assert.deepEqual(seen, ['Bearer opaque-value']);
  });

  it('surfaces cancellation from AbortSignal', async () => {
    const controller = new AbortController();
    controller.abort();
    const result = await driverHttpRequest({
      method: 'GET',
      path: '/api/driver/v1/me',
      signal: controller.signal,
    });
    assert.equal(result.cancelled, true);
    assert.equal(result.error?.code, 'cancelled');
  });
});
