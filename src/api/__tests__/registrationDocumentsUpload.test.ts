import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';

import {
  buildRegistrationDocumentBatchPlan,
  canNavigateToRegistrationApproval,
  DOCUMENT_TYPE_BY_SLOT,
  isRegistrationDocumentBatchPersisted,
  resetRegistrationSubmitFlowStateForTests,
  submitLiveDriverRegistration,
} from '../auth/registrationSubmitFlow';
import {
  buildRegistrationDocumentsBatchFormData,
  buildRegistrationProfilePictureFormData,
  cleanupRegistrationUploadTempFiles,
  detectProfilePictureMimeType,
  isUnreadableLocalStubUri,
  isWebUploadUri,
  MAX_REGISTRATION_DOCUMENT_FILE_BYTES,
  parseRegistrationDocumentBatchResponse,
  parseRegistrationProfilePictureResponse,
  normalizeDocumentUploadFileName,
  normalizeDocumentUploadMimeType,
  reactNativeBlobRejectsBinaryParts,
  setRegistrationUploadFileSystemForTests,
  stripDataUriBase64Prefix,
  uploadDriverRegistrationDocuments,
  uploadDriverRegistrationProfilePicture,
  validateRegistrationDocumentBatchInputs,
} from '../auth/registrationClient';
import { setDriverHttpFetch } from '../httpClient';
import {
  armDriverTokenRefreshGate,
  clearDriverAuthSession,
  configureDriverAuthHeaderProvider,
} from '../auth/sessionBootstrap';
import {
  createMemorySecureKvAdapter,
  setSecureSessionStoreAdapter,
  writeSecureSessionTokens,
} from '../session/secureSessionStore';
import { clearAuthHeaderProvider } from '../session/authHeaderProvider';
import type { LocalDocumentFile } from '../../registration/vehicleDocumentState';

const RAW_PNG_B64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function aadhaarFile(slotId: 'id_front' | 'id_back', fileName: string) {
  return {
    slotId,
    documentType: 'Aadhaar',
    fileUri: `data:image/png;base64,${RAW_PNG_B64}`,
    fileName,
    mimeType: 'image/png',
    uploadBase64: RAW_PNG_B64,
  };
}

afterEach(async () => {
  resetRegistrationSubmitFlowStateForTests();
  setRegistrationUploadFileSystemForTests(null);
  setDriverHttpFetch(null);
  clearAuthHeaderProvider();
  await clearDriverAuthSession();
  setSecureSessionStoreAdapter(null);
});

describe('registration documents multipart upload', () => {
  it('builds a separate DriverId + one binary profile picture request', async () => {
    assert.equal(detectProfilePictureMimeType(RAW_PNG_B64), 'image/png');
    const built = await buildRegistrationProfilePictureFormData({
      driverId: 'DRV-SESSION-1',
      fileUri: `data:image/png;base64,${RAW_PNG_B64}`,
      fileName: 'profile.png',
      mimeType: 'image/png',
      uploadBase64: RAW_PNG_B64,
    });
    assert.equal(built.ok, true);
    if (!built.ok) return;
    const parts = Array.from(built.form.entries());
    assert.deepEqual(parts.map(([name]) => name), ['driverId', 'file']);
    assert.equal(parts[0]?.[1], 'DRV-SESSION-1');
    assert.ok(parts[1]?.[1] instanceof Blob);
    assert.equal(built.mimeType, 'image/png');
  });

  it('rejects unsupported extensions, mismatched MIME, invalid image bytes, and files over 5 MB', async () => {
    const unsupported = await buildRegistrationProfilePictureFormData({
      driverId: 'DRV-SESSION-1',
      fileUri: 'local://profile.webp',
      fileName: 'profile.webp',
      mimeType: 'image/webp',
      uploadBase64: RAW_PNG_B64,
    });
    assert.equal(unsupported.ok, false);

    const invalidBytes = await buildRegistrationProfilePictureFormData({
      driverId: 'DRV-SESSION-1',
      fileUri: 'data:image/png;base64,AAECAwQ=',
      fileName: 'profile.png',
      mimeType: 'image/png',
      uploadBase64: 'AAECAwQ=',
    });
    assert.equal(invalidBytes.ok, false);

    const tooLargeBase64 = Buffer.alloc(MAX_REGISTRATION_DOCUMENT_FILE_BYTES + 1).toString('base64');
    const tooLarge = await buildRegistrationProfilePictureFormData({
      driverId: 'DRV-SESSION-1',
      fileUri: 'local://profile.png',
      fileName: 'profile.png',
      mimeType: 'image/png',
      uploadBase64: tooLargeBase64,
    });
    assert.equal(tooLarge.ok, false);
    if (!tooLarge.ok) assert.equal(tooLarge.errorCode, 'FILE_TOO_LARGE');
  });

  it('validates profile-picture Status, DriverId, and updated status', () => {
    const body = {
      Status: 'Success',
      Message: 'Profile picture uploaded successfully.',
      DriverId: 'DRV-SESSION-1',
      ProfilePicture: { Status: 'updated', ContentType: 'image/png', UpdatedAtUtc: 'now' },
    };
    assert.equal(parseRegistrationProfilePictureResponse(body, 200, 'DRV-SESSION-1', 'image/png').ok, true);
    assert.equal(parseRegistrationProfilePictureResponse(body, 200, 'DRV-OTHER', 'image/png').ok, false);
    assert.equal(parseRegistrationProfilePictureResponse({ ...body, Status: 'Failed' }, 200, 'DRV-SESSION-1', 'image/png').ok, false);
    assert.equal(parseRegistrationProfilePictureResponse({ ...body, ProfilePicture: { ...body.ProfilePicture, Status: 'pending' } }, 200, 'DRV-SESSION-1', 'image/png').ok, false);
    assert.equal(parseRegistrationProfilePictureResponse(body, 500, 'DRV-SESSION-1', 'image/png').ok, false);
  });

  it('sends one authenticated profile-picture request with no documentType field', async () => {
    setSecureSessionStoreAdapter(createMemorySecureKvAdapter());
    await writeSecureSessionTokens({
      accessToken: 'profile-picture-access-token',
      refreshToken: 'profile-picture-refresh-token',
      accessExpiresAtMs: Date.now() + 3_600_000,
    });
    await configureDriverAuthHeaderProvider();
    await armDriverTokenRefreshGate(true);

    let requestCount = 0;
    setDriverHttpFetch(async (url, init) => {
      requestCount += 1;
      assert.equal(new URL(String(url)).pathname, '/api/driver/v1/registration/profile-picture');
      assert.equal(init?.method, 'POST');
      assert.ok(init?.body instanceof FormData);
      const headers = new Headers(init?.headers);
      assert.equal(headers.get('Authorization'), 'Bearer profile-picture-access-token');
      assert.equal(headers.get('Content-Type'), null);
      const entries = Array.from((init?.body as FormData).entries());
      assert.deepEqual(entries.map(([name]) => name), ['driverId', 'file']);
      assert.equal(entries[0]?.[1], 'DRV-CURRENT');
      assert.ok(entries[1]?.[1] instanceof Blob);
      return new Response(
        JSON.stringify({
          Status: 'Success',
          Message: 'Profile picture uploaded successfully.',
          DriverId: 'DRV-CURRENT',
          ProfilePicture: { Status: 'updated', ContentType: 'image/png', UpdatedAtUtc: 'now' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    const result = await uploadDriverRegistrationProfilePicture({
      driverId: 'DRV-CURRENT',
      fileUri: `data:image/png;base64,${RAW_PNG_B64}`,
      fileName: 'profile.png',
      mimeType: 'image/png',
      uploadBase64: RAW_PNG_B64,
    });
    assert.equal(result.ok, true);
    assert.equal(result.data?.driverId, 'DRV-CURRENT');
    assert.equal(requestCount, 1);
  });

  it('detects when React Native Blob cannot be built from binary bytes', () => {
    assert.equal(reactNativeBlobRejectsBinaryParts(), false);
  });

  it('uses Blob multipart parts for profile-picture without RN uri FormData parts', async () => {
    const written: string[] = [];
    setRegistrationUploadFileSystemForTests({
      cacheDirectory: 'file:///cache/',
      EncodingType: { Base64: 'base64' },
      writeAsStringAsync: async (uri) => {
        written.push(uri);
      },
      deleteAsync: async () => undefined,
    });
    setSecureSessionStoreAdapter(createMemorySecureKvAdapter());
    await writeSecureSessionTokens({
      accessToken: 'profile-temp-access-token',
      refreshToken: 'profile-temp-refresh-token',
      accessExpiresAtMs: Date.now() + 3_600_000,
    });
    await configureDriverAuthHeaderProvider();
    await armDriverTokenRefreshGate(true);
    setDriverHttpFetch(async (_url, init) => {
      assert.ok(init?.body instanceof FormData);
      const entries = Array.from((init?.body as FormData).entries());
      assert.deepEqual(entries.map(([name]) => name), ['driverId', 'file']);
      assert.ok(entries[1]?.[1] instanceof Blob);
      return new Response(
        JSON.stringify({
          Status: 'Success',
          DriverId: 'DRV-TEMP',
          ProfilePicture: { Status: 'updated', ContentType: 'image/png' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    const built = await buildRegistrationProfilePictureFormData({
      driverId: 'DRV-TEMP',
      fileUri: 'local://profile/profile.png',
      fileName: 'profile.png',
      mimeType: 'image/png',
      uploadBase64: RAW_PNG_B64,
    });
    assert.equal(built.ok, true);
    if (!built.ok) return;
    assert.equal(built.partMode, 'binary-blob');
    assert.equal(built.tempUri, null);
    assert.equal(written.length, 0);

    const result = await uploadDriverRegistrationProfilePicture({
      driverId: 'DRV-TEMP',
      fileUri: 'local://profile/profile.png',
      fileName: 'profile.png',
      mimeType: 'image/png',
      uploadBase64: RAW_PNG_B64,
    });
    assert.equal(result.ok, true);
    assert.equal(written.length, 0);
  });

  it('surfaces transport failures instead of a generic profile-picture code', () => {
    const parsed = parseRegistrationProfilePictureResponse(
      { underlying: 'Unsupported FormDataPart implementation' },
      0,
      'DRV-1',
      'image/png',
      'Unable to connect. Please check your network and try again. (Unsupported FormDataPart implementation)',
    );
    assert.equal(parsed.ok, false);
    if (parsed.ok) return;
    assert.equal(parsed.errorCode, 'UPLOAD_TRANSPORT_FAILED');
    assert.match(parsed.message, /Unsupported FormDataPart implementation/);
  });

  it('surfaces backend Message and HTTP status for profile-picture failures', () => {
    const parsed = parseRegistrationProfilePictureResponse(
      { Status: 'Failed', Message: 'Only JPG or PNG allowed', ErrorCode: 'PROFILE_IMAGE_FORMAT_INVALID' },
      400,
      'DRV-1',
      'image/png',
    );
    assert.equal(parsed.ok, false);
    if (parsed.ok) return;
    assert.equal(parsed.errorCode, 'PROFILE_IMAGE_FORMAT_INVALID');
    assert.equal(parsed.message, 'Only JPG or PNG allowed (HTTP 400)');
  });

  it('normalizes filename and mime for binary parts', () => {
    assert.equal(normalizeDocumentUploadFileName('license', 'image/jpeg'), 'license.jpg');
    assert.equal(normalizeDocumentUploadMimeType('', 'scan.PDF'), 'application/pdf');
  });

  it('uses confirmed batch documentType values and leaves unconfirmed values unset', () => {
    assert.equal(DOCUMENT_TYPE_BY_SLOT.id_front, 'Aadhaar');
    assert.equal(DOCUMENT_TYPE_BY_SLOT.id_back, 'Aadhaar');
    assert.equal(DOCUMENT_TYPE_BY_SLOT.pan, 'PAN');
    assert.equal(DOCUMENT_TYPE_BY_SLOT.driving_licence, 'DrivingLicence');
    assert.equal(DOCUMENT_TYPE_BY_SLOT.profile_photo, undefined);
    assert.equal(DOCUMENT_TYPE_BY_SLOT.registration_certificate, undefined);
    assert.equal(DOCUMENT_TYPE_BY_SLOT.vehicle_insurance, undefined);
  });

  it('plans Aadhaar front/back together before PAN and DrivingLicence', () => {
    const plan = buildRegistrationDocumentBatchPlan({
      identityProof: 'aadhaar',
      vehicleType: 'motorcycle',
      electricCategory: null,
      documents: [
        {
          slotId: 'driving_licence',
          file: { name: 'licence.png', uri: 'local://licence', mimeType: 'image/png', status: 'local_selected', selectedAt: 'now' },
        },
        {
          slotId: 'pan',
          file: { name: 'pan_card.pdf', uri: 'local://pan', mimeType: 'application/pdf', status: 'local_selected', selectedAt: 'now' },
        },
        {
          slotId: 'id_back',
          file: { name: 'aadhaar_back.jpg', uri: 'local://back', mimeType: 'image/jpeg', status: 'local_selected', selectedAt: 'now' },
        },
        {
          slotId: 'id_front',
          file: { name: 'aadhaar_front.jpg', uri: 'local://front', mimeType: 'image/jpeg', status: 'local_selected', selectedAt: 'now' },
        },
      ],
    });
    assert.deepEqual(
      plan.files.map(({ slotId, documentType, fileName }) => [slotId, documentType, fileName]),
      [
        ['id_front', 'Aadhaar', 'aadhaar_front.jpg'],
        ['id_back', 'Aadhaar', 'aadhaar_back.jpg'],
        ['pan', 'PAN', 'pan_card.pdf'],
        ['driving_licence', 'DrivingLicence', 'licence.png'],
      ],
    );
    assert.deepEqual(plan.errors, []);
  });

  it('blocks a partial Aadhaar replacement and keeps Profile Photo out of the documents batch', () => {
    const front = {
      slotId: 'id_front' as const,
      file: { name: 'front.jpg', uri: 'local://front', mimeType: 'image/jpeg', status: 'local_selected' as const, selectedAt: 'now' },
    };
    const partial = buildRegistrationDocumentBatchPlan({
      identityProof: 'aadhaar',
      vehicleType: 'bicycle',
      electricCategory: null,
      documents: [front],
    });
    assert.equal(partial.files.length, 0);
    assert.equal(partial.errors[0]?.errorCode, 'AADHAAR_PAIR_REQUIRED');
    assert.deepEqual(partial.documentsNeedingReselection, ['id_back']);

    const unconfirmed = buildRegistrationDocumentBatchPlan({
      identityProof: 'aadhaar',
      vehicleType: 'bicycle',
      electricCategory: null,
      documents: [
        front,
        {
          slotId: 'id_back',
          file: { name: 'back.jpg', uri: 'local://back', mimeType: 'image/jpeg', status: 'local_selected', selectedAt: 'now' },
        },
        {
          slotId: 'profile_photo',
          file: { name: 'profile.png', uri: 'local://profile', mimeType: 'image/png', status: 'local_selected', selectedAt: 'now' },
        },
      ],
    });
    assert.deepEqual(unconfirmed.files.map((file) => file.slotId), ['id_front', 'id_back']);
    assert.equal(unconfirmed.errors.length, 1);
    assert.equal(unconfirmed.errors[0]?.errorCode, 'PROFILE_PICTURE_ENDPOINT_REQUIRED');
  });

  it('includes DrivingLicence only for applicable vehicles when selected', () => {
    const licence = {
      slotId: 'driving_licence' as const,
      file: { name: 'licence.png', uri: 'local://licence', mimeType: 'image/png', status: 'local_selected' as const, selectedAt: 'now' },
    };
    assert.equal(
      buildRegistrationDocumentBatchPlan({
        identityProof: 'aadhaar',
        vehicleType: 'bicycle',
        electricCategory: null,
        documents: [licence],
      }).files.length,
      0,
    );
    assert.equal(
      buildRegistrationDocumentBatchPlan({
        identityProof: 'aadhaar',
        vehicleType: 'electric_scooter',
        electricCategory: 'legally_exempt',
        documents: [licence],
      }).files.length,
      0,
    );
    assert.equal(
      buildRegistrationDocumentBatchPlan({
        identityProof: 'aadhaar',
        vehicleType: 'motorcycle',
        electricCategory: null,
        documents: [licence],
      }).files[0]?.documentType,
      'DrivingLicence',
    );
  });

  it('requires explicit final-submission confirmation before approval navigation', () => {
    assert.equal(
      canNavigateToRegistrationApproval({
        ok: false,
        submissionConfirmed: false,
        approvalStatus: 'pending_approval',
      }),
      false,
    );
    assert.equal(
      canNavigateToRegistrationApproval({
        ok: true,
        submissionConfirmed: true,
        approvalStatus: 'pending_approval',
      }),
      true,
    );
    assert.equal(
      canNavigateToRegistrationApproval({
        ok: true,
        submissionConfirmed: true,
        approvalStatus: 'approved',
      }),
      true,
    );
  });

  it('rejects stub uris and classifies schemes', () => {
    assert.equal(isUnreadableLocalStubUri('local://selected/a.jpg'), true);
    assert.equal(isWebUploadUri('blob:http://localhost/1'), true);
    assert.equal(isWebUploadUri('file:///cache/a.jpg'), false);
  });

  it('strips data-URI prefix for raw Base64', () => {
    assert.equal(stripDataUriBase64Prefix(`data:image/png;base64,${RAW_PNG_B64}`), RAW_PNG_B64);
    assert.equal(stripDataUriBase64Prefix(RAW_PNG_B64), RAW_PNG_B64);
  });

  it('builds binary multipart file parts without Base64 text fields', async () => {
    const built = await buildRegistrationDocumentsBatchFormData([
      aadhaarFile('id_front', 'front.png'),
    ]);
    assert.equal(built.ok, true);
    if (!built.ok) return;
    assert.equal(built.meta.transport, 'multipart/form-data');
    assert.ok(built.form instanceof FormData);
    const parts = Array.from(built.form.entries());
    assert.deepEqual(parts.map(([name]) => name), ['documentType', 'file']);
    assert.equal(typeof parts[0]?.[1], 'string');
    assert.ok(parts[1]?.[1] instanceof Blob);
  });

  it('uses in-memory image-picker Base64 with local:// stub URI as binary', async () => {
    const built = await buildRegistrationDocumentsBatchFormData([{
      ...aadhaarFile('id_front', 'aadhaar-front.png'),
      fileUri: 'local://image/aadhaar-front.png',
    }]);
    assert.equal(built.ok, true);
    if (!built.ok) return;
    assert.ok(Array.from(built.form.entries())[1]?.[1] instanceof Blob);
  });

  it('marks missing local stubs as reselection failures', async () => {
    const built = await buildRegistrationDocumentsBatchFormData([{
      slotId: 'id_front',
      documentType: 'Aadhaar',
      fileUri: 'local://selected/gone.pdf',
      fileName: 'gone.pdf',
      mimeType: 'application/pdf',
    }]);
    assert.equal(built.ok, false);
    if (built.ok) return;
    assert.equal(built.errors[0]?.errorCode, 'FILE_MISSING');
    assert.equal(built.errors[0]?.needsReselection, true);
  });

  it('rejects unreadable local stubs before network', async () => {
    const built = await buildRegistrationDocumentsBatchFormData([{
      slotId: 'id_front',
      documentType: 'Aadhaar',
      fileUri: 'local://selected/photo.jpg',
      fileName: 'photo.jpg',
      mimeType: 'image/jpeg',
    }]);
    assert.equal(built.ok, false);
  });

  it('builds one binary multipart request with repeated Aadhaar fields in front/back order', async () => {
    const files = [
      aadhaarFile('id_front', 'front.png'),
      aadhaarFile('id_back', 'back.png'),
    ];
    const built = await buildRegistrationDocumentsBatchFormData(files);
    assert.equal(built.ok, true);
    if (!built.ok) return;

    const parts = Array.from(built.form.entries()).map(([name, value]) => ({
      name,
      value: typeof value === 'string' ? value : (value as File).name,
      binary: typeof value !== 'string' && value instanceof Blob,
    }));
    assert.deepEqual(parts, [
      { name: 'documentType', value: 'Aadhaar', binary: false },
      { name: 'file', value: 'front.png', binary: true },
      { name: 'documentType', value: 'Aadhaar', binary: false },
      { name: 'file', value: 'back.png', binary: true },
    ]);
    assert.equal(built.meta.totalDocuments, 2);
  });

  it('validates supported extensions, non-empty files, 5 MB limit, and 10-file maximum', () => {
    assert.deepEqual(validateRegistrationDocumentBatchInputs([
      { ...aadhaarFile('id_front', 'front.png'), sizeBytes: 1 },
    ]), { ok: true });
    assert.equal(
      validateRegistrationDocumentBatchInputs([
        { ...aadhaarFile('id_front', 'front.gif'), sizeBytes: 1 },
      ]).ok,
      false,
    );
    assert.equal(
      validateRegistrationDocumentBatchInputs([
        { ...aadhaarFile('id_front', 'front.png'), sizeBytes: 0 },
      ]).ok,
      false,
    );
    assert.equal(
      validateRegistrationDocumentBatchInputs([
        { ...aadhaarFile('id_front', 'front.png'), sizeBytes: MAX_REGISTRATION_DOCUMENT_FILE_BYTES + 1 },
      ]).ok,
      false,
    );
    assert.equal(
      validateRegistrationDocumentBatchInputs([
        { ...aadhaarFile('id_front', 'front.png'), sizeBytes: MAX_REGISTRATION_DOCUMENT_FILE_BYTES },
      ]).ok,
      true,
    );
    assert.equal(
      validateRegistrationDocumentBatchInputs([
        { ...aadhaarFile('id_front', 'front.png'), mimeType: 'application/pdf', sizeBytes: 1 },
      ]).ok,
      false,
    );
    assert.equal(
      validateRegistrationDocumentBatchInputs(
        Array.from({ length: 11 }, (_, index) => aadhaarFile('id_front', `front-${index}.png`)),
      ).ok,
      false,
    );
  });

  it('accepts duplicate Aadhaar types only when every response entry matches its submitted file', () => {
    const submitted = [
      aadhaarFile('id_front', 'front.png'),
      aadhaarFile('id_back', 'back.png'),
    ];
    const body = {
      Status: 'Success',
      Message: 'All documents uploaded successfully.',
      totalDocuments: 2,
      documents: [
        { documentId: 'DOC1', documentType: 'Aadhaar', fileName: 'front.png', status: 'uploaded' },
        { documentId: 'DOC2', documentType: 'Aadhaar', fileName: 'back.png', status: 'uploaded' },
      ],
    };
    const parsed = parseRegistrationDocumentBatchResponse(body, 200, submitted);
    assert.equal(parsed.ok, true);
    if (parsed.ok) assert.equal(parsed.receipt.documents.length, 2);
    assert.equal(
      parseRegistrationDocumentBatchResponse(
        { ...body, totalDocuments: 1 },
        200,
        submitted,
      ).ok,
      false,
    );
    assert.equal(
      parseRegistrationDocumentBatchResponse(
        { ...body, documents: [...body.documents].reverse() },
        200,
        submitted,
      ).ok,
      false,
    );
    assert.equal(parseRegistrationDocumentBatchResponse(body, 401, submitted).ok, false);
    assert.equal(
      parseRegistrationDocumentBatchResponse({ ...body, Status: 'Failed' }, 200, submitted).ok,
      false,
    );
  });

  it('requires matching persisted /me document entries, not only a count', () => {
    const receipt = {
      totalDocuments: 2,
      documents: [
        { documentId: 'DOC1', documentType: 'Aadhaar', fileName: 'front.png', status: 'uploaded' as const },
        { documentId: 'DOC2', documentType: 'Aadhaar', fileName: 'back.png', status: 'uploaded' as const },
      ],
    };
    assert.equal(
      isRegistrationDocumentBatchPersisted({
        driver: {
          Documents: [
            { DocumentId: 'DOC1' },
            { DocumentId: 'DOC2' },
          ],
        },
      }, receipt),
      true,
    );
    assert.equal(
      isRegistrationDocumentBatchPersisted({ driver: { DocumentsCount: 2 } }, receipt),
      false,
    );
    assert.equal(
      isRegistrationDocumentBatchPersisted({
        driver: { Documents: [{ DocumentType: 'Aadhaar', FileName: 'front.png' }] },
      }, receipt),
      false,
    );
  });

  it('cleans temporary files after batch upload completion', async () => {
    const deleted: string[] = [];
    setRegistrationUploadFileSystemForTests({
      cacheDirectory: 'file:///cache/',
      EncodingType: { Base64: 'base64' },
      writeAsStringAsync: async () => undefined,
      deleteAsync: async (uri) => {
        deleted.push(uri);
      },
    });
    await cleanupRegistrationUploadTempFiles(['file:///cache/front.png', 'file:///cache/back.png']);
    assert.deepEqual(deleted, ['file:///cache/front.png', 'file:///cache/back.png']);
  });

  it('uses Blob multipart parts for document batch without RN uri FormData parts', async () => {
    const written: string[] = [];
    setRegistrationUploadFileSystemForTests({
      cacheDirectory: 'file:///cache/',
      EncodingType: { Base64: 'base64' },
      writeAsStringAsync: async (uri) => {
        written.push(uri);
      },
      deleteAsync: async () => undefined,
    });
    setSecureSessionStoreAdapter(createMemorySecureKvAdapter());
    await writeSecureSessionTokens({
      accessToken: 'upload-temp-access-token',
      refreshToken: 'upload-temp-refresh-token',
      accessExpiresAtMs: Date.now() + 3_600_000,
    });
    await configureDriverAuthHeaderProvider();
    await armDriverTokenRefreshGate(true);
    setDriverHttpFetch(async (_url, init) => {
      assert.ok(init?.body instanceof FormData);
      const entries = Array.from((init?.body as FormData).entries());
      assert.deepEqual(entries.map(([name]) => name), ['documentType', 'file']);
      assert.equal(entries[0]?.[1], 'PAN');
      assert.ok(entries[1]?.[1] instanceof Blob);
      return new Response(
        JSON.stringify({
          Status: 'Success',
          totalDocuments: 1,
          documents: [
            { documentId: 'DOC-PAN', documentType: 'PAN', fileName: 'pan.png', status: 'uploaded' },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    const built = await buildRegistrationDocumentsBatchFormData([{
      slotId: 'pan',
      documentType: 'PAN',
      fileUri: 'local://picked/pan.png',
      fileName: 'pan.png',
      mimeType: 'image/png',
      uploadBase64: RAW_PNG_B64,
    }]);
    assert.equal(built.ok, true);
    if (!built.ok) return;
    assert.equal(built.meta.partMode, 'binary-blob');
    assert.deepEqual(built.tempUris, []);
    assert.equal(written.length, 0);

    const result = await uploadDriverRegistrationDocuments([{
      slotId: 'pan',
      documentType: 'PAN',
      fileUri: 'local://picked/pan.png',
      fileName: 'pan.png',
      mimeType: 'image/png',
      uploadBase64: RAW_PNG_B64,
    }]);
    assert.equal(result.ok, true);
    assert.equal(written.length, 0);
  });

  it('surfaces document-batch transport failures with the underlying fetch error', () => {
    const parsed = parseRegistrationDocumentBatchResponse(
      { underlying: 'Unsupported FormDataPart implementation' },
      0,
      [aadhaarFile('id_front', 'front.png')],
      'Unable to connect. Please check your network and try again. (Unsupported FormDataPart implementation)',
    );
    assert.equal(parsed.ok, false);
    if (parsed.ok) return;
    assert.equal(parsed.errorCode, 'UPLOAD_TRANSPORT_FAILED');
    assert.match(parsed.message, /Unsupported FormDataPart implementation/);
  });

  it('maps document preparation failures to every slot in the batch', async () => {
    const originalBlob = globalThis.Blob;
    Object.defineProperty(globalThis, 'Blob', {
      configurable: true,
      writable: true,
      value: class BrokenBlob {
        constructor() {
          throw new Error("Creating blobs from 'ArrayBuffer' and 'ArrayBufferView' are not supported");
        }
      },
    });
    try {
      const built = await buildRegistrationDocumentsBatchFormData([
        aadhaarFile('id_front', 'front.png'),
        aadhaarFile('id_back', 'back.png'),
      ]);
      assert.equal(built.ok, false);
      if (built.ok) return;
      assert.equal(built.errors.length, 2);
      assert.deepEqual(
        built.errors.map((error) => error.slotId),
        ['id_front', 'id_back'],
      );
      assert.equal(built.errors[0]?.errorCode, 'FILE_PREPARATION_FAILED');
      assert.match(
        built.errors[0]?.message ?? '',
        /ArrayBuffer|expo-file-system|FILE_PREPARATION_FAILED/,
      );
    } finally {
      Object.defineProperty(globalThis, 'Blob', {
        configurable: true,
        writable: true,
        value: originalBlob,
      });
    }
  });

  it('saves, uploads, submits with action=submit, verifies /me, and navigates as pending approval', async () => {
    setSecureSessionStoreAdapter(createMemorySecureKvAdapter());
    await writeSecureSessionTokens({
      accessToken: 'registration-flow-access-token',
      refreshToken: 'registration-flow-refresh-token',
      accessExpiresAtMs: Date.now() + 3_600_000,
    });
    await configureDriverAuthHeaderProvider();
    await armDriverTokenRefreshGate(true);

    const calls: { path: string; method: string; authorization: string | null; action?: string }[] = [];
    let registrationPosts = 0;
    let meCalls = 0;
    setDriverHttpFetch(async (url, init) => {
      const path = new URL(String(url)).pathname;
      const headers = new Headers(init?.headers);
      let action: string | undefined;
      if (path.endsWith('/registration') && typeof init?.body === 'string') {
        action = (JSON.parse(init.body) as { action?: string }).action;
      }
      calls.push({
        path,
        method: init?.method ?? 'GET',
        authorization: headers.get('Authorization'),
        action,
      });

      if (path.endsWith('/registration/documents')) {
        if (!init || !(init.body instanceof FormData)) {
          throw new Error('Expected multipart FormData body.');
        }
        const parts = Array.from(init.body.entries()).map(([name, value]) => ({
          name,
          value: typeof value === 'string' ? value : (value as File).name,
        }));
        assert.deepEqual(parts, [
          { name: 'documentType', value: 'Aadhaar' },
          { name: 'file', value: 'front.png' },
          { name: 'documentType', value: 'Aadhaar' },
          { name: 'file', value: 'back.png' },
        ]);
        return new Response(
          JSON.stringify({
            Status: 'Success',
            Message: 'All documents uploaded successfully.',
            totalDocuments: 2,
            documents: [
              { documentId: 'DOC-FRONT', documentType: 'Aadhaar', fileName: 'front.png', status: 'uploaded' },
              { documentId: 'DOC-BACK', documentType: 'Aadhaar', fileName: 'back.png', status: 'uploaded' },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (path.endsWith('/registration/profile-picture')) {
        if (!init || !(init.body instanceof FormData)) {
          throw new Error('Expected profile-picture FormData body.');
        }
        const parts = Array.from(init.body.entries());
        assert.deepEqual(parts.map(([name]) => name), ['driverId', 'file']);
        assert.equal(parts[0]?.[1], 'DRV-TEST');
        assert.ok(parts[1]?.[1] instanceof Blob);
        return new Response(
          JSON.stringify({
            Status: 'Success',
            Message: 'Profile picture uploaded successfully.',
            DriverId: 'DRV-TEST',
            ProfilePicture: { Status: 'updated', ContentType: 'image/png', UpdatedAtUtc: 'now' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (path.endsWith('/registration')) {
        registrationPosts += 1;
        const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        assert.equal(typeof body.fullName, 'string');
        assert.equal(typeof body.dateOfBirth, 'string');
        assert.equal(typeof body.gender, 'string');
        assert.equal(typeof body.vehicleType, 'string');
        assert.ok(body.address && typeof body.address === 'object');
        if (body.action === 'save') {
          return new Response(
            JSON.stringify({
              approvalStatus: 'pending',
              registrationStatus: 'draft',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        assert.equal(body.action, 'submit');
        return new Response(
          JSON.stringify({
            approvalStatus: 'pending',
            registrationStatus: 'submitted',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (path.endsWith('/me')) {
        meCalls += 1;
        const submitted = registrationPosts >= 2;
        return new Response(
          JSON.stringify({
            Status: 'Success',
            driver: {
              DriverId: 'DRV-TEST',
              ApprovalStatus: 'unregistered',
              RegistrationStatus: submitted ? 'submitted' : 'draft',
              Documents: [
                { DocumentId: 'DOC-FRONT', DocumentType: 'Aadhaar', FileName: 'front.png' },
                { DocumentId: 'DOC-BACK', DocumentType: 'Aadhaar', FileName: 'back.png' },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      throw new Error(`Unexpected request: ${path}`);
    });

    const result = await submitLiveDriverRegistration({
      draft: {
        firstName: 'Test',
        middleName: '',
        lastName: 'Driver',
        gender: 'male',
        dateOfBirth: '1990-01-01',
        houseNumber: '1',
        buildingName: 'Road',
        landmark: '',
        city: 'Mayapur',
        state: 'West Bengal',
        pincode: '741313',
        vehicleType: 'bicycle',
        vehicleRegistrationNumber: '',
      },
      identityProof: 'aadhaar',
      requireProfilePhoto: true,
      profilePicture: {
        name: 'profile.png',
        uri: `data:image/png;base64,${RAW_PNG_B64}`,
        mimeType: 'image/png',
        status: 'local_selected',
        selectedAt: '2026-12-05T00:00:00.000Z',
        uploadBase64: RAW_PNG_B64,
      },
      documents: [
        {
          slotId: 'id_back',
          file: {
            name: 'back.png',
            uri: `data:image/png;base64,${RAW_PNG_B64}`,
            mimeType: 'image/png',
            status: 'local_selected',
            selectedAt: '2026-12-05T00:00:00.000Z',
            uploadBase64: RAW_PNG_B64,
          },
        },
        {
          slotId: 'id_front',
          file: {
            name: 'front.png',
            uri: `data:image/png;base64,${RAW_PNG_B64}`,
            mimeType: 'image/png',
            status: 'local_selected',
            selectedAt: '2026-12-05T00:00:00.000Z',
            uploadBase64: RAW_PNG_B64,
          },
        },
      ],
    });

    assert.equal(result.registrationOk, true);
    assert.equal(result.profilePictureUploaded, true);
    assert.equal(result.profilePictureError, null);
    assert.equal(result.documentsUploaded, 2);
    assert.equal(result.submissionConfirmed, true);
    assert.equal(result.ok, true);
    assert.equal(result.approvalStatus, 'pending_approval');
    assert.equal(result.registrationStatus, 'submitted');
    assert.equal(canNavigateToRegistrationApproval(result), true);
    assert.deepEqual(result.documentsUploadedSlots, ['id_front', 'id_back']);
    assert.deepEqual(
      calls.map((call) => [call.path, call.action ?? null]),
      [
        ['/api/driver/v1/me', null],
        ['/api/driver/v1/registration', 'save'],
        ['/api/driver/v1/registration/profile-picture', null],
        ['/api/driver/v1/registration/documents', null],
        ['/api/driver/v1/me', null],
        ['/api/driver/v1/registration', 'submit'],
        ['/api/driver/v1/me', null],
      ],
    );
    assert.equal(meCalls, 3);
    assert.equal(registrationPosts, 2);
    assert.ok(calls.every((call) => call.authorization === 'Bearer registration-flow-access-token'));
  });

  it('blocks the whole batch for an unconfirmed selected Profile Photo and preserves valid Aadhaar picks', async () => {
    setSecureSessionStoreAdapter(createMemorySecureKvAdapter());
    await writeSecureSessionTokens({
      accessToken: 'preflight-access-token',
      refreshToken: 'preflight-refresh-token',
      accessExpiresAtMs: Date.now() + 3_600_000,
    });
    await configureDriverAuthHeaderProvider();
    await armDriverTokenRefreshGate(true);

    let documentBatchCalls = 0;
    setDriverHttpFetch(async (url, init) => {
      const path = new URL(String(url)).pathname;
      if (path.endsWith('/me')) {
        return new Response(
          JSON.stringify({ Status: 'Success', driver: { DriverId: 'DRV-PREFLIGHT' } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (path.endsWith('/registration')) {
        const body = JSON.parse(String(init?.body ?? '{}')) as { action?: string };
        assert.equal(body.action, 'save');
        return new Response(
          JSON.stringify({ approvalStatus: 'pending', registrationStatus: 'draft' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (path.endsWith('/registration/documents')) documentBatchCalls += 1;
      throw new Error(`Unexpected request: ${path}`);
    });

    const aadhaarFront = {
      name: 'front.png',
      uri: `data:image/png;base64,${RAW_PNG_B64}`,
      mimeType: 'image/png',
      status: 'local_selected' as const,
      selectedAt: '2026-12-05T00:00:00.000Z',
      uploadBase64: RAW_PNG_B64,
    };
    const aadhaarBack = {
      ...aadhaarFront,
      name: 'back.png',
    };
    const profilePhoto = {
      ...aadhaarFront,
      name: 'profile.png',
    };
    const result = await submitLiveDriverRegistration({
      draft: {
        firstName: 'Test',
        middleName: '',
        lastName: 'Driver',
        gender: 'male',
        dateOfBirth: '1990-01-01',
        houseNumber: '1',
        buildingName: 'Road',
        landmark: '',
        city: 'Mayapur',
        state: 'West Bengal',
        pincode: '741313',
        vehicleType: 'bicycle',
        vehicleRegistrationNumber: '',
      },
      identityProof: 'aadhaar',
      requireProfilePhoto: true,
      documents: [
        { slotId: 'id_front', file: aadhaarFront },
        { slotId: 'id_back', file: aadhaarBack },
        { slotId: 'profile_photo', file: profilePhoto },
      ],
    });

    assert.equal(result.registrationOk, true);
    assert.equal(result.documentsUploaded, 0);
    assert.equal(result.documentsFailed[0]?.slotId, 'profile_photo');
    assert.equal(result.documentsFailed[0]?.message.includes('separate profile-picture upload endpoint'), true);
    assert.equal(documentBatchCalls, 0);
    assert.equal(aadhaarFront.uri.startsWith('data:'), true);
    assert.equal(aadhaarBack.uri.startsWith('data:'), true);
    assert.equal(profilePhoto.uri.startsWith('data:'), true);
  });

  it('preserves profile-picture success and retries only a rejected document batch', async () => {
    setSecureSessionStoreAdapter(createMemorySecureKvAdapter());
    await writeSecureSessionTokens({
      accessToken: 'partial-flow-access-token',
      refreshToken: 'partial-flow-refresh-token',
      accessExpiresAtMs: Date.now() + 3_600_000,
    });
    await configureDriverAuthHeaderProvider();
    await armDriverTokenRefreshGate(true);

    let profilePictureCalls = 0;
    let documentBatchCalls = 0;
    let registrationSaveCalls = 0;
    let registrationSubmitCalls = 0;
    setDriverHttpFetch(async (url, init) => {
      const path = new URL(String(url)).pathname;
      if (path.endsWith('/me')) {
        const documents = documentBatchCalls > 1
          ? [
              { DocumentId: 'DOC-FRONT', DocumentType: 'Aadhaar', FileName: 'front.png' },
              { DocumentId: 'DOC-BACK', DocumentType: 'Aadhaar', FileName: 'back.png' },
            ]
          : [];
        return new Response(
          JSON.stringify({
            Status: 'Success',
            driver: {
              DriverId: 'DRV-PARTIAL',
              ApprovalStatus: 'unregistered',
              RegistrationStatus: registrationSubmitCalls > 0 ? 'submitted' : 'draft',
              Documents: documents,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (path.endsWith('/registration')) {
        const body = JSON.parse(String(init?.body ?? '{}')) as { action?: string };
        if (body.action === 'submit') {
          registrationSubmitCalls += 1;
          return new Response(
            JSON.stringify({ approvalStatus: 'pending', registrationStatus: 'submitted' }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          );
        }
        registrationSaveCalls += 1;
        return new Response(
          JSON.stringify({
            approvalStatus: 'pending',
            registrationStatus: 'draft',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (path.endsWith('/registration/profile-picture')) {
        profilePictureCalls += 1;
        return new Response(
          JSON.stringify({
            Status: 'Success',
            DriverId: 'DRV-PARTIAL',
            ProfilePicture: { Status: 'updated', ContentType: 'image/png' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (path.endsWith('/registration/documents')) {
        documentBatchCalls += 1;
        if (documentBatchCalls === 1) {
          return new Response(
            JSON.stringify({ Status: 'Failed', Message: 'Batch rejected.' }),
            { status: 400, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(
          JSON.stringify({
            Status: 'Success',
            totalDocuments: 2,
            documents: [
              { documentId: 'DOC-FRONT', documentType: 'Aadhaar', fileName: 'front.png', status: 'uploaded' },
              { documentId: 'DOC-BACK', documentType: 'Aadhaar', fileName: 'back.png', status: 'uploaded' },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      throw new Error(`Unexpected request: ${path}`);
    });

    const draft = {
      firstName: 'Retry',
      middleName: '',
      lastName: 'Driver',
      gender: 'male' as const,
      dateOfBirth: '1990-01-01',
      houseNumber: '1',
      buildingName: 'Road',
      landmark: '',
      city: 'Mayapur',
      state: 'West Bengal',
      pincode: '741313',
      vehicleType: 'bicycle',
      vehicleRegistrationNumber: '',
    };
    const profilePicture: LocalDocumentFile = {
      name: 'profile.png',
      uri: `data:image/png;base64,${RAW_PNG_B64}`,
      mimeType: 'image/png',
      status: 'local_selected',
      selectedAt: '2026-12-05T00:00:00.000Z',
      uploadBase64: RAW_PNG_B64,
    };
    const documents = [
      {
        slotId: 'id_front' as const,
        file: { ...profilePicture, name: 'front.png' },
      },
      {
        slotId: 'id_back' as const,
        file: { ...profilePicture, name: 'back.png' },
      },
    ];

    const first = await submitLiveDriverRegistration({
      draft,
      documents,
      profilePicture,
      identityProof: 'aadhaar',
      requireProfilePhoto: true,
    });
    assert.equal(first.profilePictureUploaded, true, first.profilePictureError ?? first.message ?? undefined);
    assert.equal(first.documentsUploaded, 0);
    assert.equal(first.documentsFailed.length, 2);
    assert.equal(first.submissionConfirmed, false);
    assert.equal(registrationSubmitCalls, 0);

    const retry = await submitLiveDriverRegistration({
      draft,
      documents,
      identityProof: 'aadhaar',
      hasProfilePhoto: true,
      requireProfilePhoto: true,
    });
    assert.equal(retry.profilePictureUploaded, true);
    assert.equal(retry.profilePictureError, null);
    assert.equal(retry.profilePictureErrorCode, null);
    assert.equal(retry.documentsUploaded, 2);
    assert.equal(retry.documentsFailed.length, 0);
    assert.equal(retry.submissionConfirmed, true);
    assert.equal(retry.ok, true);
    assert.equal(retry.approvalStatus, 'pending_approval');
    assert.equal(profilePictureCalls, 1);
    assert.equal(documentBatchCalls, 2);
    assert.equal(registrationSaveCalls, 1);
    assert.equal(registrationSubmitCalls, 1);
  });

  it('preserves document-batch success when profile-picture upload fails', async () => {
    setSecureSessionStoreAdapter(createMemorySecureKvAdapter());
    await writeSecureSessionTokens({
      accessToken: 'picture-failure-access-token',
      refreshToken: 'picture-failure-refresh-token',
      accessExpiresAtMs: Date.now() + 3_600_000,
    });
    await configureDriverAuthHeaderProvider();
    await armDriverTokenRefreshGate(true);

    let profilePictureCalls = 0;
    let documentBatchCalls = 0;
    setDriverHttpFetch(async (url) => {
      const path = new URL(String(url)).pathname;
      if (path.endsWith('/me')) {
        return new Response(
          JSON.stringify({
            Status: 'Success',
            driver: {
              DriverId: 'DRV-PICTURE-FAIL',
              Documents: [
                { DocumentId: 'DOC-FRONT', DocumentType: 'Aadhaar', FileName: 'front.png' },
                { DocumentId: 'DOC-BACK', DocumentType: 'Aadhaar', FileName: 'back.png' },
              ],
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (path.endsWith('/registration')) {
        return new Response(
          JSON.stringify({ Status: 'Success', registrationStatus: 'draft' }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (path.endsWith('/registration/profile-picture')) {
        profilePictureCalls += 1;
        return new Response(
          JSON.stringify({ Status: 'Failed', Message: 'Picture rejected.' }),
          { status: 400, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (path.endsWith('/registration/documents')) {
        documentBatchCalls += 1;
        return new Response(
          JSON.stringify({
            Status: 'Success',
            totalDocuments: 2,
            documents: [
              { documentId: 'DOC-FRONT', documentType: 'Aadhaar', fileName: 'front.png', status: 'uploaded' },
              { documentId: 'DOC-BACK', documentType: 'Aadhaar', fileName: 'back.png', status: 'uploaded' },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      throw new Error(`Unexpected request: ${path}`);
    });

    const result = await submitLiveDriverRegistration({
      draft: {
        firstName: 'Picture',
        middleName: '',
        lastName: 'Failure',
        gender: 'male',
        dateOfBirth: '1990-01-01',
        houseNumber: '1',
        buildingName: 'Road',
        landmark: '',
        city: 'Mayapur',
        state: 'West Bengal',
        pincode: '741313',
        vehicleType: 'bicycle',
        vehicleRegistrationNumber: '',
      },
      identityProof: 'aadhaar',
      requireProfilePhoto: true,
      profilePicture: {
        name: 'profile.png',
        uri: `data:image/png;base64,${RAW_PNG_B64}`,
        mimeType: 'image/png',
        status: 'local_selected',
        selectedAt: '2026-12-05T00:00:00.000Z',
        uploadBase64: RAW_PNG_B64,
      },
      documents: [
        {
          slotId: 'id_front',
          file: { name: 'front.png', uri: `data:image/png;base64,${RAW_PNG_B64}`, mimeType: 'image/png', status: 'local_selected', selectedAt: 'now', uploadBase64: RAW_PNG_B64 },
        },
        {
          slotId: 'id_back',
          file: { name: 'back.png', uri: `data:image/png;base64,${RAW_PNG_B64}`, mimeType: 'image/png', status: 'local_selected', selectedAt: 'now', uploadBase64: RAW_PNG_B64 },
        },
      ],
    });

    assert.equal(result.profilePictureUploaded, false);
    assert.match(result.profilePictureError ?? '', /Picture rejected/);
    assert.equal(result.documentsUploaded, 2);
    assert.deepEqual(result.documentsUploadedSlots, ['id_front', 'id_back']);
    assert.equal(result.submissionConfirmed, false);
    assert.equal(profilePictureCalls, 1);
    assert.equal(documentBatchCalls, 1);
  });
});
