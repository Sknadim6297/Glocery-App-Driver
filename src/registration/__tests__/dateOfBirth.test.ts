import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  dateOfBirthToISO,
  formatDateOfBirth,
  isValidDateOfBirth,
  parseDateOfBirth,
} from '../../utils/dateOfBirth';

describe('date of birth selection and validation', () => {
  it('formats the selected calendar date for display and keeps ISO for the draft', () => {
    const selected = new Date(1995, 3, 12, 12);
    const iso = dateOfBirthToISO(selected);
    assert.equal(iso, '1995-04-12');
    assert.equal(formatDateOfBirth(iso), '12/04/1995');
  });

  it('accepts valid past dates and rejects invalid or future dates', () => {
    const today = new Date(2026, 11, 5, 12);
    assert.equal(isValidDateOfBirth('1995-04-12', today), true);
    assert.equal(isValidDateOfBirth('2026-12-05', today), true);
    assert.equal(isValidDateOfBirth('2026-12-06', today), false);
    assert.equal(isValidDateOfBirth('1995-02-29', today), false);
    assert.equal(isValidDateOfBirth('not-a-date', today), false);
  });

  it('parses leap days without timezone date shifts', () => {
    const parsed = parseDateOfBirth('2000-02-29');
    assert.ok(parsed);
    assert.equal(formatDateOfBirth('2000-02-29'), '29/02/2000');
    assert.equal(parseDateOfBirth('1900-02-29'), null);
  });
});