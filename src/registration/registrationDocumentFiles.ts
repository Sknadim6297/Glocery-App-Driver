/**
 * App-owned registration document files + Android-safe Base64 reading.
 */

import {
  dumpFsError,
  probeLocalUriAccess,
  readLocalUriAsBase64,
} from '@/registration/androidLocalFileBytes';
import type { DocumentSlotId } from '@/constants/vehicleDocuments';
import type { LocalDocumentFile, RegistrationDocumentsSnapshot } from '@/registration/vehicleDocumentState';
import { createEmptyRegistrationDocuments } from '@/registration/vehicleDocumentState';

const SESSION_DIR_NAME = 'registration-docs';
const MANIFEST_NAME = 'manifest.json';

function isWebOrRemoteUri(uri: string): boolean {
  return /^https?:\/\//i.test(uri) || /^blob:/i.test(uri) || /^data:/i.test(uri);
}

function sanitizeFileName(fileName: string): string {
  const raw = fileName.trim() || 'document.bin';
  return raw.replace(/[^\w.\-()+ ]+/g, '_').slice(0, 120);
}

function joinUri(base: string, ...parts: string[]): string {
  const root = base.endsWith('/') ? base : `${base}/`;
  return `${root}${parts.map((p) => p.replace(/^\/+|\/+$/g, '')).join('/')}`;
}

function logDocFs(phase: string, payload: Record<string, unknown>): void {
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    console.info('[driver-doc-fs]', { phase, ...payload });
  }
}

async function resolveSessionDirUri(): Promise<string> {
  const Legacy = await import('expo-file-system/legacy');
  const root = Legacy.documentDirectory ?? Legacy.cacheDirectory;
  if (!root) {
    throw new Error('No documentDirectory or cacheDirectory available');
  }
  const dir = joinUri(root, SESSION_DIR_NAME);
  const info = await Legacy.getInfoAsync(dir);
  if (!info.exists) {
    await Legacy.makeDirectoryAsync(dir, { intermediates: true });
  }
  return dir.endsWith('/') ? dir : `${dir}/`;
}

export function isRegistrationOwnedDocumentUri(uri: string): boolean {
  const trimmed = uri.trim();
  if (!trimmed || isWebOrRemoteUri(trimmed)) return false;
  return trimmed.includes(`/${SESSION_DIR_NAME}/`) || trimmed.includes(`%2F${SESSION_DIR_NAME}%2F`);
}

export async function verifyRegistrationDocumentReadable(
  uri: string,
  cachedBase64?: string | null,
): Promise<{ ok: true; sizeBytes: number } | { ok: false; reason: 'missing' | 'unreadable' }> {
  if (cachedBase64 && cachedBase64.replace(/\s/g, '').length > 0) {
    const cleaned = cachedBase64.replace(/\s/g, '');
    return { ok: true, sizeBytes: Math.floor((cleaned.length * 3) / 4) };
  }

  const trimmed = uri.trim();
  if (!trimmed || /^local:\/\//i.test(trimmed)) {
    return { ok: false, reason: 'missing' };
  }

  const encoded = await readLocalUriAsBase64(trimmed);
  if (!encoded.ok) return { ok: false, reason: 'unreadable' };
  return { ok: true, sizeBytes: encoded.byteLength };
}

export type PersistPickedResult =
  | {
      ok: true;
      uri: string;
      sizeBytes: number;
      uploadBase64: string;
      persisted: boolean;
      readMethod: string;
    }
  | { ok: false; message: string };

/**
 * Copy a picked document into the app-owned session directory when possible.
 * Persistence is best-effort: if the file is Base64-readable, selection still succeeds.
 */
export async function persistPickedRegistrationDocument(input: {
  sourceUri: string;
  fileName: string;
  slotId?: DocumentSlotId | string;
}): Promise<PersistPickedResult> {
  const sourceUri = input.sourceUri.trim();
  if (!sourceUri || /^local:\/\//i.test(sourceUri)) {
    return {
      ok: false,
      message: 'Could not access the selected file. Please try another file.',
    };
  }

  // Always probe source with Android-compatible readers first (full exception dump).
  const probe = await probeLocalUriAccess(sourceUri);
  logDocFs('source-probe', {
    slotId: input.slotId ?? null,
    uriScheme: probe.uriScheme,
    getInfoExists: probe.getInfo.exists,
    getInfoSize: probe.getInfo.size,
    getInfoError: probe.getInfo.error,
    base64Ok: probe.base64.ok,
    base64Method: probe.base64.ok ? probe.base64.method : null,
    base64Chars: probe.base64.ok ? probe.base64.base64.length : 0,
    base64Bytes: probe.base64.ok ? probe.base64.byteLength : 0,
    readAttempts: probe.base64.ok ? [] : probe.base64.attempts,
  });

  if (!probe.base64.ok) {
    return {
      ok: false,
      message:
        probe.base64.attempts[probe.base64.attempts.length - 1]?.causeMessage ||
        probe.base64.message ||
        'Could not read the selected file. Please try another file.',
    };
  }

  const sourceBase64 = probe.base64.base64;
  const sourceBytes = probe.base64.byteLength;
  const readMethod = probe.base64.method;

  if (isWebOrRemoteUri(sourceUri)) {
    return {
      ok: true,
      uri: sourceUri,
      sizeBytes: sourceBytes,
      uploadBase64: sourceBase64,
      persisted: false,
      readMethod,
    };
  }

  let sessionDir: string | null = null;
  try {
    sessionDir = await resolveSessionDirUri();
  } catch (error) {
    logDocFs('session-dir-failed', { error: dumpFsError(error) });
  }

  if (!sessionDir) {
    // Readable Base64 is enough to keep the selection.
    return {
      ok: true,
      uri: sourceUri,
      sizeBytes: sourceBytes,
      uploadBase64: sourceBase64,
      persisted: false,
      readMethod,
    };
  }

  const safeName = sanitizeFileName(input.fileName);
  const destUri = joinUri(sessionDir, `${Date.now()}-${input.slotId ?? 'doc'}-${safeName}`);
  const Legacy = await import('expo-file-system/legacy');
  const encoding =
    Legacy.EncodingType?.Base64 ??
    ('base64' as unknown as (typeof Legacy.EncodingType)['Base64']);

  // Prefer writing verified Base64 into owned storage (avoids broken DocumentPicker cache copyAsync).
  try {
    await Legacy.writeAsStringAsync(destUri, sourceBase64, { encoding });
    const copied = await Legacy.getInfoAsync(destUri);
    if (copied.exists) {
      const verifyOwned = await readLocalUriAsBase64(destUri);
      if (verifyOwned.ok && verifyOwned.base64.length > 0) {
        logDocFs('persist-ok', {
          slotId: input.slotId ?? null,
          destScheme: destUri.split(':')[0] ?? 'unknown',
          sizeBytes: typeof copied.size === 'number' ? copied.size : verifyOwned.byteLength,
          base64Chars: verifyOwned.base64.length,
          readMethod: verifyOwned.method,
        });
        return {
          ok: true,
          uri: destUri,
          sizeBytes: typeof copied.size === 'number' ? copied.size : verifyOwned.byteLength,
          uploadBase64: verifyOwned.base64,
          persisted: true,
          readMethod: verifyOwned.method,
        };
      }
      logDocFs('persist-verify-failed', {
        slotId: input.slotId ?? null,
        verify: verifyOwned,
      });
    }
  } catch (writeError) {
    logDocFs('persist-write-failed', {
      slotId: input.slotId ?? null,
      error: dumpFsError(writeError),
    });

    // Secondary: native copyAsync from source (works for some content:// URIs).
    try {
      await Legacy.copyAsync({ from: sourceUri, to: destUri });
      const copied = await Legacy.getInfoAsync(destUri);
      if (copied.exists) {
        const verifyOwned = await readLocalUriAsBase64(destUri);
        if (verifyOwned.ok) {
          return {
            ok: true,
            uri: destUri,
            sizeBytes: typeof copied.size === 'number' ? copied.size : verifyOwned.byteLength,
            uploadBase64: verifyOwned.base64,
            persisted: true,
            readMethod: verifyOwned.method,
          };
        }
      }
    } catch (copyError) {
      logDocFs('persist-copy-failed', {
        slotId: input.slotId ?? null,
        error: dumpFsError(copyError),
      });
    }
  }

  // Persistence failed, but source Base64 is verified — keep selection for upload.
  logDocFs('persist-skipped-using-source-base64', {
    slotId: input.slotId ?? null,
    sourceScheme: sourceUri.split(':')[0] ?? 'unknown',
    base64Chars: sourceBase64.length,
    byteLength: sourceBytes,
    readMethod,
  });

  return {
    ok: true,
    uri: sourceUri,
    sizeBytes: sourceBytes,
    uploadBase64: sourceBase64,
    persisted: false,
    readMethod,
  };
}

/** Read raw Base64 for multipart `file` field. */
export async function readOwnedRegistrationDocumentBase64(
  uri: string,
  cachedBase64?: string | null,
): Promise<{ ok: true; base64: string; partMode: string } | { ok: false; message: string; missing?: boolean }> {
  const cached = (cachedBase64 ?? '').replace(/\s/g, '');
  if (cached.length > 0) {
    return { ok: true, base64: cached, partMode: 'cached-base64-text' };
  }

  const trimmed = uri.trim();
  if (!trimmed) {
    return { ok: false, message: 'Document file is missing. Please select it again.', missing: true };
  }

  const encoded = await readLocalUriAsBase64(trimmed);
  if (!encoded.ok) {
    logDocFs('read-base64-failed', {
      uriScheme: trimmed.split(':')[0] ?? 'unknown',
      attempts: encoded.attempts,
      message: encoded.message,
    });
    return {
      ok: false,
      message: 'This document could not be read. Please select it again.',
      missing: true,
    };
  }

  return {
    ok: true,
    base64: encoded.base64,
    partMode: `android-safe:${encoded.method}`,
  };
}

export async function deleteOwnedRegistrationDocument(uri: string): Promise<void> {
  const trimmed = uri.trim();
  if (!trimmed || !isRegistrationOwnedDocumentUri(trimmed)) return;
  try {
    const Legacy = await import('expo-file-system/legacy');
    await Legacy.deleteAsync(trimmed, { idempotent: true });
  } catch {
    // best-effort
  }
}

export async function clearRegistrationDocumentSessionFiles(): Promise<void> {
  try {
    const sessionDir = await resolveSessionDirUri();
    const Legacy = await import('expo-file-system/legacy');
    await Legacy.deleteAsync(sessionDir, { idempotent: true });
  } catch {
    // best-effort
  }
}

export async function persistRegistrationDocumentsSnapshot(
  snapshot: RegistrationDocumentsSnapshot,
): Promise<void> {
  try {
    const sessionDir = await resolveSessionDirUri();
    const Legacy = await import('expo-file-system/legacy');
    // Strip in-memory Base64 from persisted manifest to avoid huge JSON / SecureStore issues.
    const slim: RegistrationDocumentsSnapshot = {
      ...snapshot,
      files: Object.fromEntries(
        Object.entries(snapshot.files).map(([slotId, file]) => {
          if (!file) return [slotId, null];
          const { uploadBase64: _drop, ...rest } = file;
          return [slotId, rest];
        }),
      ) as RegistrationDocumentsSnapshot['files'],
    };
    await Legacy.writeAsStringAsync(joinUri(sessionDir, MANIFEST_NAME), JSON.stringify(slim));
  } catch {
    // best-effort
  }
}

export async function loadRegistrationDocumentsSnapshot(): Promise<RegistrationDocumentsSnapshot | null> {
  try {
    const sessionDir = await resolveSessionDirUri();
    const Legacy = await import('expo-file-system/legacy');
    const manifestUri = joinUri(sessionDir, MANIFEST_NAME);
    const info = await Legacy.getInfoAsync(manifestUri);
    if (!info.exists) return null;
    const text = await Legacy.readAsStringAsync(manifestUri);
    if (!text) return null;
    const parsed = JSON.parse(text) as RegistrationDocumentsSnapshot;
    if (!parsed || typeof parsed !== 'object' || !parsed.files) return null;

    const files: RegistrationDocumentsSnapshot['files'] = {};
    for (const [slotId, file] of Object.entries(parsed.files) as [
      DocumentSlotId,
      LocalDocumentFile | null | undefined,
    ][]) {
      if (!file) {
        files[slotId] = null;
        continue;
      }
      if (file.status === 'submitted') {
        files[slotId] = file;
        continue;
      }
      const verified = await verifyRegistrationDocumentReadable(file.uri, file.uploadBase64);
      if (!verified.ok) {
        files[slotId] = {
          ...file,
          needsReselection: true,
          status: 'local_selected',
        };
      } else {
        files[slotId] = { ...file, needsReselection: false };
      }
    }

    return {
      ...createEmptyRegistrationDocuments(),
      ...parsed,
      files,
    };
  } catch {
    return null;
  }
}
