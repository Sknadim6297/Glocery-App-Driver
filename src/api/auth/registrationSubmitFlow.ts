/**
 * Live registration submit: profile POST, documents, then GET /me.
 * Never invents pending/approved — backend statuses only.
 */

import { fetchDriverMe } from '@/api/auth/driverAuthClient';
import {
  inferApprovalStatus,
  inferDutyStatus,
  mapDriverMeProfile,
  type DriverProfileSnapshot,
} from '@/api/auth/driverProfile';
import {
  formatRegistrationGapsMessage,
  getRegistrationFieldGaps,
  type RegistrationFieldGap,
  type RegistrationGapHref,
} from '@/api/auth/registrationGaps';
import {
  submitDriverRegistration,
  uploadDriverRegistrationDocument,
  type RegistrationDraftPayload,
} from '@/api/auth/registrationClient';
import { captureContractShape } from '@/api/auth/saveContractShape';
import { ensureFreshAccessToken, recoverFromUnauthorized } from '@/api/auth/sessionBootstrap';
import type { ApprovalStatus, DutyStatus } from '@/constants/dutyDemo';
import type { DocumentSlotId } from '@/constants/vehicleDocuments';
import type { LocalDocumentFile } from '@/registration/vehicleDocumentState';

/** Map local document slots to proposed API documentType values (Postman uses `dl`). */
export const DOCUMENT_TYPE_CANDIDATES: Record<DocumentSlotId, string[]> = {
  profile_photo: ['profile_photo', 'ProfilePhoto', 'photo'],
  driving_licence: ['dl', 'driving_licence', 'DrivingLicence'],
  registration_certificate: ['rc', 'registration_certificate', 'RegistrationCertificate'],
  vehicle_insurance: ['insurance', 'vehicle_insurance', 'VehicleInsurance'],
  id_front: ['id_front', 'aadhaar_front', 'identity_front'],
  id_back: ['id_back', 'aadhaar_back', 'identity_back'],
};

export type RegistrationDocumentUploadInput = {
  slotId: DocumentSlotId;
  file: LocalDocumentFile;
};

export type LiveRegistrationSubmitResult = {
  ok: boolean;
  message: string | null;
  errorCode: string | null;
  registrationOk: boolean;
  documentsUploaded: number;
  documentsFailed: { slotId: DocumentSlotId; message: string | null }[];
  profile: DriverProfileSnapshot | null;
  approvalStatus: ApprovalStatus | null;
  dutyStatus: DutyStatus | null;
  registrationStatus: string | null;
  missingFields: RegistrationFieldGap[];
  redirectTo: RegistrationGapHref | null;
};

async function uploadWithTypeFallback(input: RegistrationDocumentUploadInput): Promise<{
  ok: boolean;
  message: string | null;
  errorCode: string | null;
  usedType: string | null;
}> {
  const types = DOCUMENT_TYPE_CANDIDATES[input.slotId] ?? [input.slotId];
  let lastMessage: string | null = null;
  let lastCode: string | null = null;

  for (const documentType of types) {
    const result = await uploadDriverRegistrationDocument({
      documentType,
      fileUri: input.file.uri,
      fileName: input.file.name || `${input.slotId}.jpg`,
      mimeType: input.file.mimeType || 'image/jpeg',
    });
    captureContractShape({
      endpoint: 'POST /api/driver/v1/registration/documents',
      httpStatus: result.status,
      success: result.ok,
      body: result.body,
      notes: [`slot=${input.slotId}`, `documentType=${documentType}`],
    });
    if (result.ok) {
      return { ok: true, message: result.message, errorCode: result.errorCode, usedType: documentType };
    }
    lastMessage = result.message;
    lastCode = result.errorCode;
    if (result.status === 401 || result.status === 403) {
      break;
    }
  }

  return { ok: false, message: lastMessage, errorCode: lastCode, usedType: null };
}

function emptyResult(
  partial: Partial<LiveRegistrationSubmitResult> & {
    message: string | null;
    missingFields?: RegistrationFieldGap[];
  },
): LiveRegistrationSubmitResult {
  const missingFields = partial.missingFields ?? [];
  return {
    ok: false,
    message: partial.message,
    errorCode: partial.errorCode ?? null,
    registrationOk: false,
    documentsUploaded: 0,
    documentsFailed: [],
    profile: null,
    approvalStatus: null,
    dutyStatus: null,
    registrationStatus: null,
    missingFields,
    redirectTo: missingFields[0]?.href ?? null,
  };
}

/**
 * POSTs registration profile, uploads documents, then re-fetches /me.
 */
export async function submitLiveDriverRegistration(input: {
  draft: RegistrationDraftPayload;
  documents: RegistrationDocumentUploadInput[];
  requireProfilePhoto?: boolean;
}): Promise<LiveRegistrationSubmitResult> {
  const hasProfilePhoto = input.documents.some((doc) => doc.slotId === 'profile_photo');
  const missingFields = getRegistrationFieldGaps(input.draft, {
    requireProfilePhoto: input.requireProfilePhoto === true,
    hasProfilePhoto,
  });
  if (missingFields.length > 0) {
    return emptyResult({
      message: formatRegistrationGapsMessage(missingFields),
      missingFields,
    });
  }

  const fresh = await ensureFreshAccessToken();
  if (!fresh) {
    await recoverFromUnauthorized();
    return emptyResult({
      message: 'Session expired. Please sign in again. Your registration draft was kept.',
      errorCode: 'TOKEN_INVALID',
    });
  }

  const registration = await submitDriverRegistration(input.draft);
  captureContractShape({
    endpoint: 'POST /api/driver/v1/registration',
    httpStatus: registration.status,
    success: registration.ok,
    body: registration.body,
    notes: ['live submit flow'],
  });

  if (!registration.ok) {
    // Do not auto-retry registration POST after refresh — ask the user to submit again.
    if (registration.status === 401 || registration.errorCode === 'TOKEN_INVALID') {
      return emptyResult({
        message:
          registration.message === 'Session renewed. Please try again.'
            ? 'Session renewed. Tap Submit for approval again.'
            : 'Session expired. Please sign in again. Your registration draft was kept.',
        errorCode: registration.errorCode ?? 'TOKEN_INVALID',
      });
    }
    const serverMsg = registration.message ?? 'Registration could not be saved.';
    const looksMissing = /required|missing/i.test(serverMsg);
    const gaps = looksMissing
      ? getRegistrationFieldGaps(input.draft, {
          requireProfilePhoto: input.requireProfilePhoto === true,
          hasProfilePhoto,
        })
      : [];
    return emptyResult({
      message:
        gaps.length > 0
          ? `${serverMsg} Missing locally: ${gaps.map((g) => g.field).join(', ')}.`
          : serverMsg,
      errorCode: registration.errorCode,
      missingFields: gaps,
    });
  }

  const documentsFailed: LiveRegistrationSubmitResult['documentsFailed'] = [];
  let documentsUploaded = 0;

  for (const doc of input.documents) {
    const uploaded = await uploadWithTypeFallback(doc);
    if (uploaded.ok) {
      documentsUploaded += 1;
    } else {
      documentsFailed.push({ slotId: doc.slotId, message: uploaded.message });
    }
  }

  const me = await fetchDriverMe();
  captureContractShape({
    endpoint: 'GET /api/driver/v1/me',
    httpStatus: me.status,
    success: me.ok,
    body: me.body,
    notes: ['post-registration'],
  });

  const profile = me.ok ? mapDriverMeProfile(me.body) : null;
  const approvalStatus = profile ? inferApprovalStatus(profile) : null;
  const dutyStatus = profile ? inferDutyStatus(profile) : null;

  const backendReady =
    approvalStatus === 'pending_approval' ||
    approvalStatus === 'approved' ||
    approvalStatus === 'rejected' ||
    approvalStatus === 'suspended';

  const ok = registration.ok && backendReady;
  const message =
    !backendReady
      ? me.message ??
        'Registration was sent but the server still reports draft/unregistered.'
      : documentsFailed.length > 0
        ? `${registration.message ?? 'Registration saved'}. Some documents failed: ${documentsFailed[0]?.message ?? 'upload error'}`
        : registration.message ?? me.message;

  return {
    ok,
    message,
    errorCode: registration.errorCode ?? me.errorCode,
    registrationOk: registration.ok,
    documentsUploaded,
    documentsFailed,
    profile,
    approvalStatus,
    dutyStatus,
    registrationStatus: profile?.registrationStatus ?? null,
    missingFields: [],
    redirectTo: null,
  };
}
