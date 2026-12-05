/**
 * PDF reading for registration uploads.
 * Uses expo-document-picker cache file:// + expo-file-system/legacy only.
 * Does not use fetch/XHR (unsupported for content:// on Android).
 */

import { Platform } from 'react-native';

import { dumpFsError, type FsErrorDump } from '@/registration/androidLocalFileBytes';

export type PdfReadResult =
  | {
      ok: true;
      base64: string;
      byteLength: number;
      method: 'legacy-fs-base64' | 'legacy-fs-base64-after-copy';
    }
  | {
      ok: false;
      message: string;
      expoGoLimitation?: string;
      attempts: FsErrorDump[];
    };

function joinUri(base: string, name: string): string {
  const root = base.endsWith('/') ? base : `${base}/`;
  return `${root}${name.replace(/^\/+/, '')}`;
}

/**
 * Read a PDF URI produced by DocumentPicker with copyToCacheDirectory:true.
 * Inspects getInfoAsync, then reads Base64 via legacy FileSystem only.
 */
export async function readPdfDocumentAsBase64(uri: string): Promise<PdfReadResult> {
  const trimmed = uri.trim();
  const attempts: FsErrorDump[] = [];
  const scheme = trimmed.split(':')[0] ?? 'unknown';

  if (!trimmed) {
    return { ok: false, message: 'Empty PDF URI.', attempts };
  }

  if (/^content:/i.test(trimmed)) {
    return {
      ok: false,
      message:
        'PDF content:// URIs cannot be read in this Expo Go build. Use a development build, or upload a JPG/PNG photo instead.',
      expoGoLimitation:
        'Expo Go + DocumentPicker content:// is not readable via expo-file-system on Android. Prefer a custom development build with verified native file access, or capture the document as an image.',
      attempts,
    };
  }

  try {
    const Legacy = await import('expo-file-system/legacy');
    const encoding =
      Legacy.EncodingType?.Base64 ??
      ('base64' as unknown as (typeof Legacy.EncodingType)['Base64']);

    let info;
    try {
      info = await Legacy.getInfoAsync(trimmed);
    } catch (error) {
      attempts.push(dumpFsError(error));
      return {
        ok: false,
        message: 'Could not inspect the selected PDF on this device.',
        attempts,
      };
    }

    if (typeof __DEV__ !== 'undefined' && __DEV__) {
      console.info('[driver-doc-pdf]', {
        phase: 'cache-uri-probe',
        platform: Platform.OS,
        uriScheme: scheme,
        exists: info.exists,
        size: typeof info.size === 'number' ? info.size : null,
        isDirectory: 'isDirectory' in info ? info.isDirectory : null,
        // Log path shape only — never file contents.
        pathHint: trimmed.replace(/[^/]+$/, '…'),
      });
    }

    if (!info.exists) {
      return {
        ok: false,
        message: 'The selected PDF is no longer available. Please select it again.',
        attempts,
      };
    }

    // Direct Base64 read of DocumentPicker cache file:// URI.
    try {
      const base64 = await Legacy.readAsStringAsync(trimmed, { encoding });
      const cleaned = (base64 ?? '').replace(/\s/g, '');
      if (cleaned.length >= 8) {
        return {
          ok: true,
          base64: cleaned,
          byteLength: typeof info.size === 'number' ? info.size : Math.floor((cleaned.length * 3) / 4),
          method: 'legacy-fs-base64',
        };
      }
      attempts.push(
        dumpFsError(new Error('legacy readAsStringAsync returned empty Base64 for PDF cache URI')),
      );
    } catch (error) {
      attempts.push(dumpFsError(error));
    }

    // Copy into app documentDirectory then read (sometimes succeeds when cache path fails).
    const root = Legacy.documentDirectory ?? Legacy.cacheDirectory;
    if (root) {
      const dest = joinUri(root, `registration-docs/pdf-${Date.now()}.pdf`);
      try {
        const dir = joinUri(root, 'registration-docs');
        const dirInfo = await Legacy.getInfoAsync(dir);
        if (!dirInfo.exists) {
          await Legacy.makeDirectoryAsync(dir, { intermediates: true });
        }
        await Legacy.copyAsync({ from: trimmed, to: dest });
        const copied = await Legacy.getInfoAsync(dest);
        if (copied.exists) {
          const base64 = await Legacy.readAsStringAsync(dest, { encoding });
          const cleaned = (base64 ?? '').replace(/\s/g, '');
          if (cleaned.length >= 8) {
            return {
              ok: true,
              base64: cleaned,
              byteLength:
                typeof copied.size === 'number'
                  ? copied.size
                  : Math.floor((cleaned.length * 3) / 4),
              method: 'legacy-fs-base64-after-copy',
            };
          }
        }
      } catch (error) {
        attempts.push(dumpFsError(error));
      }
    }

    const last = attempts[attempts.length - 1];
    const expoGoLimitation =
      Platform.OS === 'android'
        ? 'Expo Go often cannot Base64-read DocumentPicker PDF cache files via ExponentFileSystem. A development build (EAS) with the same expo-document-picker + expo-file-system versions is required for reliable PDF uploads on Android.'
        : undefined;

    return {
      ok: false,
      message:
        'Could not read this PDF in Expo Go. Use Gallery or Camera (JPG/PNG) instead, or install a development build for PDF uploads.',
      expoGoLimitation:
        expoGoLimitation ??
        'Confirmed on Android Expo Go: DocumentPicker copyToCacheDirectory file:// exists with size, but ExponentFileSystem.readAsStringAsync/copyAsync throw IOException (location isn\'t readable). Reliable PDF Base64 requires an EAS development build.',
      attempts,
    };
  } catch (error) {
    attempts.push(dumpFsError(error));
    return {
      ok: false,
      message: 'Could not read the selected PDF on this device.',
      attempts,
    };
  }
}
