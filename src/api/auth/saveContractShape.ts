/**
 * Dev-only sanitized contract shape writer.
 * Writes key/type inventory — never raw tokens/OTP/PII values.
 */

import { inventoryResponseShape, type ShapeNode } from '@/api/auth/responseShape';

export type CapturedContractShape = {
  capturedAt: string;
  endpoint: string;
  httpStatus: number;
  success: boolean;
  shape: ShapeNode;
  notes?: string[];
};

/**
 * In Expo/React Native we keep the latest capture in-memory for the session.
 * Node probe script writes to docs/audit/.local/ separately.
 */
let latestCapture: CapturedContractShape | null = null;

export function captureContractShape(input: {
  endpoint: string;
  httpStatus: number;
  success: boolean;
  body: unknown;
  notes?: string[];
}): CapturedContractShape {
  const record: CapturedContractShape = {
    capturedAt: new Date().toISOString(),
    endpoint: input.endpoint,
    httpStatus: input.httpStatus,
    success: input.success,
    shape: inventoryResponseShape(input.body),
    notes: input.notes,
  };
  latestCapture = record;
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    console.info('[driver-api-contract]', {
      endpoint: record.endpoint,
      httpStatus: record.httpStatus,
      success: record.success,
      shape: record.shape,
      notes: record.notes ?? null,
    });
  }
  return record;
}

export function getLatestContractCapture(): CapturedContractShape | null {
  return latestCapture;
}
