import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';

import type { DocumentSlotId } from '@/constants/vehicleDocuments';
import type { LocalDocumentFile } from '@/registration/vehicleDocumentState';
import { readPdfDocumentAsBase64 } from '@/registration/pdfDocumentReader';

export type PickSource = 'gallery' | 'camera' | 'pdf';

type PickOptions = {
  accept: 'image' | 'image_or_pdf';
  slotId?: DocumentSlotId;
  /** Gallery / Camera for images; PDF for document files. */
  source: PickSource;
};

type PickResult =
  | { ok: true; file: LocalDocumentFile }
  | { ok: false; cancelled?: boolean; message?: string };

function logPick(phase: string, payload: Record<string, unknown>): void {
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    // Never log Base64 contents.
    console.info('[driver-doc-pick]', { phase, ...payload });
  }
}

function ensureExtension(name: string, mimeType: string): string {
  if (/\.[a-z0-9]{2,5}$/i.test(name)) return name;
  if (mimeType.includes('pdf')) return `${name}.pdf`;
  if (mimeType.includes('png')) return `${name}.png`;
  if (mimeType.includes('webp')) return `${name}.webp`;
  return `${name}.jpg`;
}

function imageMimeTypeFromBase64(base64: string): 'image/jpeg' | 'image/png' | null {
  if (base64.startsWith('/9j/')) return 'image/jpeg';
  if (base64.startsWith('iVBORw0KGgo')) return 'image/png';
  return null;
}

function withImageExtension(fileName: string, mimeType: 'image/jpeg' | 'image/png'): string {
  const baseName = fileName.trim().replace(/\.[^.]*$/, '') || 'profile-photo';
  return `${baseName}.${mimeType === 'image/png' ? 'png' : 'jpg'}`;
}

async function convertProfileImageToJpeg(uri: string): Promise<string | null> {
  if (!uri) return null;
  let convertedUri: string | null = null;
  try {
    const ImageManipulator = await import('expo-image-manipulator');
    const context = ImageManipulator.ImageManipulator.manipulate(uri, {
      maxWidth: 2048,
      maxHeight: 2048,
    });
    const rendered = await context.renderAsync();
    const converted = await rendered.saveAsync({
      format: ImageManipulator.SaveFormat.JPEG,
      compress: 0.88,
      base64: true,
    });
    convertedUri = converted.uri;
    return converted.base64?.replace(/\s/g, '') ?? null;
  } catch {
    return null;
  } finally {
    if (convertedUri && /^blob:/i.test(convertedUri) && typeof URL !== 'undefined') {
      URL.revokeObjectURL(convertedUri);
    } else if (convertedUri && /^file:/i.test(convertedUri)) {
      try {
        const FileSystem = await import('expo-file-system/legacy');
        await FileSystem.deleteAsync(convertedUri, { idempotent: true });
      } catch {
        // Best-effort cleanup of the picker conversion output.
      }
    }
  }
}

function buildLocalFile(
  name: string,
  mimeType: string,
  uri: string,
  sizeBytes: number | undefined,
  uploadBase64: string,
): LocalDocumentFile {
  return {
    name,
    uri,
    mimeType,
    sizeBytes,
    status: 'local_selected',
    selectedAt: new Date().toISOString(),
    needsReselection: false,
    uploadBase64,
  };
}

function imagePickerDiagnostics(): Record<string, unknown> {
  return {
    hasLaunchLibrary: typeof ImagePicker.launchImageLibraryAsync === 'function',
    hasLaunchCamera: typeof ImagePicker.launchCameraAsync === 'function',
    hasRequestLibrary:
      typeof ImagePicker.requestMediaLibraryPermissionsAsync === 'function',
    hasRequestCamera: typeof ImagePicker.requestCameraPermissionsAsync === 'function',
    hasGetLibrary: typeof ImagePicker.getMediaLibraryPermissionsAsync === 'function',
    hasGetCamera: typeof ImagePicker.getCameraPermissionsAsync === 'function',
    mediaTypeOptionsImages: ImagePicker.MediaTypeOptions?.Images ?? null,
  };
}

async function ensureMediaPermissions(source: 'gallery' | 'camera'): Promise<
  | { ok: true }
  | { ok: false; message: string }
> {
  try {
    if (source === 'camera') {
      if (typeof ImagePicker.requestCameraPermissionsAsync !== 'function') {
        return {
          ok: false,
          message:
            'Camera picker is unavailable in this Expo Go build. Update Expo Go for SDK 58 or use a development build.',
        };
      }
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        return {
          ok: false,
          message: 'Camera permission is required to capture this document.',
        };
      }
      return { ok: true };
    }

    if (typeof ImagePicker.requestMediaLibraryPermissionsAsync !== 'function') {
      return {
        ok: false,
        message:
          'Gallery picker is unavailable in this Expo Go build. Update Expo Go for SDK 58 or use a development build.',
      };
    }
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      return {
        ok: false,
        message: 'Photo library permission is required to select this document.',
      };
    }
    return { ok: true };
  } catch (error) {
    logPick('permission-error', {
      source,
      diagnostics: imagePickerDiagnostics(),
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    return {
      ok: false,
      message:
        error instanceof Error
          ? `Could not request media permission (${error.message}).`
          : 'Could not request media permission.',
    };
  }
}

/**
 * Images via expo-image-picker with base64:true.
 * Base64 comes from the picker asset — never re-read content://.
 */
async function pickImageWithBase64(
  source: 'gallery' | 'camera',
  slotId?: DocumentSlotId,
): Promise<PickResult> {
  const permission = await ensureMediaPermissions(source);
  if (!permission.ok) {
    logPick('permission-denied', { slotId: slotId ?? null, source, message: permission.message });
    return { ok: false, message: permission.message };
  }

  const launch =
    source === 'camera'
      ? ImagePicker.launchCameraAsync
      : ImagePicker.launchImageLibraryAsync;

  if (typeof launch !== 'function') {
    logPick('image-picker-unavailable', {
      slotId: slotId ?? null,
      source,
      diagnostics: imagePickerDiagnostics(),
    });
    return {
      ok: false,
      message:
        'expo-image-picker native module is unavailable. Update Expo Go to the SDK 58 build, or create a development build (`eas build --profile development`).',
    };
  }

  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    allowsEditing: false,
    quality: 0.85,
    base64: true,
    exif: false,
  };

  let result: ImagePicker.ImagePickerResult;
  try {
    result = await launch(options);
  } catch (error) {
    logPick('image-picker-launch-error', {
      slotId: slotId ?? null,
      source,
      diagnostics: imagePickerDiagnostics(),
      errorName: error instanceof Error ? error.name : null,
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    return {
      ok: false,
      message:
        error instanceof Error
          ? `Could not open ${source} (${error.message}).`
          : `Could not open ${source}.`,
    };
  }

  if (result.canceled || !result.assets?.[0]) {
    logPick('cancelled', { slotId: slotId ?? null, source });
    return { ok: false, cancelled: true };
  }

  const asset = result.assets[0];
  let rawBase64 = (asset.base64 ?? '').replace(/\s/g, '');
  if (!rawBase64 || rawBase64.length < 8) {
    logPick('image-base64-missing', {
      slotId: slotId ?? null,
      source,
      uriScheme: asset.uri?.split(':')[0] ?? 'none',
      hasUri: Boolean(asset.uri),
      base64Chars: rawBase64.length,
    });
    return {
      ok: false,
      message:
        'The image picker did not return Base64 data. Update Expo Go or use a development build.',
    };
  }

  let mimeType =
    asset.mimeType ||
    (asset.uri?.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg');
  let name = ensureExtension(
    asset.fileName || `${slotId ?? 'photo'}-${Date.now()}.jpg`,
    mimeType,
  );
  if (slotId === 'profile_photo') {
    const detectedMimeType = imageMimeTypeFromBase64(rawBase64);
    const declaredMimeType = mimeType.toLowerCase() === 'image/jpg' ? 'image/jpeg' : mimeType.toLowerCase();
    const extensionMimeType = /\.png$/i.test(name)
      ? 'image/png'
      : /\.(jpe?g)$/i.test(name)
        ? 'image/jpeg'
        : null;
    if (!detectedMimeType || detectedMimeType !== declaredMimeType || detectedMimeType !== extensionMimeType) {
      const converted = await convertProfileImageToJpeg(asset.uri);
      if (!converted || imageMimeTypeFromBase64(converted) !== 'image/jpeg') {
        return {
          ok: false,
          message: 'This image format could not be converted. Choose a JPG, JPEG, or PNG profile picture.',
        };
      }
      rawBase64 = converted;
      mimeType = 'image/jpeg';
      name = withImageExtension(asset.fileName || `${slotId}-${Date.now()}`, 'image/jpeg');
    } else {
      mimeType = detectedMimeType;
      name = withImageExtension(name, detectedMimeType);
    }
  }
  // Opaque URI only — Base64 stays in memory (uploadBase64), never embedded in the URI.
  const stableUri = `local://image/${encodeURIComponent(name)}`;
  const sizeBytes = Math.max(
    0,
    Math.floor((rawBase64.length * 3) / 4) -
      (rawBase64.endsWith('==') ? 2 : rawBase64.endsWith('=') ? 1 : 0),
  );

  if (slotId === 'profile_photo' && sizeBytes > 5 * 1024 * 1024) {
    return { ok: false, message: 'Profile pictures must be 5 MB or smaller. Choose another image.' };
  }

  logPick('image-base64-ok', {
    slotId: slotId ?? null,
    source,
    platform: Platform.OS,
    mimeType,
    sizeBytes,
    base64Chars: rawBase64.length,
    pickerUriScheme: asset.uri?.split(':')[0] ?? 'none',
  });

  return {
    ok: true,
    file: buildLocalFile(name, mimeType, stableUri, sizeBytes, rawBase64),
  };
}

async function pickPdfDocument(slotId?: DocumentSlotId): Promise<PickResult> {
  const DocumentPicker = await import('expo-document-picker');
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/pdf'],
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (result.canceled || !result.assets?.[0]) {
    logPick('cancelled', { slotId: slotId ?? null, source: 'pdf' });
    return { ok: false, cancelled: true };
  }

  const asset = result.assets[0];
  const uri = asset.uri?.trim() ?? '';
  if (!uri) {
    return { ok: false, message: 'Could not access the selected PDF.' };
  }

  logPick('pdf-picked', {
    slotId: slotId ?? null,
    platform: Platform.OS,
    uriScheme: uri.split(':')[0] ?? 'none',
    sizeBytes: asset.size ?? null,
    copyToCacheDirectory: true,
  });

  const encoded = await readPdfDocumentAsBase64(uri);
  if (!encoded.ok) {
    logPick('pdf-read-failed', {
      slotId: slotId ?? null,
      message: encoded.message,
      limitation: encoded.expoGoLimitation ?? null,
      uriScheme: uri.split(':')[0] ?? 'none',
      // Full native attempts (no file bytes).
      attempts: encoded.attempts ?? [],
    });
    return {
      ok: false,
      message:
        encoded.expoGoLimitation != null
          ? 'PDF upload is not supported in Expo Go on this device. Use Gallery or Camera (JPG/PNG), or install a development build for PDF support.'
          : encoded.message,
    };
  }

  const name = ensureExtension(asset.name || `${slotId ?? 'document'}.pdf`, 'application/pdf');
  logPick('pdf-base64-ok', {
    slotId: slotId ?? null,
    sizeBytes: encoded.byteLength,
    base64Chars: encoded.base64.length,
    method: encoded.method,
  });

  return {
    ok: true,
    file: buildLocalFile(
      name,
      'application/pdf',
      `local://pdf/${name}`,
      encoded.byteLength,
      encoded.base64,
    ),
  };
}

/**
 * Pick registration documents.
 * Images: expo-image-picker (gallery/camera) + base64:true from the picker result.
 * PDFs: document-picker + FileSystem (often blocked in Expo Go — see limitation message).
 */
export async function pickDocumentFile(options: PickOptions): Promise<PickResult> {
  try {
    const allowPdf = options.accept === 'image_or_pdf';
    const source = options.source;

    if (source === 'pdf') {
      if (!allowPdf) {
        return { ok: false, message: 'This field accepts images only.' };
      }
      return await pickPdfDocument(options.slotId);
    }

    return await pickImageWithBase64(source, options.slotId);
  } catch (error) {
    const message =
      error instanceof Error
        ? `Could not open the file picker (${error.message}).`
        : 'Could not open the file picker. Please try again.';
    logPick('picker-error', {
      slotId: options.slotId ?? null,
      message,
      errorName: error instanceof Error ? error.name : null,
      errorMessage: error instanceof Error ? error.message : String(error),
      diagnostics: imagePickerDiagnostics(),
    });
    return { ok: false, message };
  }
}
