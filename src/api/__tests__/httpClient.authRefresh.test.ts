import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import { driverHttpRequest, setDriverHttpFetch } from '../httpClient';
import {
  armDriverTokenRefreshGate,
  clearDriverAuthSession,
  configureDriverAuthHeaderProvider,
} from '../auth/sessionBootstrap';
import {
  createMemorySecureKvAdapter,
  readSecureSessionTokens,
  setSecureSessionStoreAdapter,
  writeSecureSessionTokens,
} from '../session/secureSessionStore';
import { clearAuthHeaderProvider } from '../session/authHeaderProvider';
import { setSessionInvalidHandler } from '../session/sessionInvalidation';

describe('driverHttpRequest auth refresh', () => {
  afterEach(async () => {
    setDriverHttpFetch(null);
    clearAuthHeaderProvider();
    setSessionInvalidHandler(null);
    await clearDriverAuthSession();
    setSecureSessionStoreAdapter(null);
  });

  it('refreshes once and retries GET after 401 TOKEN_INVALID', async () => {
    setSecureSessionStoreAdapter(createMemorySecureKvAdapter());
    await writeSecureSessionTokens({
      accessToken: 'old-access-token-value',
      refreshToken: 'refresh-token-value',
      accessExpiresAtMs: Date.now() - 1000,
    });
    await configureDriverAuthHeaderProvider();
    await armDriverTokenRefreshGate(true);

    const calls: { path: string; auth: string | null }[] = [];
    setDriverHttpFetch(async (url, init) => {
      const path = String(url);
      const headers = new Headers(init?.headers);
      calls.push({ path, auth: headers.get('Authorization') });
      if (path.includes('/auth/refresh')) {
        return new Response(
          JSON.stringify({
            accessToken: 'new-access-token-value',
            refreshToken: 'refresh-token-value',
            expiresInSeconds: 3600,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (headers.get('Authorization') === 'Bearer old-access-token-value') {
        return new Response(
          JSON.stringify({
            Status: 'Failed',
            Message: 'Access token invalid or expired.',
            ErrorCode: 'TOKEN_INVALID',
          }),
          { status: 401, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(JSON.stringify({ Status: 'Success', Message: 'OK' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const result = await driverHttpRequest({
      method: 'GET',
      path: '/api/driver/v1/me',
      authenticated: true,
      endpointId: 'me',
    });

    assert.equal(result.ok, true);
    assert.equal(result.status, 200);
    assert.ok(calls.some((c) => c.path.includes('/auth/refresh')));
    assert.ok(calls.some((c) => c.auth === 'Bearer new-access-token-value'));
  });

  it('refreshes an expired access token before sending the authenticated request', async () => {
    setSecureSessionStoreAdapter(createMemorySecureKvAdapter());
    await writeSecureSessionTokens({
      accessToken: 'expired-access-token-value',
      refreshToken: 'refresh-token-value',
      accessExpiresAtMs: Date.now() - 1000,
    });
    await configureDriverAuthHeaderProvider();
    await armDriverTokenRefreshGate(true);

    let refreshCalls = 0;
    let businessAuthorization: string | null = null;
    setDriverHttpFetch(async (url, init) => {
      if (String(url).includes('/auth/refresh')) {
        refreshCalls += 1;
        return new Response(
          JSON.stringify({
            accessToken: 'fresh-access-token-value',
            refreshToken: 'refresh-token-value',
            expiresInSeconds: 3600,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      businessAuthorization = new Headers(init?.headers).get('Authorization');
      return new Response(JSON.stringify({ Status: 'Success' }), { status: 200 });
    });

    const result = await driverHttpRequest({
      method: 'GET',
      path: '/api/driver/v1/me',
      authenticated: true,
      endpointId: 'me',
    });
    assert.equal(result.ok, true);
    assert.equal(refreshCalls, 1);
    assert.equal(businessAuthorization, 'Bearer fresh-access-token-value');
  });

  it('clears the session after one failed proactive refresh attempt', async () => {
    setSecureSessionStoreAdapter(createMemorySecureKvAdapter());
    await writeSecureSessionTokens({
      accessToken: 'expired-access-token-value',
      refreshToken: 'refresh-token-value',
      accessExpiresAtMs: Date.now() - 1000,
    });
    await configureDriverAuthHeaderProvider();
    await armDriverTokenRefreshGate(true);

    let refreshCalls = 0;
    let invalidations = 0;
    setSessionInvalidHandler(() => { invalidations += 1; });
    setDriverHttpFetch(async (url) => {
      if (String(url).includes('/auth/refresh')) {
        refreshCalls += 1;
        return new Response(JSON.stringify({ Status: 'Failed' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error('Business request must not run with an expired token.');
    });

    const result = await driverHttpRequest({
      method: 'GET',
      path: '/api/driver/v1/me',
      authenticated: true,
      endpointId: 'me',
    });
    assert.equal(result.ok, false);
    assert.equal(result.status, 401);
    assert.equal(refreshCalls, 1);
    assert.equal(invalidations, 1);
    assert.equal((await readSecureSessionTokens()).accessToken, null);
  });

  it('coalesces concurrent unauthorized requests into one refresh', async () => {
    setSecureSessionStoreAdapter(createMemorySecureKvAdapter());
    await writeSecureSessionTokens({
      accessToken: 'old-access-token-value',
      refreshToken: 'refresh-token-value',
      accessExpiresAtMs: Date.now() + 3_600_000,
    });
    await configureDriverAuthHeaderProvider();
    await armDriverTokenRefreshGate(true);

    let refreshCalls = 0;
    let businessCalls = 0;
    setDriverHttpFetch(async (url, init) => {
      if (String(url).includes('/auth/refresh')) {
        refreshCalls += 1;
        await new Promise((resolve) => setTimeout(resolve, 10));
        return new Response(JSON.stringify({
          accessToken: 'new-access-token-value',
          refreshToken: 'refresh-token-value',
          expiresInSeconds: 3600,
        }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      businessCalls += 1;
      const authorization = new Headers(init?.headers).get('Authorization');
      if (authorization === 'Bearer old-access-token-value') {
        return new Response(JSON.stringify({ Status: 'Failed', ErrorCode: 'TOKEN_INVALID' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ Status: 'Success' }), { status: 200 });
    });

    const results = await Promise.all([
      driverHttpRequest({ method: 'GET', path: '/api/driver/v1/me', authenticated: true }),
      driverHttpRequest({ method: 'GET', path: '/api/driver/v1/me', authenticated: true }),
    ]);
    assert.equal(results.every((result) => result.ok), true);
    assert.equal(refreshCalls, 1);
    assert.equal(businessCalls, 4);
  });

  it('does not auto-retry registration POST after refresh', async () => {
    setSecureSessionStoreAdapter(createMemorySecureKvAdapter());
    await writeSecureSessionTokens({
      accessToken: 'old-access-token-value',
      refreshToken: 'refresh-token-value',
      accessExpiresAtMs: Date.now() + 3_600_000,
    });
    await configureDriverAuthHeaderProvider();
    await armDriverTokenRefreshGate(true);

    let registrationPosts = 0;
    setDriverHttpFetch(async (url, init) => {
      const path = String(url);
      if (path.includes('/auth/refresh')) {
        return new Response(
          JSON.stringify({
            accessToken: 'new-access-token-value',
            refreshToken: 'refresh-token-value',
            expiresInSeconds: 3600,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (path.includes('/registration') && init?.method === 'POST') {
        registrationPosts += 1;
        return new Response(
          JSON.stringify({
            Status: 'Failed',
            Message: 'Access token invalid or expired.',
            ErrorCode: 'TOKEN_INVALID',
          }),
          { status: 401, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    });

    const result = await driverHttpRequest({
      method: 'POST',
      path: '/api/driver/v1/registration',
      authenticated: true,
      endpointId: 'registration.submit',
      body: { FullName: 'Test' },
    });

    assert.equal(result.ok, false);
    assert.equal(result.status, 401);
    assert.equal(registrationPosts, 1);
    assert.match(result.error?.message ?? '', /Session renewed/i);
  });

  it('does not refresh on unrelated 401 responses', async () => {
    setSecureSessionStoreAdapter(createMemorySecureKvAdapter());
    await writeSecureSessionTokens({
      accessToken: 'access-token-value',
      refreshToken: 'refresh-token-value',
      accessExpiresAtMs: Date.now() + 3_600_000,
    });
    await configureDriverAuthHeaderProvider();
    await armDriverTokenRefreshGate(true);

    let refreshCalls = 0;
    setDriverHttpFetch(async (url) => {
      if (String(url).includes('/auth/refresh')) refreshCalls += 1;
      return new Response(
        JSON.stringify({ Status: 'Failed', ErrorCode: 'DRIVER_DISABLED' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } },
      );
    });

    const result = await driverHttpRequest({
      method: 'GET',
      path: '/api/driver/v1/me',
      authenticated: true,
      endpointId: 'me',
    });

    assert.equal(result.ok, false);
    assert.equal(result.status, 401);
    assert.equal(refreshCalls, 0);
  });

  it('refreshes TOKEN_INVALID after one multipart POST without replaying the batch', async () => {
    setSecureSessionStoreAdapter(createMemorySecureKvAdapter());
    await writeSecureSessionTokens({
      accessToken: 'batch-access-token-value',
      refreshToken: 'batch-refresh-token-value',
      accessExpiresAtMs: Date.now() + 3_600_000,
    });
    await configureDriverAuthHeaderProvider();
    await armDriverTokenRefreshGate(true);

    let batchPosts = 0;
    let refreshCalls = 0;
    let authorization: string | null = null;
    let contentType: string | null = null;
    setDriverHttpFetch(async (url, init) => {
      const path = String(url);
      if (path.includes('/auth/refresh')) {
        refreshCalls += 1;
        return new Response(
          JSON.stringify({
            Status: 'Success',
            accessToken: 'batch-new-access-token-value',
            refreshToken: 'batch-refresh-token-value',
            expiresInSeconds: 3600,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      batchPosts += 1;
      const headers = new Headers(init?.headers);
      authorization = headers.get('Authorization');
      contentType = headers.get('Content-Type');
      assert.ok(init?.body instanceof FormData);
      return new Response(
        JSON.stringify({ Status: 'Failed', ErrorCode: 'TOKEN_INVALID' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } },
      );
    });

    const result = await driverHttpRequest({
      method: 'POST',
      path: '/api/driver/v1/registration/documents',
      authenticated: true,
      endpointId: 'registration.documents',
      body: new FormData(),
    });

    assert.equal(result.ok, false);
    assert.equal(result.status, 401);
    assert.equal(batchPosts, 1);
    assert.equal(refreshCalls, 1);
    assert.equal(authorization, 'Bearer batch-access-token-value');
    assert.equal(contentType, null);
  });

  it('does not replay the profile-picture multipart mutation after TOKEN_INVALID', async () => {
    setSecureSessionStoreAdapter(createMemorySecureKvAdapter());
    await writeSecureSessionTokens({
      accessToken: 'profile-access-token-value',
      refreshToken: 'profile-refresh-token-value',
      accessExpiresAtMs: Date.now() + 3_600_000,
    });
    await configureDriverAuthHeaderProvider();
    await armDriverTokenRefreshGate(true);

    let profilePicturePosts = 0;
    let refreshCalls = 0;
    setDriverHttpFetch(async (url) => {
      const path = String(url);
      if (path.includes('/auth/refresh')) {
        refreshCalls += 1;
        return new Response(
          JSON.stringify({
            Status: 'Success',
            accessToken: 'profile-new-access-token-value',
            refreshToken: 'profile-refresh-token-value',
            expiresInSeconds: 3600,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      profilePicturePosts += 1;
      return new Response(
        JSON.stringify({ Status: 'Failed', ErrorCode: 'TOKEN_INVALID' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } },
      );
    });

    const result = await driverHttpRequest({
      method: 'POST',
      path: '/api/driver/v1/registration/profile-picture',
      authenticated: true,
      endpointId: 'registration.profilePicture',
      body: new FormData(),
    });
    assert.equal(result.ok, false);
    assert.equal(result.status, 401);
    assert.equal(profilePicturePosts, 1);
    assert.equal(refreshCalls, 1);
  });
});
