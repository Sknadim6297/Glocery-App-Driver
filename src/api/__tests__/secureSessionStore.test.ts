import assert from 'node:assert/strict';
import { describe, it, beforeEach, afterEach } from 'node:test';

import {
  clearSecureSessionTokens,
  createMemorySecureKvAdapter,
  hasSecureAccessToken,
  readSecureSessionTokens,
  setSecureSessionStoreAdapter,
  writeSecureSessionTokens,
} from '../session/secureSessionStore';

describe('secureSessionStore', () => {
  beforeEach(() => {
    setSecureSessionStoreAdapter(createMemorySecureKvAdapter());
  });

  afterEach(() => {
    setSecureSessionStoreAdapter(null);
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
});
