import { Platform } from 'react-native';

import type { LocalDocumentFile } from '@/registration/vehicleDocumentState';

type PickOptions = {
  accept: 'image' | 'image_or_pdf';
};

type PickResult =
  | { ok: true; file: LocalDocumentFile }
  | { ok: false; cancelled?: boolean; message?: string };

function buildLocalFile(
  name: string,
  mimeType: string,
  uri: string,
  sizeBytes?: number,
): LocalDocumentFile {
  return {
    name,
    uri,
    mimeType,
    sizeBytes,
    status: 'local_selected',
    selectedAt: new Date().toISOString(),
  };
}

/**
 * Pick an image or PDF for registration documents.
 * Uses expo-document-picker when available; falls back to a local demo stub
 * if the module cannot open (e.g. restricted web environments).
 */
export async function pickDocumentFile(options: PickOptions): Promise<PickResult> {
  try {
    const DocumentPicker = await import('expo-document-picker');
    const types =
      options.accept === 'image'
        ? ['image/*']
        : ['image/*', 'application/pdf'];

    const result = await DocumentPicker.getDocumentAsync({
      type: types,
      copyToCacheDirectory: true,
      multiple: false,
    });

    if (result.canceled || !result.assets?.[0]) {
      return { ok: false, cancelled: true };
    }

    const asset = result.assets[0];
    const name = asset.name || (options.accept === 'image' ? 'photo.jpg' : 'document.pdf');
    const mimeType =
      asset.mimeType ||
      (name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');

    return {
      ok: true,
      file: buildLocalFile(name, mimeType, asset.uri, asset.size ?? undefined),
    };
  } catch {
    // Demo-safe fallback — never pretends the file was admin-verified.
    const stamp = Date.now();
    const isPdf = options.accept === 'image_or_pdf' && Platform.OS === 'web';
    const name = isPdf ? `document-${stamp}.pdf` : `photo-${stamp}.jpg`;
    const mimeType = isPdf ? 'application/pdf' : 'image/jpeg';
    return {
      ok: true,
      file: buildLocalFile(name, mimeType, `local://selected/${name}`),
    };
  }
}
