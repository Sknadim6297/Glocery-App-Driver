/**
 * Local shift attendance helpers — durations, history, calendar cells.
 * Only uses real check-in/out records; never invents Present/Absent days.
 */

export type ShiftStatus = 'in_progress' | 'completed';

export type ShiftRecord = {
  id: string;
  storeId: string;
  storeName: string;
  /** ISO timestamp */
  checkInAt: string;
  /** ISO timestamp — null while shift is open */
  checkOutAt: string | null;
  status: ShiftStatus;
};

export type CalendarDayStatus = 'present' | 'weekly_off' | 'no_record' | 'in_progress';

export type CalendarDayCell = {
  dateKey: string;
  date: Date;
  inMonth: boolean;
  isToday: boolean;
  status: CalendarDayStatus;
};

export type MonthlyAttendanceStats = {
  presentDays: number;
  completedShifts: number;
  totalWorkMs: number;
};

/** Local calendar date key YYYY-MM-DD */
export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y!, (m ?? 1) - 1, d ?? 1, 0, 0, 0, 0);
}

export function buildShiftId(storeId: string, checkInAt: string): string {
  return `${storeId}__${checkInAt}`;
}

/**
 * Working duration in ms. Supports overnight (check-out after midnight).
 * Open shifts use `now` as the end bound.
 */
export function calculateShiftDurationMs(input: {
  checkInAt: string;
  checkOutAt?: string | null;
  now?: Date;
}): number | null {
  const start = Date.parse(input.checkInAt);
  if (!Number.isFinite(start)) return null;

  const endRaw = input.checkOutAt ? Date.parse(input.checkOutAt) : (input.now ?? new Date()).getTime();
  if (!Number.isFinite(endRaw)) return null;
  if (endRaw < start) return null;
  return endRaw - start;
}

/** Human duration: `4h 12m` / `45m` / `—` */
export function formatDurationMs(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return '—';
  const totalMinutes = Math.floor(ms / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours <= 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}

export function formatShiftTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return '—';
  try {
    return date.toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return date.toISOString();
  }
}

export function formatShiftDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return '—';
  try {
    return date.toLocaleDateString('en-IN', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return toDateKey(date);
  }
}

export function formatHoursDecimal(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0h';
  const hours = ms / 3_600_000;
  if (hours < 10) return `${hours.toFixed(1)}h`;
  return `${Math.round(hours)}h`;
}

/**
 * Append a completed shift. Skips duplicates (same id).
 * Does not create records without both timestamps.
 */
export function appendCompletedShift(
  history: readonly ShiftRecord[],
  input: {
    storeId: string;
    storeName: string;
    checkInAt: string;
    checkOutAt: string;
  },
): ShiftRecord[] {
  if (!input.checkInAt || !input.checkOutAt) return [...history];
  if (Date.parse(input.checkOutAt) < Date.parse(input.checkInAt)) return [...history];

  const id = buildShiftId(input.storeId, input.checkInAt);
  if (history.some((item) => item.id === id)) {
    return [...history];
  }

  const record: ShiftRecord = {
    id,
    storeId: input.storeId,
    storeName: input.storeName,
    checkInAt: input.checkInAt,
    checkOutAt: input.checkOutAt,
    status: 'completed',
  };

  return [record, ...history];
}

/** Days touched by a shift (supports overnight). */
export function shiftDateKeys(record: Pick<ShiftRecord, 'checkInAt' | 'checkOutAt'>): string[] {
  const start = new Date(record.checkInAt);
  if (!Number.isFinite(start.getTime())) return [];

  const end = record.checkOutAt ? new Date(record.checkOutAt) : start;
  if (!Number.isFinite(end.getTime())) return [toDateKey(start)];

  const keys: string[] = [];
  const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const last = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  while (cursor.getTime() <= last.getTime()) {
    keys.push(toDateKey(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return keys;
}

export function buildMonthlyStats(
  history: readonly ShiftRecord[],
  month: { year: number; monthIndex: number },
  openShift?: Pick<ShiftRecord, 'checkInAt' | 'checkOutAt'> | null,
  now = new Date(),
): MonthlyAttendanceStats {
  const inMonth = (iso: string) => {
    const d = new Date(iso);
    return d.getFullYear() === month.year && d.getMonth() === month.monthIndex;
  };

  const present = new Set<string>();
  let completedShifts = 0;
  let totalWorkMs = 0;

  for (const record of history) {
    const keys = shiftDateKeys(record).filter((key) => {
      const d = parseDateKey(key);
      return d.getFullYear() === month.year && d.getMonth() === month.monthIndex;
    });
    for (const key of keys) present.add(key);

    if (record.status === 'completed' && record.checkOutAt && inMonth(record.checkInAt)) {
      completedShifts += 1;
      const ms = calculateShiftDurationMs({
        checkInAt: record.checkInAt,
        checkOutAt: record.checkOutAt,
      });
      if (ms != null) totalWorkMs += ms;
    }
  }

  if (openShift?.checkInAt && inMonth(openShift.checkInAt)) {
    for (const key of shiftDateKeys({ checkInAt: openShift.checkInAt, checkOutAt: null })) {
      const d = parseDateKey(key);
      if (d.getFullYear() === month.year && d.getMonth() === month.monthIndex) {
        present.add(key);
      }
    }
    const running = calculateShiftDurationMs({
      checkInAt: openShift.checkInAt,
      checkOutAt: null,
      now,
    });
    if (running != null) totalWorkMs += running;
  }

  return {
    presentDays: present.size,
    completedShifts,
    totalWorkMs,
  };
}

export function resolveCalendarDayStatus(input: {
  dateKey: string;
  history: readonly ShiftRecord[];
  openCheckInAt: string | null;
  weeklyOffDays: readonly number[];
}): CalendarDayStatus {
  const { dateKey, history, openCheckInAt, weeklyOffDays } = input;
  const date = parseDateKey(dateKey);
  const dow = date.getDay();

  if (openCheckInAt) {
    const openKeys = shiftDateKeys({ checkInAt: openCheckInAt, checkOutAt: null });
    if (openKeys.includes(dateKey)) return 'in_progress';
  }

  const hasPresent = history.some((record) => shiftDateKeys(record).includes(dateKey));
  if (hasPresent) return 'present';

  if (weeklyOffDays.includes(dow)) return 'weekly_off';
  return 'no_record';
}

/**
 * Build a Sunday-start month grid (6 weeks).
 */
export function buildMonthGrid(input: {
  year: number;
  monthIndex: number;
  history: readonly ShiftRecord[];
  openCheckInAt: string | null;
  weeklyOffDays?: readonly number[];
  today?: Date;
}): CalendarDayCell[] {
  const today = input.today ?? new Date();
  const todayKey = toDateKey(today);
  const weeklyOffDays = input.weeklyOffDays ?? [];

  const first = new Date(input.year, input.monthIndex, 1);
  const startOffset = first.getDay(); // Sunday = 0
  const gridStart = new Date(input.year, input.monthIndex, 1 - startOffset);

  const cells: CalendarDayCell[] = [];
  for (let i = 0; i < 42; i += 1) {
    const date = new Date(gridStart);
    date.setDate(gridStart.getDate() + i);
    const dateKey = toDateKey(date);
    cells.push({
      dateKey,
      date,
      inMonth: date.getMonth() === input.monthIndex,
      isToday: dateKey === todayKey,
      status: resolveCalendarDayStatus({
        dateKey,
        history: input.history,
        openCheckInAt: input.openCheckInAt,
        weeklyOffDays,
      }),
    });
  }
  return cells;
}

export function shiftsForDateKey(
  history: readonly ShiftRecord[],
  dateKey: string,
  openShift?: ShiftRecord | null,
): ShiftRecord[] {
  const rows = history.filter((record) => shiftDateKeys(record).includes(dateKey));
  if (openShift && shiftDateKeys(openShift).includes(dateKey)) {
    return [openShift, ...rows];
  }
  return rows;
}
