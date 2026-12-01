/**
 * Registration + document upload clients.
 * Request bodies use only candidate fields from proposed docs / live validation —
 * never invent success.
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
import { normalizeRegistrationNumber } from '@/registration/vehicleDocumentState';

export type RegistrationDraftPayload = {
  firstName: string;
  middleName: string;
  lastName: string;
  gender: 'male' | 'female';
  /** ISO date YYYY-MM-DD when collected; omitted from body when empty. */
  dateOfBirth: string;
  houseNumber: string;
  buildingName: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
  vehicleType: string;
  vehicleRegistrationNumber: string;
};

/** Prefer the first non-empty trimmed string. Empty string must not mask a later value. */
export function firstNonEmptyString(
  ...values: (string | null | undefined)[]
): string {
  for (const value of values) {
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }
  return '';
}

/**
 * Merge vehicle fields from the documents snapshot and persisted draft.
 * Snapshot defaults `registrationNumber` to `''`, so `??` incorrectly drops draft VRN
 * while `vehicleType: null` correctly falls back — matching live logs with VehicleType
 * present and VehicleRegistrationNumber absent.
 */
export function mergeRegistrationVehicleFields(input: {
  snapshotVehicleType?: string | null;
  snapshotRegistrationNumber?: string | null;
  draftVehicleType?: string | null;
  draftRegistrationNumber?: string | null;
}): { vehicleType: string; vehicleRegistrationNumber: string } {
  return {
    vehicleType: firstNonEmptyString(input.snapshotVehicleType, input.draftVehicleType),
    vehicleRegistrationNumber: firstNonEmptyString(
      input.snapshotRegistrationNumber,
      input.draftRegistrationNumber,
    ),
  };
}

/** Map app vehicle ids to proposed API vehicleType strings (Postman uses `bike`). */
export function mapVehicleTypeForApi(vehicleType: string): string | undefined {
  const raw = vehicleType.trim().toLowerCase();
  if (!raw) return undefined;
  if (raw === 'motorcycle' || raw === 'bike') return 'bike';
  if (raw === 'scooter') return 'scooter';
  if (raw === 'electric_scooter' || raw === 'electric-scooter') return 'electric_scooter';
  if (raw === 'bicycle' || raw === 'cycle') return 'bicycle';
  return raw;
}

/**
 * Live-aligned registration JSON (not the unverified Postman camelCase nest).
 *
 * Evidence:
 * - GET /me driver fields are PascalCase (`FullName`, `VehicleType`, `VehicleRegistrationNumber`)
 * - Same host customer registration uses PascalCase flat fields (`DOB`, `Address`, `City`, `State`, `Pincode`)
 * - Live POST with nested camelCase `{ fullName, address:{line1…} }` returned 400 BAD_REQUEST
 *   "Required registration fields are missing."
 */
export function buildRegistrationCandidateBody(
  draft: RegistrationDraftPayload,
): Record<string, unknown> {
  const fullName = [draft.firstName, draft.middleName, draft.lastName]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(' ');
  const addressLine = [draft.houseNumber, draft.buildingName, draft.landmark]
    .map((p) => p.trim())
    .filter(Boolean)
    .join(', ');
  const dob = draft.dateOfBirth.trim();
  const vehicleType = mapVehicleTypeForApi(draft.vehicleType);
  const reg = normalizeRegistrationNumber(draft.vehicleRegistrationNumber);

  const body: Record<string, unknown> = {
    FullName: fullName,
    Gender: draft.gender,
    Address: addressLine,
    City: draft.city.trim(),
    State: draft.state.trim(),
    Pincode: draft.pincode.trim(),
  };

  if (dob) body.DOB = dob;
  if (vehicleType) body.VehicleType = vehicleType;
  if (reg) body.VehicleRegistrationNumber = reg;

  return body;
}

/** Redact string values but keep keys/types for Metro request inspection. */
export function redactRegistrationPayloadForLog(
  body: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(body)) {
    if (typeof value === 'string') {
      out[key] = value.length === 0 ? '' : `[string len=${value.length}]`;
    } else if (value == null) {
      out[key] = value;
    } else {
      out[key] = { kind: typeof value };
    }
  }
  return out;
}

/** Client-side completeness check before live POST (does not invent success). */
export function getRegistrationPayloadGaps(draft: RegistrationDraftPayload): string[] {
  const gaps: string[] = [];
  if (!draft.firstName.trim()) gaps.push('first name');
  if (!draft.lastName.trim()) gaps.push('last name');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.dateOfBirth.trim())) gaps.push('date of birth (YYYY-MM-DD)');
  if (!draft.houseNumber.trim() && !draft.buildingName.trim()) gaps.push('house / building');
  if (!draft.city.trim()) gaps.push('city');
  if (!draft.state.trim()) gaps.push('state');
  if (!/^\d{6}$/.test(draft.pincode.trim())) gaps.push('pincode');
  const vehicleType = mapVehicleTypeForApi(draft.vehicleType);
  if (!vehicleType) gaps.push('vehicle type');
  else if (vehicleType !== 'bicycle' && !draft.vehicleRegistrationNumber.trim()) {
    gaps.push('vehicle registration number');
  }
  return gaps;
}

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

/** POST /api/driver/v1/registration — authenticated. */
export async function submitDriverRegistration(
  draft: RegistrationDraftPayload,
  options?: { signal?: AbortSignal },
): Promise<DriverAuthCallResult<Record<string, unknown>>> {
  const body = buildRegistrationCandidateBody(draft);
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    console.info('[driver-api-request]', {
      endpointId: 'registration.submit',
      contentType: 'application/json',
      body: redactRegistrationPayloadForLog(body),
    });
  }
  const result = await driverHttpRequest({
    method: 'POST',
    path: resolveDriverEndpointPath('registration.submit'),
    body,
    authenticated: true,
    endpointId: 'registration.submit',
    signal: options?.signal,
  });
  return mapResult<Record<string, unknown>>(result);
}

/**
 * POST /api/driver/v1/registration/documents — multipart candidate.
 * Field names follow proposed Postman (`documentType`, `file`) until live Success confirms.
 */
export async function uploadDriverRegistrationDocument(input: {
  documentType: string;
  fileUri: string;
  fileName: string;
  mimeType: string;
  signal?: AbortSignal;
}): Promise<DriverAuthCallResult<unknown>> {
  const form = new FormData();
  form.append('documentType', input.documentType);
  const mimeType = input.mimeType || 'application/octet-stream';
  // Web needs a real Blob; RN multipart accepts the { uri, name, type } shape.
  const useWebBlob =
    typeof document !== 'undefined' ||
    /^https?:\/\//i.test(input.fileUri) ||
    /^blob:/i.test(input.fileUri) ||
    /^data:/i.test(input.fileUri);
  if (useWebBlob) {
    const response = await fetch(input.fileUri);
    const blob = await response.blob();
    form.append('file', blob, input.fileName);
  } else {
    form.append('file', {
      uri: input.fileUri,
      name: input.fileName,
      type: mimeType,
    } as unknown as Blob);
  }

  const result = await driverHttpRequest({
    method: 'POST',
    path: resolveDriverEndpointPath('registration.documents'),
    body: form,
    authenticated: true,
    endpointId: 'registration.documents',
    signal: input.signal,
  });
  return mapResult(result);
}
