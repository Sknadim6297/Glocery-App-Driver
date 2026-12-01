import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { buildDriverApiUrl, driverHttpRequest, setDriverHttpFetch } from '../httpClient';
import { resolveDriverEndpointPath } from '../endpoints';
import { normalizeHttpStatusError } from '../errors';

describe('http client hardening', () => {
  afterEach(() => {
    setDriverHttpFetch(null);
  });

  it('does not duplicate /api when joining base URL and path', () => {
    const url = buildDriverApiUrl('/api/driver/v1/me');
    assert.equal(url, 'https://api.supertrading.online/api/driver/v1/me');
  });

  it('URL-encodes path parameters', () => {
    const path = resolveDriverEndpointPath('orders.detail', { orderId: 'a/b c' });
    assert.equal(path, '/api/driver/v1/orders/a%2Fb%20c');
  });

  it('handles empty response bodies', async () => {
    // Use 200 + empty body (Help APIs typically return JSON; empty success must not throw).
    setDriverHttpFetch(async () => new Response('', { status: 200 }));
    const result = await driverHttpRequest({
      method: 'POST',
      path: '/api/driver/v1/auth/logout',
    });
    assert.equal(result.ok, true);
    assert.equal(result.status, 200);
    assert.equal(result.body, null);
  });

  it('handles malformed JSON and non-JSON error bodies safely', async () => {
    setDriverHttpFetch(async () =>
      new Response('{not-json', {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const malformed = await driverHttpRequest({
      method: 'GET',
      path: '/api/driver/v1/me',
    });
    assert.equal(malformed.ok, false);
    assert.equal(malformed.status, 500);
    assert.equal(typeof malformed.body, 'string');

    setDriverHttpFetch(async () =>
      new Response('<html>error</html>', {
        status: 502,
        headers: { 'Content-Type': 'text/html' },
      }),
    );
    const html = await driverHttpRequest({
      method: 'GET',
      path: '/api/driver/v1/me',
    });
    assert.equal(html.ok, false);
    assert.equal(html.body, '<html>error</html>');
  });

  it('normalizes 401/403/404/409/422/429/500 correctly', () => {
    assert.equal(normalizeHttpStatusError(401, null).retryable, false);
    assert.equal(normalizeHttpStatusError(403, null).retryable, false);
    assert.equal(normalizeHttpStatusError(404, null).retryable, false);
    assert.equal(normalizeHttpStatusError(409, null).retryable, false);
    assert.equal(normalizeHttpStatusError(422, null).retryable, false);
    assert.equal(normalizeHttpStatusError(429, null).retryable, true);
    assert.equal(normalizeHttpStatusError(500, null).retryable, true);
  });

  it('times out aborted in-flight requests as timeout when caller did not abort', async () => {
    setDriverHttpFetch(async (_url, init) => {
      await new Promise<void>((_, reject) => {
        const signal = init?.signal;
        if (!signal) {
          reject(new Error('missing signal'));
          return;
        }
        signal.addEventListener('abort', () => {
          const err = new Error('Aborted');
          err.name = 'AbortError';
          reject(err);
        });
      });
      return new Response('{}', { status: 200 });
    });

    const result = await driverHttpRequest({
      method: 'GET',
      path: '/api/driver/v1/me',
      timeoutMs: 20,
    });
    assert.equal(result.ok, false);
    assert.equal(result.error?.code, 'timeout');
    assert.equal(result.cancelled, false);
  });
});
