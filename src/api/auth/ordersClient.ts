/**
 * Driver order clients (assignments / detail / accept / reject / stage).
 * Request bodies follow proposed Postman until live Success confirms fields.
 * Never invent Success — callers must gate local state on `ok`.
 */

import { resolveDriverEndpointPath } from '@/api/endpoints';
import { driverHttpRequest } from '@/api/httpClient';
import {
  isDriverOrderAcceptSuccess,
  isDriverOrderAlreadyAccepted,
  isDriverOrderRejectSuccess,
  isDriverSuccessStatus,
  readDriverErrorCode,
  readDriverMessage,
  readDriverStatus,
} from '@/api/driverEnvelope';
import type { DriverAuthCallResult } from '@/api/auth/driverAuthClient';
import type { DriverHttpResult, DriverQueryParams } from '@/api/types';

export type DriverAcceptOrderPayload = {
  checkedIn: boolean;
  clientAcceptedAt: string;
  /** Required by Postman/contract candidate for accept. */
  idempotencyKey: string;
};

export type DriverRejectOrderPayload = {
  reason: string;
  notes?: string;
};

export type DriverAdvanceStagePayload = {
  toStage: string;
  lat?: number;
  lng?: number;
  clientEventAt?: string;
};

/** PROPOSED Postman/OpenAPI body for pickup verify. */
export type DriverPickupVerifyPayload = {
  code: string;
  methodHint?: 'qr' | 'box_code' | 'unknown';
};

/** PROPOSED Postman/OpenAPI body for piece review. */
export type DriverPieceReviewItemPayload = {
  id: string;
  consentedQty: number;
  rejection?: { reason: string; notes?: string };
};

export type DriverPieceReviewPayload = {
  items: DriverPieceReviewItemPayload[];
};

/** PROPOSED Postman/OpenAPI body for delivery issues. */
export type DriverReportIssuePayload = {
  reason: string;
  notes?: string;
  action: 'retry' | 'return' | 'escalate';
};

function mapResult<T>(result: DriverHttpResult): DriverAuthCallResult<T> {
  const message = readDriverMessage(result.body);
  const errorCode = readDriverErrorCode(result.body);
  // List/detail GETs may omit Status; reject explicit Failed only.
  const status = readDriverStatus(result.body);
  const envelopeOk =
    isDriverSuccessStatus(result.body) || (result.ok && (status == null || status === 'Success'));
  const ok = result.ok && envelopeOk && status !== 'Failed';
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

function mapAcceptResult(
  result: DriverHttpResult,
): DriverAuthCallResult<Record<string, unknown>> {
  const message = readDriverMessage(result.body);
  const errorCode = readDriverErrorCode(result.body);
  const accepted =
    isDriverOrderAcceptSuccess(result.body, result.ok) ||
    isDriverOrderAlreadyAccepted(result.body, result.status);
  return {
    ok: accepted,
    status: result.status,
    body: result.body,
    data: accepted ? ((result.body as Record<string, unknown>) ?? null) : null,
    message,
    errorCode,
    cancelled: result.cancelled,
  };
}

function mapRejectResult(
  result: DriverHttpResult,
): DriverAuthCallResult<Record<string, unknown>> {
  const message = readDriverMessage(result.body);
  const errorCode = readDriverErrorCode(result.body);
  const rejected = isDriverOrderRejectSuccess(result.body, result.ok);
  return {
    ok: rejected,
    status: result.status,
    body: result.body,
    data: rejected ? ((result.body as Record<string, unknown>) ?? null) : null,
    message,
    errorCode,
    cancelled: result.cancelled,
  };
}

/** GET /api/driver/v1/orders/assignments */
export async function fetchOrderAssignments(
  query?: DriverQueryParams,
  options?: { signal?: AbortSignal },
): Promise<DriverAuthCallResult<unknown>> {
  const result = await driverHttpRequest({
    method: 'GET',
    path: resolveDriverEndpointPath('orders.assignments'),
    query,
    authenticated: true,
    endpointId: 'orders.assignments',
    signal: options?.signal,
  });
  return mapResult(result);
}

/** GET /api/driver/v1/orders/{orderId} */
export async function fetchOrderDetail(
  orderId: string,
  options?: { signal?: AbortSignal },
): Promise<DriverAuthCallResult<unknown>> {
  const result = await driverHttpRequest({
    method: 'GET',
    path: resolveDriverEndpointPath('orders.detail', { orderId }),
    authenticated: true,
    endpointId: 'orders.detail',
    signal: options?.signal,
  });
  return mapResult(result);
}

/** POST /api/driver/v1/orders/{orderId}/accept — Postman candidate body + Idempotency-Key. */
export async function acceptDriverOrder(
  orderId: string,
  payload: DriverAcceptOrderPayload,
  options?: { signal?: AbortSignal },
): Promise<DriverAuthCallResult<Record<string, unknown>>> {
  const result = await driverHttpRequest({
    method: 'POST',
    path: resolveDriverEndpointPath('orders.accept', { orderId }),
    body: {
      checkedIn: payload.checkedIn,
      clientAcceptedAt: payload.clientAcceptedAt,
    },
    headers: {
      'Idempotency-Key': payload.idempotencyKey,
    },
    authenticated: true,
    endpointId: 'orders.accept',
    signal: options?.signal,
  });
  return mapAcceptResult(result);
}

/** POST /api/driver/v1/orders/{orderId}/reject — Postman candidate body. */
export async function rejectDriverOrder(
  orderId: string,
  payload: DriverRejectOrderPayload,
  options?: { signal?: AbortSignal },
): Promise<DriverAuthCallResult<Record<string, unknown>>> {
  const result = await driverHttpRequest({
    method: 'POST',
    path: resolveDriverEndpointPath('orders.reject', { orderId }),
    body: {
      reason: payload.reason,
      notes: payload.notes ?? '',
    },
    authenticated: true,
    endpointId: 'orders.reject',
    signal: options?.signal,
  });
  return mapRejectResult(result);
}

/** POST /api/driver/v1/orders/{orderId}/stage — Postman candidate body. */
export async function advanceDriverOrderStage(
  orderId: string,
  payload: DriverAdvanceStagePayload,
  options?: { signal?: AbortSignal },
): Promise<DriverAuthCallResult<Record<string, unknown>>> {
  const body: Record<string, unknown> = {
    toStage: payload.toStage,
  };
  if (payload.lat != null) body.lat = payload.lat;
  if (payload.lng != null) body.lng = payload.lng;
  if (payload.clientEventAt) body.clientEventAt = payload.clientEventAt;

  const result = await driverHttpRequest({
    method: 'POST',
    path: resolveDriverEndpointPath('orders.stage', { orderId }),
    body,
    authenticated: true,
    endpointId: 'orders.stage',
    signal: options?.signal,
  });
  return mapMutationResult<Record<string, unknown>>(result);
}

/** Stable-enough client idempotency key for one accept attempt. */
export function createOrderIdempotencyKey(orderId: string): string {
  const cryptoObj = globalThis.crypto as { randomUUID?: () => string } | undefined;
  if (cryptoObj?.randomUUID) {
    return cryptoObj.randomUUID();
  }
  return `${orderId}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/** POST /api/driver/v1/orders/{orderId}/pickup/verify — PROPOSED body. */
export async function verifyDriverPickup(
  orderId: string,
  payload: DriverPickupVerifyPayload,
  options?: { signal?: AbortSignal },
): Promise<DriverAuthCallResult<Record<string, unknown>>> {
  const body: Record<string, unknown> = {
    code: payload.code,
  };
  if (payload.methodHint) body.methodHint = payload.methodHint;

  const result = await driverHttpRequest({
    method: 'POST',
    path: resolveDriverEndpointPath('orders.pickupVerify', { orderId }),
    body,
    authenticated: true,
    endpointId: 'orders.pickupVerify',
    signal: options?.signal,
  });
  return mapMutationResult<Record<string, unknown>>(result);
}

/** POST /api/driver/v1/orders/{orderId}/piece-review — PROPOSED body. */
export async function submitDriverPieceReview(
  orderId: string,
  payload: DriverPieceReviewPayload,
  options?: { signal?: AbortSignal },
): Promise<DriverAuthCallResult<Record<string, unknown>>> {
  const result = await driverHttpRequest({
    method: 'POST',
    path: resolveDriverEndpointPath('orders.pieceReview', { orderId }),
    body: { items: payload.items },
    authenticated: true,
    endpointId: 'orders.pieceReview',
    signal: options?.signal,
  });
  return mapMutationResult<Record<string, unknown>>(result);
}

/** POST /api/driver/v1/orders/{orderId}/issues — PROPOSED body. */
export async function reportDriverOrderIssue(
  orderId: string,
  payload: DriverReportIssuePayload,
  options?: { signal?: AbortSignal },
): Promise<DriverAuthCallResult<Record<string, unknown>>> {
  const body: Record<string, unknown> = {
    reason: payload.reason,
    action: payload.action,
  };
  if (payload.notes != null) body.notes = payload.notes;

  const result = await driverHttpRequest({
    method: 'POST',
    path: resolveDriverEndpointPath('orders.issues', { orderId }),
    body,
    authenticated: true,
    endpointId: 'orders.issues',
    signal: options?.signal,
  });
  return mapMutationResult<Record<string, unknown>>(result);
}

/** Infer Postman methodHint from scanned/entered code shape (candidate only). */
export function inferPickupMethodHint(code: string): 'qr' | 'box_code' | 'unknown' {
  const trimmed = code.trim();
  if (!trimmed) return 'unknown';
  const compact = trimmed.replace(/\s/g, '');
  if (/^\d{4}$/.test(compact)) return 'box_code';
  if (trimmed.length > 0) return 'qr';
  return 'unknown';
}

/** PROPOSED Postman/OpenAPI payment body (`cash` | `prepaid` only). */
export type DriverPaymentConfirmPayload = {
  mode: 'cash' | 'prepaid';
  amountPaise: number;
};

/**
 * Delivery OTP body — UNVERIFIED (no Postman/OpenAPI request example).
 * Candidate field name `otp` only; Success shape unknown.
 */
export type DriverDeliveryOtpPayload = {
  otp: string;
};

/** POST /api/driver/v1/orders/{orderId}/payment/confirm — PROPOSED body. */
export async function confirmDriverPayment(
  orderId: string,
  payload: DriverPaymentConfirmPayload,
  options?: { signal?: AbortSignal },
): Promise<DriverAuthCallResult<Record<string, unknown>>> {
  const result = await driverHttpRequest({
    method: 'POST',
    path: resolveDriverEndpointPath('orders.paymentConfirm', { orderId }),
    body: {
      mode: payload.mode,
      amountPaise: payload.amountPaise,
    },
    authenticated: true,
    endpointId: 'orders.paymentConfirm',
    signal: options?.signal,
  });
  return mapMutationResult<Record<string, unknown>>(result);
}

/**
 * POST /api/driver/v1/orders/{orderId}/delivery/verify-otp
 * Payload UNVERIFIED candidate `{ otp }` — no Postman body documented.
 */
export async function verifyDriverDeliveryOtp(
  orderId: string,
  payload: DriverDeliveryOtpPayload,
  options?: { signal?: AbortSignal },
): Promise<DriverAuthCallResult<Record<string, unknown>>> {
  const result = await driverHttpRequest({
    method: 'POST',
    path: resolveDriverEndpointPath('orders.deliveryVerifyOtp', { orderId }),
    body: { otp: payload.otp },
    authenticated: true,
    endpointId: 'orders.deliveryVerifyOtp',
    signal: options?.signal,
  });
  return mapMutationResult<Record<string, unknown>>(result);
}

/** PROPOSED complete body + Idempotency-Key. */
export type DriverCompleteOrderPayload = {
  clientCompletedAt: string;
  lat?: number;
  lng?: number;
  idempotencyKey: string;
};

/** PROPOSED return start/advance body. */
export type DriverReturnActionPayload = {
  action: 'start' | 'advance';
  toStage?: string;
};

/** PROPOSED return complete body; handoverCode optional/unverified when UI has none. */
export type DriverReturnCompletePayload = {
  handoverConfirmed: boolean;
  handoverCode?: string;
};

/** PROPOSED history query; pagination uses documented `cursor` (not offset). */
export type DriverOrderHistoryQuery = {
  from?: string;
  to?: string;
  limit?: number;
  cursor?: string;
};

/** POST /api/driver/v1/orders/{orderId}/complete — PROPOSED body + Idempotency-Key. */
export async function completeDriverOrder(
  orderId: string,
  payload: DriverCompleteOrderPayload,
  options?: { signal?: AbortSignal },
): Promise<DriverAuthCallResult<Record<string, unknown>>> {
  const body: Record<string, unknown> = {
    clientCompletedAt: payload.clientCompletedAt,
  };
  if (payload.lat != null) body.lat = payload.lat;
  if (payload.lng != null) body.lng = payload.lng;

  const result = await driverHttpRequest({
    method: 'POST',
    path: resolveDriverEndpointPath('orders.complete', { orderId }),
    body,
    headers: {
      'Idempotency-Key': payload.idempotencyKey,
    },
    authenticated: true,
    endpointId: 'orders.complete',
    signal: options?.signal,
  });
  return mapMutationResult<Record<string, unknown>>(result);
}

/** POST /api/driver/v1/orders/{orderId}/return — PROPOSED body. */
export async function postDriverReturnAction(
  orderId: string,
  payload: DriverReturnActionPayload,
  options?: { signal?: AbortSignal },
): Promise<DriverAuthCallResult<Record<string, unknown>>> {
  const body: Record<string, unknown> = {
    action: payload.action,
  };
  if (payload.toStage) body.toStage = payload.toStage;

  const result = await driverHttpRequest({
    method: 'POST',
    path: resolveDriverEndpointPath('orders.return', { orderId }),
    body,
    authenticated: true,
    endpointId: 'orders.return',
    signal: options?.signal,
  });
  return mapMutationResult<Record<string, unknown>>(result);
}

/** POST /api/driver/v1/orders/{orderId}/return/complete — PROPOSED body. */
export async function completeDriverReturn(
  orderId: string,
  payload: DriverReturnCompletePayload,
  options?: { signal?: AbortSignal },
): Promise<DriverAuthCallResult<Record<string, unknown>>> {
  const body: Record<string, unknown> = {
    handoverConfirmed: payload.handoverConfirmed,
  };
  if (payload.handoverCode) body.handoverCode = payload.handoverCode;

  const result = await driverHttpRequest({
    method: 'POST',
    path: resolveDriverEndpointPath('orders.returnComplete', { orderId }),
    body,
    authenticated: true,
    endpointId: 'orders.returnComplete',
    signal: options?.signal,
  });
  return mapMutationResult<Record<string, unknown>>(result);
}

/** GET /api/driver/v1/orders/history — PROPOSED query (from/to/limit/cursor). */
export async function fetchOrderHistory(
  query?: DriverOrderHistoryQuery,
  options?: { signal?: AbortSignal },
): Promise<DriverAuthCallResult<unknown>> {
  const result = await driverHttpRequest({
    method: 'GET',
    path: resolveDriverEndpointPath('orders.history'),
    query: {
      from: query?.from,
      to: query?.to,
      limit: query?.limit,
      cursor: query?.cursor,
    },
    authenticated: true,
    endpointId: 'orders.history',
    signal: options?.signal,
  });
  return mapResult(result);
}

/**
 * POST /api/driver/v1/orders/{orderId}/proof — PROPOSED multipart `photos` (1–3).
 * Optional `capturedAt` appended per photo when provided (candidate, unconfirmed).
 */
export async function uploadDriverDeliveryProof(
  orderId: string,
  photos: { uri: string; fileName: string; mimeType: string; capturedAt?: number }[],
  options?: { signal?: AbortSignal },
): Promise<DriverAuthCallResult<Record<string, unknown>>> {
  const form = new FormData();
  for (const photo of photos) {
    const mimeType = photo.mimeType || 'image/jpeg';
    const useWebBlob =
      typeof document !== 'undefined' ||
      /^https?:\/\//i.test(photo.uri) ||
      /^blob:/i.test(photo.uri) ||
      /^data:/i.test(photo.uri);
    if (useWebBlob) {
      const response = await fetch(photo.uri);
      const blob = await response.blob();
      form.append('photos', blob, photo.fileName);
    } else {
      form.append('photos', {
        uri: photo.uri,
        name: photo.fileName,
        type: mimeType,
      } as unknown as Blob);
    }
    if (photo.capturedAt != null) {
      form.append('capturedAt', new Date(photo.capturedAt).toISOString());
    }
  }

  const result = await driverHttpRequest({
    method: 'POST',
    path: resolveDriverEndpointPath('orders.proof', { orderId }),
    body: form,
    authenticated: true,
    endpointId: 'orders.proof',
    signal: options?.signal,
  });
  return mapMutationResult<Record<string, unknown>>(result);
}
