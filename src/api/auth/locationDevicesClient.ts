/**
 * Location heartbeat + device push-token clients.
 * Bodies follow PROPOSED Postman/audit until live Success confirms.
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

export type LocationHeartbeatPayload = {
  lat: number;
  lng: number;
  accuracyMeters?: number;
  heading?: number;
  speedMps?: number;
  orderId?: string;
  recordedAt: string;
};

export type PushTokenPayload = {
  platform: 'android' | 'ios' | 'web';
  token: string;
  deviceId?: string;
};

function mapMutationResult<T>(result: DriverHttpResult): DriverAuthCallResult<T> {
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

/** POST /api/driver/v1/location/heartbeat — PROPOSED body. */
export async function postLocationHeartbeat(
  payload: LocationHeartbeatPayload,
  options?: { signal?: AbortSignal },
): Promise<DriverAuthCallResult<Record<string, unknown>>> {
  const body: Record<string, unknown> = {
    lat: payload.lat,
    lng: payload.lng,
    recordedAt: payload.recordedAt,
  };
  if (payload.accuracyMeters != null) body.accuracyMeters = payload.accuracyMeters;
  if (payload.heading != null) body.heading = payload.heading;
  if (payload.speedMps != null) body.speedMps = payload.speedMps;
  if (payload.orderId) body.orderId = payload.orderId;

  const result = await driverHttpRequest({
    method: 'POST',
    path: resolveDriverEndpointPath('location.heartbeat'),
    body,
    authenticated: true,
    endpointId: 'location.heartbeat',
    signal: options?.signal,
  });
  return mapMutationResult<Record<string, unknown>>(result);
}

/** POST /api/driver/v1/devices/push-token — PROPOSED body. */
export async function registerDevicePushToken(
  payload: PushTokenPayload,
  options?: { signal?: AbortSignal },
): Promise<DriverAuthCallResult<Record<string, unknown>>> {
  const body: Record<string, unknown> = {
    platform: payload.platform,
    token: payload.token,
  };
  if (payload.deviceId) body.deviceId = payload.deviceId;

  const result = await driverHttpRequest({
    method: 'POST',
    path: resolveDriverEndpointPath('devices.pushToken'),
    body,
    authenticated: true,
    endpointId: 'devices.pushToken',
    signal: options?.signal,
  });
  return mapMutationResult<Record<string, unknown>>(result);
}
