import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  appendCompletedShift,
  buildMonthGrid,
  buildMonthlyStats,
  calculateShiftDurationMs,
  formatDurationMs,
  resolveCalendarDayStatus,
  shiftDateKeys,
  shiftsForDateKey,
  toDateKey,
} from '../shiftAttendance';
import {
  checkInDemoDuty,
  checkOutDemoDuty,
  clearDutyBusy,
  createInitialDemoDuty,
  simulateAdminApproval,
  submitDemoRegistration,
} from '../demoDutyState';

describe('calculateShiftDurationMs', () => {
  it('calculates same-day working duration', () => {
    const ms = calculateShiftDurationMs({
      checkInAt: '2026-11-06T03:30:00.000Z',
      checkOutAt: '2026-11-06T08:45:00.000Z',
    });
    assert.equal(ms, 5.25 * 3_600_000);
    assert.equal(formatDurationMs(ms), '5h 15m');
  });

  it('handles overnight shifts crossing midnight', () => {
    const checkInAt = new Date(2026, 10, 5, 22, 0, 0, 0).toISOString();
    const checkOutAt = new Date(2026, 10, 6, 6, 0, 0, 0).toISOString();
    const ms = calculateShiftDurationMs({ checkInAt, checkOutAt });
    assert.equal(ms, 8 * 3_600_000);
    assert.deepEqual(shiftDateKeys({ checkInAt, checkOutAt }), [
      '2026-11-05',
      '2026-11-06',
    ]);
  });

  it('uses now for open / running shifts', () => {
    const ms = calculateShiftDurationMs({
      checkInAt: '2026-11-06T04:00:00.000Z',
      checkOutAt: null,
      now: new Date('2026-11-06T06:00:00.000Z'),
    });
    assert.equal(ms, 2 * 3_600_000);
  });
});

describe('appendCompletedShift', () => {
  it('appends a completed record and blocks duplicates', () => {
    const first = appendCompletedShift([], {
      storeId: 'store-1',
      storeName: 'Hub',
      checkInAt: '2026-11-06T03:00:00.000Z',
      checkOutAt: '2026-11-06T10:00:00.000Z',
    });
    assert.equal(first.length, 1);
    assert.equal(first[0]!.status, 'completed');

    const dup = appendCompletedShift(first, {
      storeId: 'store-1',
      storeName: 'Hub',
      checkInAt: '2026-11-06T03:00:00.000Z',
      checkOutAt: '2026-11-06T10:00:00.000Z',
    });
    assert.equal(dup.length, 1);
  });

  it('does not invent records without both timestamps', () => {
    const next = appendCompletedShift([], {
      storeId: 'store-1',
      storeName: 'Hub',
      checkInAt: '',
      checkOutAt: '2026-11-06T10:00:00.000Z',
    });
    assert.equal(next.length, 0);
  });
});

describe('duty checkout history integration', () => {
  it('preserves history on checkout and keeps active-delivery checkout blocked', () => {
    let state = simulateAdminApproval(submitDemoRegistration(createInitialDemoDuty()));
    const checkedIn = checkInDemoDuty(state, {
      slideProgress: 1,
      timeLabel: '9:00 AM',
      checkedInAt: '2026-11-06T03:30:00.000Z',
    });
    assert.equal(checkedIn.ok, true);
    if (!checkedIn.ok) return;
    state = clearDutyBusy(checkedIn.next);

    const blocked = checkOutDemoDuty(state, {
      hasActiveDelivery: true,
      timeLabel: '6:00 PM',
      checkedOutAt: '2026-11-06T12:30:00.000Z',
    });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.reason, 'active_delivery');
    assert.equal(state.shiftHistory.length, 0);

    const done = checkOutDemoDuty(state, {
      hasActiveDelivery: false,
      timeLabel: '6:00 PM',
      checkedOutAt: '2026-11-06T12:30:00.000Z',
    });
    assert.equal(done.ok, true);
    if (!done.ok) return;
    assert.equal(done.next.shiftHistory.length, 1);
    assert.equal(done.next.shiftHistory[0]!.checkInAt, '2026-11-06T03:30:00.000Z');
  });
});

describe('calendar empty states', () => {
  it('marks days without records as no_record (not absent)', () => {
    const status = resolveCalendarDayStatus({
      dateKey: '2026-11-05',
      history: [],
      openCheckInAt: null,
      weeklyOffDays: [0],
    });
    assert.equal(status, 'no_record');
  });

  it('marks weekly off from schedule metadata only', () => {
    const sunday = resolveCalendarDayStatus({
      dateKey: '2026-11-01', // Sunday
      history: [],
      openCheckInAt: null,
      weeklyOffDays: [0],
    });
    assert.equal(sunday, 'weekly_off');
  });

  it('builds month grid without inventing present days', () => {
    const grid = buildMonthGrid({
      year: 2026,
      monthIndex: 10,
      history: [],
      openCheckInAt: null,
      weeklyOffDays: [0],
      today: new Date(2026, 10, 6),
    });
    assert.equal(grid.length, 42);
    assert.equal(
      grid.filter((cell) => cell.inMonth && cell.status === 'present').length,
      0,
    );
  });

  it('lists empty shift details for a date with no records', () => {
    assert.deepEqual(shiftsForDateKey([], '2026-11-06'), []);
  });
});

describe('monthly stats', () => {
  it('counts only real completed shifts and open running time', () => {
    const history = appendCompletedShift([], {
      storeId: 'store-1',
      storeName: 'Hub',
      checkInAt: '2026-11-03T03:00:00.000Z',
      checkOutAt: '2026-11-03T07:00:00.000Z',
    });
    const stats = buildMonthlyStats(
      history,
      { year: 2026, monthIndex: 10 },
      { checkInAt: '2026-11-06T04:00:00.000Z', checkOutAt: null },
      new Date('2026-11-06T06:00:00.000Z'),
    );
    assert.equal(stats.completedShifts, 1);
    assert.equal(stats.presentDays, 2);
    assert.equal(stats.totalWorkMs, 6 * 3_600_000);
  });

  it('uses local date keys', () => {
    assert.equal(toDateKey(new Date(2026, 10, 6)), '2026-11-06');
  });
});
