import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  createNormalizedApiError,
  extractMessageFromUnknownBody,
  normalizeHttpStatusError,
} from '../errors';

describe('api errors', () => {
  it('extracts Message when present without inventing other fields', () => {
    assert.equal(extractMessageFromUnknownBody({ Message: 'Hello' }), 'Hello');
    assert.equal(extractMessageFromUnknownBody(null), null);
  });

  it('marks 5xx/429 as retryable and 401/409/422 as not retryable', () => {
    assert.equal(normalizeHttpStatusError(500, null).retryable, true);
    assert.equal(normalizeHttpStatusError(429, null).retryable, true);
    assert.equal(normalizeHttpStatusError(401, null).retryable, false);
    assert.equal(normalizeHttpStatusError(409, null).retryable, false);
    assert.equal(normalizeHttpStatusError(422, null).retryable, false);
  });

  it('creates cancelled errors as non-retryable', () => {
    const cancelled = createNormalizedApiError('cancelled');
    assert.equal(cancelled.retryable, false);
  });
});
