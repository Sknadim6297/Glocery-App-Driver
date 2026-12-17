/**
 * Duty check-in / check-out clients.
 * Both mutations return the backend-issued shiftId and resulting dutyStatus.
 */

import { resolveDriverEndpointPath } from '@/api/endpoints';
import { driverHttpRequest } from '@/api/httpClient';
import {
  isDriverDutyCheckInSuccess,
  isDriverDutyCheckOutSuccess,
  isDriverSuccessStatus,
  readDriverErrorCode,
  readDriverMessage,
} from '@/api/driverEnvelope';
import type { DriverAuthCallResult } from '@/api/auth/driverAuthClient';
import type { DriverHttpResult } from '@/api/types';

export type DutyCheckInPayload = {
  storeId: string;
  lat: number;
  lng: number;
};

export type DutyCheckOutPayload = {
  shiftId: string;
  lat: number;
  lng: number;
};

export function readDutyShiftId(body: unknown): string | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const value = (body as Record<string, unknown>).shiftId;
  return typeof value === 'string' && value.trim() ? value : null;
}

function mapDutyResult(
  result: DriverHttpResult,
  kind: 'check-in' | 'check-out' | 'attendance',
): DriverAuthCallResult<Record<string, unknown>> {
  const message = readDriverMessage(result.body);
  const errorCode = readDriverErrorCode(result.body);
  const envelopeOk =
    kind === 'check-in'
      ? isDriverDutyCheckInSuccess(result.body, result.ok)
      : kind === 'check-out'
        ? isDriverDutyCheckOutSuccess(result.body, result.ok)
        : isDriverSuccessStatus(result.body);
  const ok = result.ok && envelopeOk;
  return {
    ok,
    status: result.status,
    body: result.body,
    data: ok ? ((result.body as Record<string, unknown>) ?? null) : null,
    message,
    errorCode,
    cancelled: result.cancelled,
  };
}

/** POST /api/driver/v1/duty/check-in — authenticated. */
export async function checkInDriverDuty(
  payload: DutyCheckInPayload,
  options?: { signal?: AbortSignal },
): Promise<DriverAuthCallResult<Record<string, unknown>>> {
  const body: Record<string, unknown> = {
    storeId: payload.storeId,
    lat: payload.lat,
    lng: payload.lng,
  };

  const result = await driverHttpRequest({
    method: 'POST',
    path: resolveDriverEndpointPath('duty.checkIn'),
    body,
    authenticated: true,
    endpointId: 'duty.checkIn',
    signal: options?.signal,
  });
  return mapDutyResult(result, 'check-in');
}

/** POST /api/driver/v1/duty/check-out — authenticated. */
export async function checkOutDriverDuty(
  payload: DutyCheckOutPayload,
  options?: { signal?: AbortSignal },
): Promise<DriverAuthCallResult<Record<string, unknown>>> {
  const body = {
    shiftId: payload.shiftId,
    lat: payload.lat,
    lng: payload.lng,
  };

  const result = await driverHttpRequest({
    method: 'POST',
    path: resolveDriverEndpointPath('duty.checkOut'),
    body,
    authenticated: true,
    endpointId: 'duty.checkOut',
    signal: options?.signal,
  });
  return mapDutyResult(result, 'check-out');
}

/**
 * GET /api/driver/v1/duty/attendance?month=YYYY-MM
 * Proposed Postman query; Success shape unconfirmed.
 */
export async function fetchDriverAttendance(
  month: string,
  options?: { signal?: AbortSignal },
): Promise<DriverAuthCallResult<unknown>> {
  const result = await driverHttpRequest({
    method: 'GET',
    path: resolveDriverEndpointPath('duty.attendance'),
    query: { month },
    authenticated: true,
    endpointId: 'duty.attendance',
    signal: options?.signal,
  });
  return mapDutyResult(result, 'attendance');
}
