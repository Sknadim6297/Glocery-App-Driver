import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  clearLocalRegistrationSubmitted,
  isLocalRegistrationSubmitted,
  markLocalRegistrationSubmitted,
} from '../auth/localRegistrationStore';

describe('localRegistrationStore', () => {
  it('never reports a local pending override', async () => {
    await markLocalRegistrationSubmitted();
    assert.equal(await isLocalRegistrationSubmitted(), false);
    await clearLocalRegistrationSubmitted();
    assert.equal(await isLocalRegistrationSubmitted(), false);
  });
});
