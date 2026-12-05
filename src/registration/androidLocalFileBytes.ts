/**
 * Shared FS error dump + Base64 helpers.
 * Does not use fetch/XHR for content:// (unsupported on Android RN).
 */

export type FsErrorDump = {
  name: string | null;
  message: string;
  stack: string[];
  causeMessage: string | null;
  stringified: string;
};

export type UriBase64Result =
  | {
      ok: true;
      base64: string;
      byteLength: number;
      method: 'data-uri' | 'legacy-fs-base64' | 'cached';
    }
  | { ok: false; message: string; attempts: FsErrorDump[] };

/** Full native exception dump — do not truncate the underlying cause. */
export function dumpFsError(error: unknown): FsErrorDump {
  if (error instanceof Error) {
    const cause =
      error.cause instanceof Error
        ? error.cause.message
        : error.cause != null
          ? String(error.cause)
          : null;
    return {
      name: error.name || null,
      message: error.message || '',
      stack: (error.stack ?? '')
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(0, 12),
      causeMessage: cause,
      stringified: (() => {
        try {
          return JSON.stringify(error, Object.getOwnPropertyNames(error));
        } catch {
          return String(error);
        }
      })(),
    };
  }
  return {
    name: null,
    message: typeof error === 'string' ? error : 'Unknown file error',
    stack: [],
    causeMessage: null,
    stringified: String(error),
  };
}

/**
 * Read Base64 from data: URIs or file:// via legacy FileSystem only.
 * content:// is rejected — callers must supply picker Base64 (images) or PDF reader.
 */
export async function readLocalUriAsBase64(uri: string): Promise<UriBase64Result> {
  const trimmed = uri.trim();
  if (!trimmed) {
    return { ok: false, message: 'Empty file URI', attempts: [] };
  }

  if (/^data:[^;]+;base64,/i.test(trimmed)) {
    const raw = trimmed.replace(/^data:[^;]+;base64,/i, '').replace(/\s/g, '');
    if (!raw) return { ok: false, message: 'Empty data-URI Base64', attempts: [] };
    return {
      ok: true,
      base64: raw,
      byteLength: Math.floor((raw.length * 3) / 4),
      method: 'data-uri',
    };
  }

  if (/^content:/i.test(trimmed)) {
    return {
      ok: false,
      message:
        'content:// URIs cannot be Base64-read on Android. Use image picker Base64 or a development build for PDFs.',
      attempts: [],
    };
  }

  if (/^blob:/i.test(trimmed) || /^https?:\/\//i.test(trimmed)) {
    // Web-only path via fetch (blob/http). Not used for Android content://.
    try {
      const response = await fetch(trimmed);
      if (!response.ok) {
        return {
          ok: false,
          message: `fetch status ${response.status}`,
          attempts: [],
        };
      }
      const buffer = await response.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      const NodeBuffer = (
        globalThis as { Buffer?: { from(data: Uint8Array): { toString(enc: string): string } } }
      ).Buffer;
      let base64: string;
      if (NodeBuffer) {
        base64 = NodeBuffer.from(bytes).toString('base64');
      } else {
        let binary = '';
        for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]!);
        if (typeof btoa !== 'function') {
          return { ok: false, message: 'btoa unavailable', attempts: [] };
        }
        base64 = btoa(binary);
      }
      return {
        ok: true,
        base64,
        byteLength: bytes.byteLength,
        method: 'data-uri',
      };
    } catch (error) {
      return { ok: false, message: dumpFsError(error).message, attempts: [dumpFsError(error)] };
    }
  }

  if (!/^file:/i.test(trimmed) && !trimmed.startsWith('/')) {
    return {
      ok: false,
      message: `Unsupported URI scheme for Base64 read: ${trimmed.split(':')[0] ?? 'unknown'}`,
      attempts: [],
    };
  }

  const attempts: FsErrorDump[] = [];
  try {
    const Legacy = await import('expo-file-system/legacy');
    const encoding =
      Legacy.EncodingType?.Base64 ??
      ('base64' as unknown as (typeof Legacy.EncodingType)['Base64']);
    const base64 = await Legacy.readAsStringAsync(trimmed, { encoding });
    const cleaned = (base64 ?? '').replace(/\s/g, '');
    if (!cleaned) {
      return {
        ok: false,
        message: 'legacy readAsStringAsync returned empty Base64',
        attempts,
      };
    }
    return {
      ok: true,
      base64: cleaned,
      byteLength: Math.floor((cleaned.length * 3) / 4),
      method: 'legacy-fs-base64',
    };
  } catch (error) {
    attempts.push(dumpFsError(error));
    return {
      ok: false,
      message: attempts[0]?.causeMessage || attempts[0]?.message || 'FileSystem Base64 read failed',
      attempts,
    };
  }
}

export async function probeLocalUriAccess(uri: string): Promise<{
  uriScheme: string;
  getInfo: { exists: boolean | null; size: number | null; error: FsErrorDump | null };
  base64: UriBase64Result;
}> {
  const uriScheme = uri.trim().split(':')[0] ?? 'unknown';
  let getInfo: { exists: boolean | null; size: number | null; error: FsErrorDump | null } = {
    exists: null,
    size: null,
    error: null,
  };
  try {
    const Legacy = await import('expo-file-system/legacy');
    const info = await Legacy.getInfoAsync(uri.trim());
    getInfo = {
      exists: info.exists,
      size: typeof info.size === 'number' ? info.size : null,
      error: null,
    };
  } catch (error) {
    getInfo = { exists: null, size: null, error: dumpFsError(error) };
  }

  const base64 = await readLocalUriAsBase64(uri);
  return { uriScheme, getInfo, base64 };
}
