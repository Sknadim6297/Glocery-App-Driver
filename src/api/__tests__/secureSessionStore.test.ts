import assert from 'node:assert/strict';
import { describe, it, beforeEach, afterEach } from 'node:test';

import {
  clearSecureSessionTokens,
  createMemorySecureKvAdapter,
  hasSecureAccessToken,
  readSecureSessionTokens,
  setSecureSessionStoreAdapter,
  setSecureSessionPlatformForTests,
  writeSecureSessionTokens,
} from '../session/secureSessionStore';

describe('secureSessionStore', () => {
  beforeEach(() => {
    setSecureSessionStoreAdapter(createMemorySecureKvAdapter());
  });

  afterEach(() => {
    setSecureSessionStoreAdapter(null);
    setSecureSessionPlatformForTests(null);
  });

  it('writes and reads opaque tokens', async () => {
    await writeSecureSessionTokens({
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
    });
    assert.deepEqual(await readSecureSessionTokens(), {
      accessToken: 'access-1',
      refreshToken: 'refresh-1',
      accessExpiresAtMs: null,
    });
    assert.equal(await hasSecureAccessToken(), true);
  });

  it('clears tokens', async () => {
    await writeSecureSessionTokens({
      accessToken: 'a',
      refreshToken: 'r',
      accessExpiresAtMs: Date.now() + 3600_000,
    });
    await clearSecureSessionTokens();
    assert.deepEqual(await readSecureSessionTokens(), {
      accessToken: null,
      refreshToken: null,
      accessExpiresAtMs: null,
    });
    assert.equal(await hasSecureAccessToken(), false);
  });

  it('persists access expiry timestamp', async () => {
    const expires = Date.now() + 3_600_000;
    await writeSecureSessionTokens({
      accessToken: 'access-2',
      refreshToken: 'refresh-2',
      accessExpiresAtMs: expires,
    });
    const stored = await readSecureSessionTokens();
    assert.equal(stored.accessExpiresAtMs, expires);
  });

  it('keeps native adapter tokens persistent across store reads', async () => {
    setSecureSessionPlatformForTests('native');
    const nativeSecureStore = createMemorySecureKvAdapter();
    setSecureSessionStoreAdapter(nativeSecureStore);
    await writeSecureSessionTokens({ accessToken: 'native-access', refreshToken: 'native-refresh' });
    setSecureSessionStoreAdapter(nativeSecureStore);
    assert.equal((await readSecureSessionTokens()).accessToken, 'native-access');
    assert.equal((await readSecureSessionTokens()).refreshToken, 'native-refresh');
  });

  it('uses memory-only browser auth and removes only the three legacy token keys', async () => {
    const originalDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    const values = new Map<string, string>([
      ['mayapur.driver.session.accessToken', 'legacy-access'],
      ['mayapur.driver.session.refreshToken', 'legacy-refresh'],
      ['mayapur.driver.session.accessExpiresAtMs', '123'],
      ['unrelated.preference', 'keep-me'],
    ]);
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
        removeItem: (key: string) => values.delete(key),
      },
    });
    try {
      setSecureSessionStoreAdapter(null);
      setSecureSessionPlatformForTests('web');
      assert.equal((await readSecureSessionTokens()).accessToken, null);
      assert.equal(values.has('mayapur.driver.session.accessToken'), false);
      assert.equal(values.has('mayapur.driver.session.refreshToken'), false);
      assert.equal(values.has('mayapur.driver.session.accessExpiresAtMs'), false);
      assert.equal(values.get('unrelated.preference'), 'keep-me');

      await writeSecureSessionTokens({ accessToken: 'web-access', refreshToken: 'web-refresh' });
      assert.equal((await readSecureSessionTokens()).accessToken, 'web-access');
      assert.equal(values.has('mayapur.driver.session.accessToken'), false);
      await clearSecureSessionTokens();
      assert.equal((await readSecureSessionTokens()).accessToken, null);
      assert.equal(values.get('unrelated.preference'), 'keep-me');
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(globalThis, 'localStorage', originalDescriptor);
      } else {
        Reflect.deleteProperty(globalThis, 'localStorage');
      }
    }
  });
});
