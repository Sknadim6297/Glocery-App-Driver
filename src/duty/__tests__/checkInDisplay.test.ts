import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { formatCheckInDateLabel } from '../checkInDisplay';
import { resolveSosAction } from '../../constants/driverSos';

describe('Check-in display helpers', () => {
  it('formats local device date as weekday | dd Mon, yyyy', () => {
    const sample = new Date(2026, 10, 5); // 05 Nov 2026
    assert.equal(formatCheckInDateLabel(sample), 'Thursday | 05 Nov, 2026');
  });

  it('pads single-digit days', () => {
    const sample = new Date(2026, 0, 3);
    assert.equal(formatCheckInDateLabel(sample), 'Saturday | 03 Jan, 2026');
  });
});

describe('SOS help action', () => {
  it('resolves a real configured support help action without fabricating emergency tel', () => {
    const sos = resolveSosAction();
    assert.equal(sos.enabled, true);
    if (!sos.enabled) return;
    assert.equal(sos.kind, 'support');
    assert.equal(sos.href, '/support');
  });
});
