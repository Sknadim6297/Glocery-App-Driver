/**
 * Registration + document upload clients.
 * Request bodies use only candidate fields from proposed docs / live validation —
 * never invent success.
 */

import { resolveDriverEndpointPath } from '@/api/endpoints';
import { driverHttpRequest } from '@/api/httpClient';
import {
  isDriverRegistrationSaveSuccess,
  isDriverRegistrationSubmitSuccess,
  readDriverErrorCode,
  readDriverMessage,
} from '@/api/driverEnvelope';
import type { DriverAuthCallResult } from '@/api/auth/driverAuthClient';
import type { DocumentSlotId } from '@/constants/vehicleDocuments';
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

/**
 * Map app vehicle ids to backend registration vehicleType values.
 * Confirmed sample uses Title case (`Bike`).
 */
export function mapVehicleTypeForApi(vehicleType: string): string | undefined {
  const raw = vehicleType.trim().toLowerCase();
  if (!raw) return undefined;
  if (raw === 'motorcycle' || raw === 'bike') return 'Bike';
  if (raw === 'scooter') return 'Scooter';
  if (raw === 'electric_scooter' || raw === 'electric-scooter') return 'ElectricScooter';
  if (raw === 'bicycle' || raw === 'cycle') return 'Bicycle';
  return vehicleType.trim();
}

/** Backend gender values from confirmed registration contract. */
export function mapGenderForApi(gender: RegistrationDraftPayload['gender']): string {
  return gender === 'female' ? 'Female' : 'Male';
}

export function isBicycleVehicleType(vehicleType: string | undefined): boolean {
  return (vehicleType ?? '').trim().toLowerCase() === 'bicycle';
}

export type RegistrationAction = 'save' | 'submit';

/**
 * Developer-confirmed registration JSON:
 * `{ action, fullName, dateOfBirth, gender, vehicleType, vehicleRegistrationNumber, address }`.
 * `action: "save"` → draft; `action: "submit"` → submitted (full payload required).
 */
export function buildRegistrationCandidateBody(
  draft: RegistrationDraftPayload,
  action: RegistrationAction = 'save',
): Record<string, unknown> {
  const fullName = [draft.firstName, draft.middleName, draft.lastName]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(' ');
  const line1 = [draft.houseNumber, draft.buildingName]
    .map((p) => p.trim())
    .filter(Boolean)
    .join(', ');
  const line2 = draft.landmark.trim();
  const dob = draft.dateOfBirth.trim();
  const vehicleType = mapVehicleTypeForApi(draft.vehicleType);
  const reg = normalizeRegistrationNumber(draft.vehicleRegistrationNumber);

  const body: Record<string, unknown> = {
    action,
    fullName,
    gender: mapGenderForApi(draft.gender),
    address: {
      line1,
      line2,
      city: draft.city.trim(),
      state: draft.state.trim(),
      pincode: draft.pincode.trim(),
    },
  };

  if (dob) body.dateOfBirth = dob;
  if (vehicleType) body.vehicleType = vehicleType;
  if (reg) body.vehicleRegistrationNumber = reg;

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
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      out[key] = redactRegistrationPayloadForLog(value as Record<string, unknown>);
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
  else if (!isBicycleVehicleType(vehicleType) && !draft.vehicleRegistrationNumber.trim()) {
    gaps.push('vehicle registration number');
  }
  return gaps;
}

/** POST /api/driver/v1/registration — authenticated (`save` or `submit`). */
export async function submitDriverRegistration(
  draft: RegistrationDraftPayload,
  options?: { signal?: AbortSignal; action?: RegistrationAction },
): Promise<DriverAuthCallResult<Record<string, unknown>>> {
  const action = options?.action ?? 'save';
  const body = buildRegistrationCandidateBody(draft, action);
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    console.info('[driver-api-request]', {
      endpointId: 'registration.submit',
      method: 'POST',
      path: resolveDriverEndpointPath('registration.submit'),
      contentType: 'application/json',
      action: body.action,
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
  const message = readDriverMessage(result.body);
  const errorCode = readDriverErrorCode(result.body);
  const ok =
    action === 'submit'
      ? isDriverRegistrationSubmitSuccess(result.body, result.ok)
      : isDriverRegistrationSaveSuccess(result.body, result.ok);
  const mapped: DriverAuthCallResult<Record<string, unknown>> = {
    ok,
    status: result.status,
    body: result.body,
    data: ok ? ((result.body as Record<string, unknown>) ?? null) : null,
    message:
      message ??
      (action === 'submit' && result.ok && !ok
        ? 'Registration submit did not return registrationStatus "submitted".'
        : null),
    errorCode:
      errorCode ??
      (action === 'submit' && result.ok && !ok ? 'REGISTRATION_SUBMIT_STATUS_MISMATCH' : null),
    cancelled: result.cancelled,
  };
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    console.info('[driver-api-response]', {
      endpointId: 'registration.submit',
      status: mapped.status,
      ok: mapped.ok,
      errorCode: mapped.errorCode,
      message: mapped.message,
      action,
      body: redactRegistrationPayloadForLog(
        mapped.body && typeof mapped.body === 'object'
          ? (mapped.body as Record<string, unknown>)
          : { value: String(mapped.body) },
      ),
    });
  }
  return mapped;
}

/** Upload timeout — Base64 multipart over mobile networks. */
export const REGISTRATION_DOCUMENT_UPLOAD_TIMEOUT_MS = 60_000;
export const MAX_REGISTRATION_DOCUMENT_FILES = 10;
export const MAX_REGISTRATION_DOCUMENT_FILE_BYTES = 5 * 1024 * 1024;

type RegistrationUploadFileSystem = {
  cacheDirectory?: string | null;
  documentDirectory?: string | null;
  EncodingType?: { Base64?: unknown };
  writeAsStringAsync: (
    uri: string,
    content: string,
    options: { encoding?: unknown },
  ) => Promise<void>;
  deleteAsync: (uri: string, options?: { idempotent?: boolean }) => Promise<void>;
};

let uploadFileSystemOverride: RegistrationUploadFileSystem | null = null;

export function setRegistrationUploadFileSystemForTests(
  fileSystem: RegistrationUploadFileSystem | null,
): void {
  uploadFileSystemOverride = fileSystem;
}

async function getRegistrationUploadFileSystem(): Promise<RegistrationUploadFileSystem> {
  if (uploadFileSystemOverride) return uploadFileSystemOverride;
  return (await import('expo-file-system/legacy')) as unknown as RegistrationUploadFileSystem;
}

export async function cleanupRegistrationUploadTempFiles(tempUris: string[]): Promise<void> {
  if (tempUris.length === 0) return;
  try {
    const { File } = await import('expo-file-system');
    for (const uri of tempUris) {
      try {
        const file = new File(uri);
        if (file.exists) file.delete();
      } catch {
        // Fall through to legacy delete below.
      }
    }
  } catch {
    // expo-file-system File API unavailable (e.g. Node unit tests).
  }
  try {
    const fileSystem = await getRegistrationUploadFileSystem();
    await Promise.all(
      tempUris.map((uri) => fileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined)),
    );
  } catch {
    // Best-effort cleanup; the app-owned selections are retained for retry.
  }
}

/** RN Blob rejects ArrayBuffer/Uint8Array parts — Expo File must be used instead. */
export function reactNativeBlobRejectsBinaryParts(): boolean {
  try {
    const probe = new Blob([new Uint8Array([0x00])]);
    return !(typeof probe.size === 'number' && probe.size === 1);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return /ArrayBuffer|ArrayBufferView|not supported/i.test(message);
  }
}

export function isWebUploadUri(uri: string): boolean {
  return (
    /^https?:\/\//i.test(uri) ||
    /^blob:/i.test(uri) ||
    /^data:/i.test(uri)
  );
}

export function isUnreadableLocalStubUri(uri: string): boolean {
  return /^local:\/\//i.test(uri.trim());
}

export function normalizeDocumentUploadFileName(fileName: string, mimeType: string): string {
  const raw = fileName.trim() || 'document';
  if (/\.[a-z0-9]{2,5}$/i.test(raw)) return raw.replace(/[^\w.\-()+ ]+/g, '_');
  const mime = mimeType.toLowerCase();
  const ext =
    mime.includes('png')
      ? 'png'
      : mime.includes('webp')
        ? 'webp'
        : mime.includes('pdf')
          ? 'pdf'
          : mime.includes('jpeg') || mime.includes('jpg')
            ? 'jpg'
            : 'bin';
  return `${raw.replace(/[^\w.\-()+ ]+/g, '_')}.${ext}`;
}

export function normalizeDocumentUploadMimeType(mimeType: string, fileName: string): string {
  const mime = mimeType.trim();
  if (mime) return mime;
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.pdf')) return 'application/pdf';
  return 'image/jpeg';
}

/** Strip `data:*;base64,` prefix when present. */
export function stripDataUriBase64Prefix(value: string): string {
  const trimmed = value.trim().replace(/\s/g, '');
  const match = /^data:[^;]+;base64,(.*)$/i.exec(trimmed);
  return (match?.[1] ?? trimmed).replace(/\s/g, '');
}

function base64ToUint8Array(base64: string): Uint8Array {
  const raw = stripDataUriBase64Prefix(base64);
  const NodeBuffer = (
    globalThis as { Buffer?: { from(data: string, enc: string): Uint8Array } }
  ).Buffer;
  if (NodeBuffer) {
    return Uint8Array.from(NodeBuffer.from(raw, 'base64'));
  }
  if (typeof atob !== 'function') {
    throw new Error('Base64 decoder unavailable');
  }
  const binary = atob(raw);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * Append multipart binary `file` with filename + MIME (OpenAPI format:binary).
 *
 * Expo winter fetch rejects RN `{ uri, name, type }` FormData parts
 * ("Unsupported FormDataPart implementation").
 * React Native Blob rejects ArrayBuffer/Uint8Array
 * ("Creating blobs from 'ArrayBuffer' and 'ArrayBufferView' are not supported").
 * On native, materialize bytes into an expo-file-system `File` (implements Blob /
 * exposes `bytes()`) and append that. On web/Node, append a standard Blob.
 */
async function appendRegistrationBinaryFile(
  form: FormData,
  input: {
    base64: string;
    fileName: string;
    mimeType: string;
    /** Retained for call-site compatibility / diagnostics. */
    fileUri: string;
    forceMaterialize?: boolean;
  },
): Promise<{ partMode: string; tempUri: string | null; byteLength: number }> {
  void input.forceMaterialize;
  const bytes = base64ToUint8Array(input.base64);
  if (bytes.byteLength <= 0) {
    throw new Error('Upload file is empty after Base64 decode.');
  }

  const needsExpoFile = reactNativeBlobRejectsBinaryParts();
  if (needsExpoFile) {
    try {
      const { Directory, File, Paths } = await import('expo-file-system');
      if (!Paths?.cache) {
        throw new Error('expo-file-system Paths.cache is unavailable.');
      }
      const safeName = input.fileName.replace(/[^\w.-]+/g, '_') || 'upload.bin';
      // Unique directory so multipart filename stays the original basename (contract match).
      const uploadDir = new Directory(Paths.cache, `reg-upload-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
      if (!uploadDir.exists) {
        uploadDir.create();
      }
      const file = uploadDir.createFile(safeName, input.mimeType);
      await file.write(bytes);
      if (!file.exists || !(typeof file.size === 'number' && file.size > 0)) {
        throw new Error(
          `expo-file-system File write failed (exists=${String(file.exists)}, size=${String(file.size)}).`,
        );
      }
      if (file.name !== safeName) {
        throw new Error(
          `expo-file-system File name mismatch (expected=${safeName}, actual=${file.name}).`,
        );
      }
      // Expo File implements Blob / bytes(); winter fetch convertFormDataAsync accepts it.
      form.append('file', file as unknown as Blob);
      if (typeof __DEV__ !== 'undefined' && __DEV__) {
        console.info('[driver-api-upload]', {
          phase: 'prepare-part',
          partMode: 'expo-file-blob',
          fileName: safeName,
          mimeType: input.mimeType,
          byteLength: bytes.byteLength,
          fileSize: file.size,
          fileType: file.type || null,
          sourceUriScheme: /^([a-z][a-z0-9+.-]*):/i.exec(input.fileUri)?.[1] ?? 'unknown',
        });
      }
      return { partMode: 'expo-file-blob', tempUri: file.uri, byteLength: bytes.byteLength };
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new Error(
        `FILE_PREPARATION_FAILED at expo-file-system File write/append: ${detail}`,
      );
    }
  }

  try {
    const blobBuffer = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(blobBuffer).set(bytes);
    const blob = new Blob([blobBuffer], { type: input.mimeType });
    form.append('file', blob, input.fileName);
    return { partMode: 'binary-blob', tempUri: null, byteLength: bytes.byteLength };
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`FILE_PREPARATION_FAILED at Blob construct/append: ${detail}`);
  }
}

function readUploadUnderlyingMessage(body: unknown): string | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const underlying = (body as Record<string, unknown>).underlying;
  return typeof underlying === 'string' && underlying.trim() ? underlying.trim() : null;
}

function resolveRegistrationUploadFailure(input: {
  body: unknown;
  httpStatus: number;
  networkMessage?: string | null;
  fallbackMessage: string;
  fallbackErrorCode: string;
}): { errorCode: string; message: string } {
  const backendMessage = readDriverMessage(input.body);
  const backendCode = readDriverErrorCode(input.body);
  const underlying = readUploadUnderlyingMessage(input.body);
  const networkMessage = input.networkMessage?.trim() || null;

  if (backendMessage) {
    return {
      errorCode: backendCode ?? input.fallbackErrorCode,
      message:
        input.httpStatus > 0 && input.httpStatus !== 200
          ? `${backendMessage} (HTTP ${input.httpStatus})`
          : backendMessage,
    };
  }

  if (underlying) {
    return {
      errorCode: backendCode ?? 'UPLOAD_TRANSPORT_FAILED',
      message: `Upload transport failed: ${underlying}`,
    };
  }

  if (networkMessage) {
    return {
      errorCode: backendCode ?? 'UPLOAD_TRANSPORT_FAILED',
      message: networkMessage,
    };
  }

  if (input.httpStatus > 0) {
    return {
      errorCode: backendCode ?? input.fallbackErrorCode,
      message: `${input.fallbackMessage} (HTTP ${input.httpStatus})`,
    };
  }

  return {
    errorCode: backendCode ?? input.fallbackErrorCode,
    message: input.fallbackMessage,
  };
}

export type RegistrationDocumentBatchFileInput = {
  slotId: DocumentSlotId;
  documentType: string;
  fileUri: string;
  fileName: string;
  mimeType: string;
  sizeBytes?: number;
  uploadBase64?: string | null;
};

export type RegistrationDocumentBatchReceipt = {
  totalDocuments: number;
  documents: {
    documentId: string;
    documentType: string;
    fileName: string;
    status: 'uploaded';
  }[];
};

export type RegistrationDocumentBatchError = {
  slotId?: DocumentSlotId;
  errorCode: string;
  message: string;
  needsReselection?: boolean;
};

function expectedDocumentMimeType(fileName: string): string | null {
  const extension = /\.([a-z0-9]+)$/i.exec(fileName.trim())?.[1]?.toLowerCase();
  if (extension === 'jpg' || extension === 'jpeg') return 'image/jpeg';
  if (extension === 'png') return 'image/png';
  if (extension === 'pdf') return 'application/pdf';
  return null;
}

export function validateRegistrationDocumentBatchInputs(
  files: RegistrationDocumentBatchFileInput[],
): { ok: true } | { ok: false; errors: RegistrationDocumentBatchError[] } {
  if (files.length === 0) {
    return { ok: false, errors: [{ errorCode: 'FILES_REQUIRED', message: 'Select at least one document.' }] };
  }
  if (files.length > MAX_REGISTRATION_DOCUMENT_FILES) {
    return {
      ok: false,
      errors: [{ errorCode: 'TOO_MANY_FILES', message: 'Upload no more than 10 documents at a time.' }],
    };
  }

  const errors: RegistrationDocumentBatchError[] = [];
  for (const file of files) {
    const fileName = file.fileName.trim();
    if (!file.documentType.trim()) {
      errors.push({
        slotId: file.slotId,
        errorCode: 'DOCUMENT_TYPE_UNCONFIRMED',
        message: 'The backend document type for this file has not been confirmed.',
      });
    }
    if (!fileName) {
      errors.push({
        slotId: file.slotId,
        errorCode: 'FILENAME_REQUIRED',
        message: 'The selected file has no filename. Please select it again.',
        needsReselection: true,
      });
    } else if (!expectedDocumentMimeType(fileName)) {
      errors.push({
        slotId: file.slotId,
        errorCode: 'FILE_EXTENSION_UNSUPPORTED',
        message: 'Choose a JPG, JPEG, PNG, or PDF file.',
      });
    } else {
      const expectedMimeType = expectedDocumentMimeType(fileName)!;
      const declaredMimeType = file.mimeType.trim().toLowerCase();
      if (
        declaredMimeType &&
        declaredMimeType !== 'application/octet-stream' &&
        declaredMimeType !== 'binary/octet-stream' &&
        declaredMimeType !== expectedMimeType &&
        !(declaredMimeType === 'image/jpg' && expectedMimeType === 'image/jpeg')
      ) {
        errors.push({
          slotId: file.slotId,
          errorCode: 'FILE_MIME_TYPE_MISMATCH',
          message: 'The selected file type does not match its filename. Please select the file again.',
          needsReselection: true,
        });
      }
    }
    if (
      file.sizeBytes !== undefined &&
      (!Number.isFinite(file.sizeBytes) ||
        file.sizeBytes <= 0 ||
        file.sizeBytes > MAX_REGISTRATION_DOCUMENT_FILE_BYTES)
    ) {
      errors.push({
        slotId: file.slotId,
        errorCode: file.sizeBytes > MAX_REGISTRATION_DOCUMENT_FILE_BYTES ? 'FILE_TOO_LARGE' : 'FILE_EMPTY',
        message:
          file.sizeBytes > MAX_REGISTRATION_DOCUMENT_FILE_BYTES
            ? 'Each document must be 5 MB or smaller.'
            : 'The selected file is empty or unreadable. Please select it again.',
        needsReselection: true,
      });
    }
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true };
}

export async function buildRegistrationDocumentsBatchFormData(
  files: RegistrationDocumentBatchFileInput[],
): Promise<
  | {
      ok: true;
      form: FormData;
      files: RegistrationDocumentBatchFileInput[];
      tempUris: string[];
      meta: Record<string, unknown>;
    }
  | { ok: false; errors: RegistrationDocumentBatchError[] }
> {
  const validation = validateRegistrationDocumentBatchInputs(files);
  if (!validation.ok) return validation;

  const { readOwnedRegistrationDocumentBase64 } = await import(
    '@/registration/registrationDocumentFiles'
  );
  const prepared: {
    file: RegistrationDocumentBatchFileInput;
    base64: string;
    fileName: string;
    mimeType: string;
    byteLength: number;
  }[] = [];
  const errors: RegistrationDocumentBatchError[] = [];

  for (const file of files) {
    if (!file.fileUri.trim() || isUnreadableLocalStubUri(file.fileUri) && !file.uploadBase64?.trim()) {
      errors.push({
        slotId: file.slotId,
        errorCode: 'FILE_MISSING',
        message: `Please reselect ${file.slotId.replace(/_/g, ' ')}. The selected file is no longer available.`,
        needsReselection: true,
      });
      continue;
    }

    const encoded = await readOwnedRegistrationDocumentBase64(file.fileUri, file.uploadBase64);
    if (!encoded.ok) {
      errors.push({
        slotId: file.slotId,
        errorCode: encoded.missing ? 'FILE_MISSING' : 'FILE_UNREADABLE',
        message: encoded.message,
        needsReselection: true,
      });
      continue;
    }

    let byteLength: number;
    try {
      byteLength = base64ToUint8Array(encoded.base64).byteLength;
    } catch {
      errors.push({
        slotId: file.slotId,
        errorCode: 'FILE_UNREADABLE',
        message: 'This document could not be read. Please select it again.',
        needsReselection: true,
      });
      continue;
    }
    if (byteLength <= 0 || byteLength > MAX_REGISTRATION_DOCUMENT_FILE_BYTES) {
      errors.push({
        slotId: file.slotId,
        errorCode: byteLength > MAX_REGISTRATION_DOCUMENT_FILE_BYTES ? 'FILE_TOO_LARGE' : 'FILE_EMPTY',
        message:
          byteLength > MAX_REGISTRATION_DOCUMENT_FILE_BYTES
            ? 'Each document must be 5 MB or smaller.'
            : 'The selected file is empty. Please select it again.',
        needsReselection: true,
      });
      continue;
    }

    const fileName = normalizeDocumentUploadFileName(file.fileName, expectedDocumentMimeType(file.fileName)!);
    prepared.push({
      file,
      base64: encoded.base64,
      fileName,
      mimeType: expectedDocumentMimeType(fileName)!,
      byteLength,
    });
  }

  if (errors.length > 0) return { ok: false, errors };

  const form = new FormData();
  const tempUris: string[] = [];
  const partModes: string[] = [];
  try {
    for (const item of prepared) {
      form.append('documentType', item.file.documentType);
      const binary = await appendRegistrationBinaryFile(form, {
        base64: item.base64,
        fileName: item.fileName,
        mimeType: item.mimeType,
        fileUri: item.file.fileUri,
        forceMaterialize: true,
      });
      partModes.push(binary.partMode);
      if (binary.tempUri) tempUris.push(binary.tempUri);
    }

    return {
      ok: true,
      form,
      files: prepared.map(({ file, fileName, mimeType, byteLength }) => ({
        ...file,
        fileName,
        mimeType,
        sizeBytes: byteLength,
      })),
      tempUris,
      meta: {
        transport: 'multipart/form-data',
        partMode: partModes[0] ?? 'binary-blob',
        partModes,
        contentType: 'omitted (multipart boundary by fetch)',
        fieldOrder: prepared.flatMap((item) => ['documentType', 'file']),
        totalDocuments: prepared.length,
        files: prepared.map(({ file, fileName, mimeType, byteLength }, index) => ({
          slotId: file.slotId,
          documentType: file.documentType,
          fileName,
          mimeType,
          byteLength,
          partMode: partModes[index] ?? 'binary-blob',
          readable: byteLength > 0,
        })),
      },
    };
  } catch (error) {
    await cleanupRegistrationUploadTempFiles(tempUris);
    const detail = error instanceof Error ? error.message : 'Could not prepare the documents for upload.';
    if (typeof __DEV__ !== 'undefined' && __DEV__) {
      console.info('[driver-api-upload]', {
        endpointId: 'registration.documents',
        phase: 'prepare-failed',
        errorCode: 'FILE_PREPARATION_FAILED',
        message: detail,
        totalDocuments: prepared.length,
        slots: prepared.map((item) => item.file.slotId),
      });
    }
    return {
      ok: false,
      errors: prepared.map((item) => ({
        slotId: item.file.slotId,
        errorCode: 'FILE_PREPARATION_FAILED',
        message: detail,
      })),
    };
  }
}

export function parseRegistrationDocumentBatchResponse(
  body: unknown,
  httpStatus: number,
  submittedFiles: RegistrationDocumentBatchFileInput[],
  networkMessage?: string | null,
):
  | { ok: true; receipt: RegistrationDocumentBatchReceipt }
  | { ok: false; errorCode: string; message: string } {
  if (httpStatus < 200 || httpStatus >= 300) {
    return {
      ok: false,
      ...resolveRegistrationUploadFailure({
        body,
        httpStatus,
        networkMessage,
        fallbackMessage: 'The document batch was rejected.',
        fallbackErrorCode: 'DOCUMENT_BATCH_FAILED',
      }),
    };
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, errorCode: 'UPLOAD_RESPONSE_INVALID', message: 'The server returned an invalid upload response.' };
  }

  const response = body as Record<string, unknown>;
  if (response.Status !== 'Success') {
    return {
      ok: false,
      ...resolveRegistrationUploadFailure({
        body,
        httpStatus,
        networkMessage,
        fallbackMessage: 'The server did not confirm the document batch.',
        fallbackErrorCode: 'DOCUMENT_BATCH_FAILED',
      }),
    };
  }
  if (
    response.totalDocuments !== submittedFiles.length ||
    !Array.isArray(response.documents) ||
    response.documents.length !== submittedFiles.length
  ) {
    return { ok: false, errorCode: 'UPLOAD_RESPONSE_MISMATCH', message: 'The server returned an incomplete document batch.' };
  }

  const documents: RegistrationDocumentBatchReceipt['documents'] = [];
  for (let index = 0; index < submittedFiles.length; index += 1) {
    const expected = submittedFiles[index]!;
    const document = response.documents[index];
    if (!document || typeof document !== 'object' || Array.isArray(document)) {
      return { ok: false, errorCode: 'UPLOAD_RESPONSE_MISMATCH', message: 'The server returned an invalid document entry.' };
    }
    const item = document as Record<string, unknown>;
    if (
      typeof item.documentId !== 'string' ||
      !item.documentId.trim() ||
      item.documentType !== expected.documentType ||
      item.fileName !== expected.fileName ||
      item.status !== 'uploaded'
    ) {
      return { ok: false, errorCode: 'UPLOAD_RESPONSE_MISMATCH', message: 'The server response did not match the submitted documents.' };
    }
    documents.push({
      documentId: item.documentId,
      documentType: expected.documentType,
      fileName: expected.fileName,
      status: 'uploaded',
    });
  }

  return { ok: true, receipt: { totalDocuments: documents.length, documents } };
}

export async function uploadDriverRegistrationDocuments(
  files: RegistrationDocumentBatchFileInput[],
  options?: { signal?: AbortSignal },
): Promise<
  DriverAuthCallResult<RegistrationDocumentBatchReceipt> & {
    validationErrors?: RegistrationDocumentBatchError[];
  }
> {
  const built = await buildRegistrationDocumentsBatchFormData(files);
  if (!built.ok) {
    const firstError = built.errors[0];
    return {
      ok: false,
      status: 0,
      body: null,
      data: null,
      message: firstError?.message ?? 'Document batch validation failed.',
      errorCode: firstError?.errorCode ?? 'DOCUMENT_BATCH_INVALID',
      validationErrors: built.errors,
    };
  }

  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    console.info('[driver-api-upload]', {
      endpointId: 'registration.documents',
      phase: 'request',
      ...built.meta,
      authenticated: true,
      contentType: 'omitted (multipart boundary by fetch)',
    });
  }

  try {
    const result = await driverHttpRequest({
      method: 'POST',
      path: resolveDriverEndpointPath('registration.documents'),
      body: built.form,
      authenticated: true,
      endpointId: 'registration.documents',
      signal: options?.signal,
      timeoutMs: REGISTRATION_DOCUMENT_UPLOAD_TIMEOUT_MS,
    });
    const parsed = parseRegistrationDocumentBatchResponse(
      result.body,
      result.status,
      built.files,
      result.error?.message,
    );
    if (typeof __DEV__ !== 'undefined' && __DEV__) {
      console.info('[driver-api-upload]', {
        endpointId: 'registration.documents',
        phase: 'response',
        httpStatus: result.status,
        ok: parsed.ok,
        errorCode: parsed.ok ? null : parsed.errorCode,
        message: parsed.ok ? readDriverMessage(result.body) : parsed.message,
        body: result.body,
        ...built.meta,
      });
    }
    if (!parsed.ok) {
      return {
        ok: false,
        status: result.status,
        body: result.body ?? (result.error ? { underlying: result.error.message } : null),
        data: null,
        message: parsed.message,
        errorCode: parsed.errorCode,
        cancelled: result.cancelled,
      };
    }
    return {
      ok: true,
      status: result.status,
      body: result.body,
      data: parsed.receipt,
      message: readDriverMessage(result.body),
      errorCode: null,
      cancelled: result.cancelled,
    };
  } finally {
    await cleanupRegistrationUploadTempFiles(built.tempUris);
  }
}

export type RegistrationProfilePictureInput = {
  driverId: string;
  fileUri: string;
  fileName: string;
  mimeType: string;
  sizeBytes?: number;
  needsReselection?: boolean;
  uploadBase64?: string | null;
};

export type RegistrationProfilePictureReceipt = {
  driverId: string;
  mimeType: 'image/jpeg' | 'image/png';
  status: 'updated';
};

export function detectProfilePictureMimeType(base64: string): 'image/jpeg' | 'image/png' | null {
  try {
    const bytes = base64ToUint8Array(base64);
    if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
      return 'image/jpeg';
    }
    if (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    ) {
      return 'image/png';
    }
  } catch {
    return null;
  }
  return null;
}

function profilePictureMimeFromFileName(fileName: string): 'image/jpeg' | 'image/png' | null {
  const extension = /\.([a-z0-9]+)$/i.exec(fileName.trim())?.[1]?.toLowerCase();
  if (extension === 'jpg' || extension === 'jpeg') return 'image/jpeg';
  if (extension === 'png') return 'image/png';
  return null;
}

export async function buildRegistrationProfilePictureFormData(input: RegistrationProfilePictureInput): Promise<
  | {
      ok: true;
      form: FormData;
      driverId: string;
      fileName: string;
      mimeType: 'image/jpeg' | 'image/png';
      sizeBytes: number;
      tempUri: string | null;
      partMode: string;
      meta: Record<string, unknown>;
    }
  | { ok: false; errorCode: string; message: string; needsReselection?: boolean }
> {
  const driverId = input.driverId.trim();
  if (!driverId) {
    return { ok: false, errorCode: 'DRIVER_ID_MISSING', message: 'Your driver session could not be verified. Please sign in again.' };
  }
  if (input.needsReselection) {
    return { ok: false, errorCode: 'FILE_MISSING', message: 'Please select your profile picture again.', needsReselection: true };
  }
  if (!input.fileUri.trim() || isUnreadableLocalStubUri(input.fileUri) && !input.uploadBase64?.trim()) {
    return { ok: false, errorCode: 'FILE_MISSING', message: 'Please select your profile picture again.', needsReselection: true };
  }

  const { readOwnedRegistrationDocumentBase64 } = await import(
    '@/registration/registrationDocumentFiles'
  );
  const encoded = await readOwnedRegistrationDocumentBase64(input.fileUri, input.uploadBase64);
  if (!encoded.ok) {
    return {
      ok: false,
      errorCode: encoded.missing ? 'FILE_MISSING' : 'FILE_UNREADABLE',
      message: encoded.message,
      needsReselection: true,
    };
  }

  let bytes: Uint8Array;
  try {
    bytes = base64ToUint8Array(encoded.base64);
  } catch {
    return { ok: false, errorCode: 'FILE_UNREADABLE', message: 'Could not read the selected profile picture.', needsReselection: true };
  }
  if (bytes.byteLength <= 0) {
    return { ok: false, errorCode: 'FILE_EMPTY', message: 'The selected profile picture is empty.', needsReselection: true };
  }
  if (bytes.byteLength > MAX_REGISTRATION_DOCUMENT_FILE_BYTES) {
    return { ok: false, errorCode: 'FILE_TOO_LARGE', message: 'Profile pictures must be 5 MB or smaller.' };
  }

  const detectedMimeType = detectProfilePictureMimeType(encoded.base64);
  const nameMimeType = profilePictureMimeFromFileName(input.fileName);
  const declaredMimeType = input.mimeType.trim().toLowerCase();
  const normalizedDeclaredMimeType = declaredMimeType === 'image/jpg' ? 'image/jpeg' : declaredMimeType;
  if (
    !detectedMimeType ||
    !nameMimeType ||
    nameMimeType !== detectedMimeType ||
    normalizedDeclaredMimeType !== detectedMimeType
  ) {
    return {
      ok: false,
      errorCode: 'PROFILE_IMAGE_FORMAT_INVALID',
      message: 'Choose a valid JPG, JPEG, or PNG profile picture. Re-select the image to convert it if needed.',
      needsReselection: true,
    };
  }

  const fileName = input.fileName.trim().replace(/[^\w.()+ -]+/g, '_');
  const form = new FormData();
  form.append('driverId', driverId);
  try {
    const binary = await appendRegistrationBinaryFile(form, {
      base64: encoded.base64,
      fileName,
      mimeType: detectedMimeType,
      fileUri: input.fileUri,
      forceMaterialize: true,
    });
    const meta = {
      transport: 'multipart/form-data',
      partMode: binary.partMode,
      contentType: 'omitted (multipart boundary by fetch)',
      fields: ['driverId', 'file'],
      driverId,
      fileName,
      mimeType: detectedMimeType,
      byteLength: binary.byteLength,
      readable: binary.byteLength > 0,
      tempUri: binary.tempUri,
    };
    return {
      ok: true,
      form,
      driverId,
      fileName,
      mimeType: detectedMimeType,
      sizeBytes: binary.byteLength,
      tempUri: binary.tempUri,
      partMode: binary.partMode,
      meta,
    };
  } catch (error) {
    const detail =
      error instanceof Error ? error.message : 'Could not prepare the profile picture for upload.';
    if (typeof __DEV__ !== 'undefined' && __DEV__) {
      console.info('[driver-api-upload]', {
        endpointId: 'registration.profilePicture',
        phase: 'prepare-failed',
        errorCode: 'FILE_PREPARATION_FAILED',
        message: detail,
        fileName,
        mimeType: detectedMimeType,
        byteLength: bytes.byteLength,
      });
    }
    return { ok: false, errorCode: 'FILE_PREPARATION_FAILED', message: detail };
  }
}

export function parseRegistrationProfilePictureResponse(
  body: unknown,
  httpStatus: number,
  expectedDriverId: string,
  expectedMimeType: 'image/jpeg' | 'image/png',
  networkMessage?: string | null,
): { ok: true; receipt: RegistrationProfilePictureReceipt } | { ok: false; errorCode: string; message: string } {
  if (httpStatus < 200 || httpStatus >= 300) {
    return {
      ok: false,
      ...resolveRegistrationUploadFailure({
        body,
        httpStatus,
        networkMessage,
        fallbackMessage: 'The profile picture upload was rejected.',
        fallbackErrorCode: 'PROFILE_PICTURE_UPLOAD_FAILED',
      }),
    };
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, errorCode: 'PROFILE_PICTURE_RESPONSE_INVALID', message: 'The server returned an invalid profile picture response.' };
  }
  const response = body as Record<string, unknown>;
  const profilePicture = response.ProfilePicture;
  if (
    response.Status !== 'Success' ||
    response.DriverId !== expectedDriverId ||
    !profilePicture ||
    typeof profilePicture !== 'object' ||
    Array.isArray(profilePicture) ||
    (profilePicture as Record<string, unknown>).Status !== 'updated' ||
    (profilePicture as Record<string, unknown>).ContentType !== expectedMimeType
  ) {
    return {
      ok: false,
      errorCode: 'PROFILE_PICTURE_RESPONSE_MISMATCH',
      message: 'The server response did not confirm this profile picture upload.',
    };
  }
  return {
    ok: true,
    receipt: { driverId: expectedDriverId, mimeType: expectedMimeType, status: 'updated' },
  };
}

export async function uploadDriverRegistrationProfilePicture(
  input: RegistrationProfilePictureInput,
  options?: { signal?: AbortSignal },
): Promise<DriverAuthCallResult<RegistrationProfilePictureReceipt> & {
  validationError?: { errorCode: string; message: string; needsReselection?: boolean };
}> {
  const built = await buildRegistrationProfilePictureFormData(input);
  if (!built.ok) {
    return {
      ok: false,
      status: 0,
      body: null,
      data: null,
      message: built.message,
      errorCode: built.errorCode,
      validationError: built,
    };
  }

  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    console.info('[driver-api-upload]', {
      endpointId: 'registration.profilePicture',
      phase: 'request',
      ...built.meta,
      authenticated: true,
    });
  }

  try {
    const result = await driverHttpRequest({
      method: 'POST',
      path: resolveDriverEndpointPath('registration.profilePicture'),
      body: built.form,
      authenticated: true,
      endpointId: 'registration.profilePicture',
      signal: options?.signal,
      timeoutMs: REGISTRATION_DOCUMENT_UPLOAD_TIMEOUT_MS,
    });
    const parsed = parseRegistrationProfilePictureResponse(
      result.body,
      result.status,
      built.driverId,
      built.mimeType,
      result.error?.message,
    );
    if (typeof __DEV__ !== 'undefined' && __DEV__) {
      console.info('[driver-api-upload]', {
        endpointId: 'registration.profilePicture',
        phase: 'response',
        httpStatus: result.status,
        ok: parsed.ok,
        errorCode: parsed.ok ? null : parsed.errorCode,
        message: parsed.ok ? readDriverMessage(result.body) : parsed.message,
        body: result.body,
        ...built.meta,
      });
    }
    if (!parsed.ok) {
      return {
        ok: false,
        status: result.status,
        body: result.body ?? (result.error ? { underlying: result.error.message } : null),
        data: null,
        message: parsed.message,
        errorCode: parsed.errorCode,
        cancelled: result.cancelled,
      };
    }
    return {
      ok: true,
      status: result.status,
      body: result.body,
      data: parsed.receipt,
      message: readDriverMessage(result.body),
      errorCode: null,
      cancelled: result.cancelled,
    };
  } finally {
    await cleanupRegistrationUploadTempFiles(built.tempUri ? [built.tempUri] : []);
  }
}
