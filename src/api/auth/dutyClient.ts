/**
 * Duty check-in / check-out clients.
 * Request body follows proposed Postman until live Success confirms fields.
 */

import { resolveDriverEndpointPath } from '@/api/endpoints';
import { driverHttpRequest } from '@/api/httpClient';
import {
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
  accuracyMeters?: number;
  clientCheckedInAt?: string;
};

export type DutyCheckOutPayload = {
  shiftId?: string;
  lat?: number;
  lng?: number;
};

function mapResult<T>(result: DriverHttpResult): DriverAuthCallResult<T> {
  const message = readDriverMessage(result.body);
  const errorCode = readDriverErrorCode(result.body);
  const envelopeOk = isDriverSuccessStatus(result.body);
  const ok = result.ok && envelopeOk;
  return {
    ok,
    status: result.status,
    body: result.body,
    data: ok ? ((result.body as T) ?? null) : null,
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
  if (payload.accuracyMeters != null) body.accuracyMeters = payload.accuracyMeters;
  if (payload.clientCheckedInAt) body.clientCheckedInAt = payload.clientCheckedInAt;

  const result = await driverHttpRequest({
    method: 'POST',
    path: resolveDriverEndpointPath('duty.checkIn'),
    body,
    authenticated: true,
    endpointId: 'duty.checkIn',
    signal: options?.signal,
  });
  return mapResult<Record<string, unknown>>(result);
}

/** POST /api/driver/v1/duty/check-out — authenticated. */
export async function checkOutDriverDuty(
  payload: DutyCheckOutPayload,
  options?: { signal?: AbortSignal },
): Promise<DriverAuthCallResult<Record<string, unknown>>> {
  const body: Record<string, unknown> = {};
  if (payload.shiftId) body.shiftId = payload.shiftId;
  if (payload.lat != null) body.lat = payload.lat;
  if (payload.lng != null) body.lng = payload.lng;

  const result = await driverHttpRequest({
    method: 'POST',
    path: resolveDriverEndpointPath('duty.checkOut'),
    body,
    authenticated: true,
    endpointId: 'duty.checkOut',
    signal: options?.signal,
  });
  return mapResult<Record<string, unknown>>(result);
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
  return mapResult(result);
}
