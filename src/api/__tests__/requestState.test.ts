import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createNormalizedApiError } from '../errors';
import {
  createIdleRequestState,
  toEmptyState,
  toErrorState,
  toLoadingState,
  toSuccessState,
} from '../ui/requestState';
import { canRetryNormalizedError, shouldDisableSubmit } from '../ui/retry';

describe('request state helpers', () => {
  it('transitions loading → success / empty / error', () => {
    const idle = createIdleRequestState<string[]>();
    const loading = toLoadingState(idle);
    assert.equal(loading.status, 'loading');

    assert.equal(toSuccessState(['a']).status, 'success');
    assert.equal(toEmptyState([]).status, 'empty');

    const offline = toErrorState(loading, createNormalizedApiError('offline'));
    assert.equal(offline.status, 'offline');

    const httpError = toErrorState(loading, createNormalizedApiError('http', { status: 400, retryable: false }));
    assert.equal(httpError.status, 'error');
  });

  it('allows retry for network/offline and disables submit while submitting', () => {
    assert.equal(canRetryNormalizedError(createNormalizedApiError('network')), true);
    assert.equal(canRetryNormalizedError(createNormalizedApiError('http', { retryable: false })), false);
    assert.equal(shouldDisableSubmit(true, false), true);
    assert.equal(shouldDisableSubmit(false, true), true);
    assert.equal(shouldDisableSubmit(false, false), false);
  });
});
