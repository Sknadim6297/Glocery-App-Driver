import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CHECK_IN_SLIDE_THRESHOLD } from '../../constants/dutyDemo';
import {
  isSlideConfirmComplete,
  SLIDE_CONFIRM_THRESHOLD,
} from '../../constants/slideConfirm';
import { isSlideComplete } from '../../duty/demoDutyState';

describe('SlideToConfirm shared rules', () => {
  it('uses the same completion threshold as duty check-in', () => {
    assert.equal(SLIDE_CONFIRM_THRESHOLD, CHECK_IN_SLIDE_THRESHOLD);
    assert.equal(SLIDE_CONFIRM_THRESHOLD, 0.85);
  });

  it('fires only after the threshold and never on zero/tap progress', () => {
    assert.equal(isSlideConfirmComplete(0), false);
    assert.equal(isSlideConfirmComplete(0.5), false);
    assert.equal(isSlideConfirmComplete(SLIDE_CONFIRM_THRESHOLD - 0.01), false);
    assert.equal(isSlideConfirmComplete(SLIDE_CONFIRM_THRESHOLD), true);
    assert.equal(isSlideConfirmComplete(1), true);
  });

  it('rejects non-finite progress values', () => {
    assert.equal(isSlideConfirmComplete(Number.NaN), false);
    assert.equal(isSlideConfirmComplete(Number.POSITIVE_INFINITY), false);
  });

  it('keeps duty check-in evaluation aligned with the shared threshold', () => {
    assert.equal(isSlideComplete(0.2, CHECK_IN_SLIDE_THRESHOLD), false);
    assert.equal(isSlideComplete(1, CHECK_IN_SLIDE_THRESHOLD), true);
    assert.equal(
      isSlideComplete(SLIDE_CONFIRM_THRESHOLD, CHECK_IN_SLIDE_THRESHOLD),
      isSlideConfirmComplete(SLIDE_CONFIRM_THRESHOLD),
    );
  });
});
