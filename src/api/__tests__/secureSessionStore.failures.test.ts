import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import {
  createMemorySecureKvAdapter,
  readSecureSessionTokensSafe,
  setSecureSessionStoreAdapter,
  writeSecureSessionTokensSafe,
} from '../session/secureSessionStore';

describe('secureSessionStore failure handling', () => {
  afterEach(() => {
    setSecureSessionStoreAdapter(null);
  });

  it('returns storage error without throwing on read failure', async () => {
    setSecureSessionStoreAdapter({
      async getItem() {
        throw new Error('secure store unavailable');
      },
      async setItem() {},
      async deleteItem() {},
    });
    const result = await readSecureSessionTokensSafe();
    assert.equal(result.ok, false);
    assert.equal(result.error?.code, 'storage');
    assert.equal(result.value, null);
  });

  it('returns storage error without inventing tokens on write failure', async () => {
    const memory = createMemorySecureKvAdapter();
    setSecureSessionStoreAdapter({
      getItem: memory.getItem,
      async setItem() {
        throw new Error('disk full');
      },
      deleteItem: memory.deleteItem,
    });
    const result = await writeSecureSessionTokensSafe({ accessToken: 'secret' });
    assert.equal(result.ok, false);
    assert.equal(result.error?.code, 'storage');
  });
});
