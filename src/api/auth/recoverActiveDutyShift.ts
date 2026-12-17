import { fetchDriverMe } from '@/api/auth/driverAuthClient';
import { inferDutyStatus, mapDriverMeProfile } from '@/api/auth/driverProfile';
import { fetchDriverAttendance } from '@/api/auth/dutyClient';
import { captureContractShape } from '@/api/auth/saveContractShape';
import { writeSecureDutyShiftId } from '@/api/session/secureDutyShiftStore';

type RecoveryResult = { ok: true; shiftId: string } | { ok: false; message: string };

function objectRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function attendanceRows(body: unknown): unknown[] | null {
  const root = objectRecord(body);
  const data = root?.Data ?? root?.data;
  const attendance = objectRecord(data) ?? root;
  if (root?.NextCursor || root?.nextCursor || attendance?.NextCursor || attendance?.nextCursor) {
    return null; // A partial page cannot prove there is exactly one active shift.
  }
  const rows = Array.isArray(data)
    ? data
    : attendance?.Shifts ?? attendance?.shifts ??
      attendance?.Attendance ?? attendance?.attendance ??
      attendance?.Records ?? attendance?.records;
  return Array.isArray(rows) ? rows : null;
}

function normalizePhone(value: string): string {
  return value.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
}

/** Recover only from the authenticated driver's attendance; never infer an ID. */
export async function recoverActiveDutyShift(
  driverPhone: string,
  signal: AbortSignal,
): Promise<RecoveryResult> {
  const me = await fetchDriverMe({ signal });
  if (!me.ok) {
    return { ok: false, message: 'Could not verify your current duty status. Try again.' };
  }

  const profile = mapDriverMeProfile(me.body);
  const verifiedPhone = normalizePhone(profile.mobile ?? '');
  if (!profile.driverId || !verifiedPhone || verifiedPhone !== normalizePhone(driverPhone)) {
    return { ok: false, message: 'Could not verify the driver account for this shift.' };
  }
  if (inferDutyStatus(profile) !== 'checked_in') {
    return { ok: false, message: 'The server does not report an active duty session for this driver.' };
  }

  const now = new Date();
  const currentMonth = now.toISOString().slice(0, 7);
  const previousMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1))
    .toISOString().slice(0, 7);
  const activeShiftIds = new Set<string>();

  // Include the previous month so a shift opened before a month boundary is recoverable.
  for (const month of [currentMonth, previousMonth]) {
    const response = await fetchDriverAttendance(month, { signal });
    captureContractShape({
      endpoint: 'GET /api/driver/v1/duty/attendance',
      httpStatus: response.status,
      success: response.ok,
      body: response.body,
      notes: ['checkout recovery', `month=${month}`],
    });
    const rows = response.ok ? attendanceRows(response.body) : null;
    if (!rows) {
      return { ok: false, message: 'Could not verify your attendance records. Try again.' };
    }

    let activeCount = 0;
    for (const value of rows) {
      const row = objectRecord(value);
      if (!row) {
        return { ok: false, message: 'Attendance returned an invalid shift record.' };
      }
      const checkedOutAt = 'CheckedOutAtUtc' in row ? row.CheckedOutAtUtc : row.checkedOutAtUtc;
      if (typeof checkedOutAt === 'string' && checkedOutAt.trim()) continue;
      // A missing or empty timestamp is not equivalent to an explicit database NULL.
      if (checkedOutAt !== null) {
        return { ok: false, message: 'Attendance did not identify which shifts are still open.' };
      }

      const owner = row.DriverId ?? row.driverId;
      const driverId = typeof owner === 'number' && Number.isSafeInteger(owner)
        ? String(owner)
        : owner;
      const shiftId = row.ShiftId ?? row.shiftId;
      if (driverId !== profile.driverId || typeof shiftId !== 'string' || !shiftId.trim()) {
        return { ok: false, message: 'Could not verify ownership or ID of the active attendance shift.' };
      }
      activeCount += 1;
      activeShiftIds.add(shiftId);
    }

    if (activeCount > 1 || activeShiftIds.size > 1) {
      return { ok: false, message: 'Attendance shows multiple active shifts. Contact support before checking out.' };
    }
  }

  const [shiftId] = activeShiftIds;
  if (!shiftId) return { ok: false, message: 'Attendance did not return an active shift for this driver.' };
  if (signal.aborted || !(await writeSecureDutyShiftId(shiftId, driverPhone))) {
    return { ok: false, message: 'The active shift could not be saved securely. Try again.' };
  }
  return { ok: true, shiftId };
}
