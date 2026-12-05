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
  uploadDriverRegistrationDocuments,
  uploadDriverRegistrationProfilePicture,
  type RegistrationDocumentBatchFileInput,
  type RegistrationDocumentBatchReceipt,
  type RegistrationDraftPayload,
} from '@/api/auth/registrationClient';
import {
  isRegistrationStatusSubmitted,
  readRegistrationSaveStatuses,
} from '@/api/driverEnvelope';
import { captureContractShape } from '@/api/auth/saveContractShape';
import { ensureFreshAccessToken, recoverFromUnauthorized } from '@/api/auth/sessionBootstrap';
import { addSessionTeardownListener } from '@/api/session/sessionTeardown';
import type { ApprovalStatus, DutyStatus } from '@/constants/dutyDemo';
import {
  documentSlotLabel,
  type ElectricScooterCategory,
  type DocumentSlotId,
  type IdentityProofType,
} from '@/constants/vehicleDocuments';
import type { LocalDocumentFile } from '@/registration/vehicleDocumentState';

/** Blocks overlapping live registration POSTs from repeated taps. */
let liveRegistrationInFlight = false;

/** Skip identical draft re-POSTs within the same JS session after a successful save. */
let lastSuccessfulSaveKey: string | null = null;
let lastSuccessfulSaveBody: unknown = null;
/** Skip duplicate final submit POSTs for the same draft within the session. */
let lastSuccessfulSubmitKey: string | null = null;

export function resetRegistrationSubmitFlowStateForTests(): void {
  liveRegistrationInFlight = false;
  lastSuccessfulSaveKey = null;
  lastSuccessfulSaveBody = null;
  lastSuccessfulSubmitKey = null;
}

addSessionTeardownListener(() => {
  lastSuccessfulSaveKey = null;
  lastSuccessfulSaveBody = null;
  lastSuccessfulSubmitKey = null;
});

function registrationDraftSaveKey(draft: RegistrationDraftPayload): string {
  return JSON.stringify({
    firstName: draft.firstName.trim(),
    middleName: draft.middleName.trim(),
    lastName: draft.lastName.trim(),
    gender: draft.gender,
    dateOfBirth: draft.dateOfBirth.trim(),
    houseNumber: draft.houseNumber.trim(),
    buildingName: draft.buildingName.trim(),
    landmark: draft.landmark.trim(),
    city: draft.city.trim(),
    state: draft.state.trim(),
    pincode: draft.pincode.trim(),
    vehicleType: draft.vehicleType.trim(),
    vehicleRegistrationNumber: draft.vehicleRegistrationNumber.trim(),
  });
}

/** Only document types explicitly confirmed by the backend are sent. */
export const DOCUMENT_TYPE_BY_SLOT: Partial<Record<DocumentSlotId, string>> = {
  id_front: 'Aadhaar',
  id_back: 'Aadhaar',
  pan: 'PAN',
  driving_licence: 'DrivingLicence',
};

export type RegistrationDocumentUploadInput = {
  slotId: DocumentSlotId;
  file: LocalDocumentFile;
};

export type RegistrationDocumentBatchPlan = {
  files: RegistrationDocumentBatchFileInput[];
  errors: {
    slotId: DocumentSlotId;
    message: string;
    errorCode: string;
    needsReselection: boolean;
  }[];
  documentsNeedingReselection: DocumentSlotId[];
};

export type LiveRegistrationSubmitResult = {
  ok: boolean;
  /** True only after a confirmed final registration-submission API response. */
  submissionConfirmed: boolean;
  submissionErrorCode: string | null;
  profilePictureUploaded: boolean;
  profilePictureNeedsReselection: boolean;
  profilePictureError: string | null;
  profilePictureErrorCode: string | null;
  message: string | null;
  errorCode: string | null;
  registrationOk: boolean;
  documentsUploaded: number;
  documentsUploadedSlots: DocumentSlotId[];
  documentsFailed: { slotId: DocumentSlotId; message: string | null }[];
  /** Slots whose local file is gone — UI must ask the user to reselect. */
  documentsNeedingReselection: DocumentSlotId[];
  profile: DriverProfileSnapshot | null;
  approvalStatus: ApprovalStatus | null;
  dutyStatus: DutyStatus | null;
  registrationStatus: string | null;
  missingFields: RegistrationFieldGap[];
  redirectTo: RegistrationGapHref | null;
};

function reselectionMessage(slotId: DocumentSlotId): string {
  return `Please reselect ${documentSlotLabel(slotId)}. The previously selected file is no longer available.`;
}

const DOCUMENT_UPLOAD_ORDER: Record<DocumentSlotId, number> = {
  id_front: 0,
  id_back: 1,
  pan: 2,
  driving_licence: 3,
  registration_certificate: 4,
  vehicle_insurance: 5,
  profile_photo: 6,
};

function aadhaarLabel(slotId: 'id_front' | 'id_back'): string {
  return slotId === 'id_front' ? 'Aadhaar Front' : 'Aadhaar Back';
}

function resolvedDocumentType(
  slotId: DocumentSlotId,
  identityProof: IdentityProofType,
): string | null {
  if (slotId === 'id_front' || slotId === 'id_back') {
    return identityProof === 'aadhaar' ? 'Aadhaar' : null;
  }
  return DOCUMENT_TYPE_BY_SLOT[slotId] ?? null;
}

function isDrivingLicenceApplicable(
  vehicleType: string,
  electricCategory: ElectricScooterCategory | null,
): boolean {
  const normalized = vehicleType.trim().toLowerCase();
  if (normalized === 'motorcycle' || normalized === 'bike' || normalized === 'scooter') return true;
  return normalized === 'electric_scooter' && electricCategory === 'registered';
}

export function buildRegistrationDocumentBatchPlan(input: {
  documents: RegistrationDocumentUploadInput[];
  identityProof: IdentityProofType;
  vehicleType: string;
  electricCategory: ElectricScooterCategory | null;
}): RegistrationDocumentBatchPlan {
  const errors: RegistrationDocumentBatchPlan['errors'] = [];
  const documentsNeedingReselection: DocumentSlotId[] = [];
  const selected = new Map(input.documents.map((document) => [document.slotId, document]));
  const hasAadhaarSelection = selected.has('id_front') || selected.has('id_back');
  const aadhaarPairReady =
    input.identityProof !== 'aadhaar' ||
    !hasAadhaarSelection ||
    (selected.has('id_front') && selected.has('id_back'));

  if (input.identityProof === 'aadhaar' && hasAadhaarSelection && !aadhaarPairReady) {
    const missingSlot = selected.has('id_front') ? 'id_back' : 'id_front';
    errors.push({
      slotId: missingSlot,
      message: 'Select Aadhaar Front and Back together. Both are required in one upload.',
      errorCode: 'AADHAAR_PAIR_REQUIRED',
      needsReselection: true,
    });
    documentsNeedingReselection.push(missingSlot);
  }

  const files: RegistrationDocumentBatchFileInput[] = [];
  const ordered = [...input.documents].sort(
    (left, right) => DOCUMENT_UPLOAD_ORDER[left.slotId] - DOCUMENT_UPLOAD_ORDER[right.slotId],
  );
  for (const document of ordered) {
    const { slotId, file } = document;
    if (!aadhaarPairReady && (slotId === 'id_front' || slotId === 'id_back')) continue;
    if (
      slotId === 'driving_licence' &&
      !isDrivingLicenceApplicable(input.vehicleType, input.electricCategory)
    ) {
      continue;
    }
    if (slotId === 'profile_photo') {
      errors.push({
        slotId,
        message: 'Profile pictures must use the separate profile-picture upload endpoint.',
        errorCode: 'PROFILE_PICTURE_ENDPOINT_REQUIRED',
        needsReselection: false,
      });
      continue;
    }
    if (file.needsReselection) {
      errors.push({
        slotId,
        message: reselectionMessage(slotId),
        errorCode: 'FILE_MISSING',
        needsReselection: true,
      });
      documentsNeedingReselection.push(slotId);
      continue;
    }
    const documentType = resolvedDocumentType(slotId, input.identityProof);
    if (!documentType) {
      const label = slotId === 'id_front' || slotId === 'id_back'
        ? aadhaarLabel(slotId)
        : documentSlotLabel(slotId);
      errors.push({
        slotId,
        message: `The backend document type for ${label} has not been confirmed.`,
        errorCode: 'DOCUMENT_TYPE_UNCONFIRMED',
        needsReselection: false,
      });
      continue;
    }
    files.push({
      slotId,
      documentType,
      fileUri: file.uri,
      fileName: file.name,
      mimeType: file.mimeType,
      sizeBytes: file.sizeBytes,
      uploadBase64: file.uploadBase64,
    });
  }

  return { files, errors, documentsNeedingReselection };
}

export function canNavigateToRegistrationApproval(input: {
  ok: boolean;
  submissionConfirmed: boolean;
  approvalStatus: ApprovalStatus | null;
}): boolean {
  return (
    input.ok &&
    input.submissionConfirmed &&
    (input.approvalStatus === 'pending_approval' ||
      input.approvalStatus === 'approved' ||
      input.approvalStatus === 'rejected' ||
      input.approvalStatus === 'suspended')
  );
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
    submissionConfirmed: false,
    submissionErrorCode: null,
    profilePictureUploaded: false,
    profilePictureNeedsReselection: false,
    profilePictureError: null,
    profilePictureErrorCode: null,
    message: partial.message,
    errorCode: partial.errorCode ?? null,
    registrationOk: false,
    documentsUploaded: 0,
    documentsUploadedSlots: [],
    documentsFailed: [],
    documentsNeedingReselection: [],
    profile: null,
    approvalStatus: null,
    dutyStatus: null,
    registrationStatus: null,
    missingFields,
    redirectTo: missingFields[0]?.href ?? null,
  };
}

function readProfileDocuments(body: unknown): unknown[] | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const root = body as Record<string, unknown>;
  const driver = root.driver && typeof root.driver === 'object'
    ? (root.driver as Record<string, unknown>)
    : root.Driver && typeof root.Driver === 'object'
      ? (root.Driver as Record<string, unknown>)
      : root;
  const documents = driver.documents ?? driver.Documents;
  return Array.isArray(documents) ? documents : null;
}

export function isRegistrationDocumentBatchPersisted(
  meBody: unknown,
  receipt: RegistrationDocumentBatchReceipt,
): boolean {
  const documents = readProfileDocuments(meBody);
  if (!documents) return false;
  const remaining = [...documents];
  for (const expected of receipt.documents) {
    const matchIndex = remaining.findIndex((value) => {
      if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
      const document = value as Record<string, unknown>;
      const documentId = document.documentId ?? document.DocumentId;
      if (typeof documentId === 'string') return documentId === expected.documentId;
      const documentType = document.documentType ?? document.DocumentType;
      const fileName = document.fileName ?? document.FileName;
      return (
        documentType === expected.documentType &&
        (typeof fileName !== 'string' || fileName === expected.fileName)
      );
    });
    if (matchIndex < 0) return false;
    remaining.splice(matchIndex, 1);
  }
  return true;
}

/**
 * POSTs registration profile, uploads documents, then re-fetches /me.
 */
export async function submitLiveDriverRegistration(input: {
  draft: RegistrationDraftPayload;
  documents: RegistrationDocumentUploadInput[];
  profilePicture?: LocalDocumentFile | null;
  identityProof?: IdentityProofType;
  electricCategory?: ElectricScooterCategory | null;
  requireProfilePhoto?: boolean;
  /** When set, used for gap checks even if profile photo was already uploaded earlier. */
  hasProfilePhoto?: boolean;
}): Promise<LiveRegistrationSubmitResult> {
  if (liveRegistrationInFlight) {
    return emptyResult({
      message: 'Registration is already in progress. Please wait.',
      errorCode: 'IN_FLIGHT',
    });
  }
  liveRegistrationInFlight = true;

  try {
    const hasProfilePhoto =
      input.hasProfilePhoto === true ||
      Boolean(input.profilePicture) ||
      input.documents.some((doc) => doc.slotId === 'profile_photo');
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

    const authenticatedMe = await fetchDriverMe();
    const initialProfile = authenticatedMe.ok ? mapDriverMeProfile(authenticatedMe.body) : null;
    const driverId = initialProfile?.driverId ?? null;
    if (!driverId) {
      return emptyResult({
        message: authenticatedMe.message ?? 'Your authenticated DriverId could not be verified. Please sign in again.',
        errorCode: authenticatedMe.ok ? 'DRIVER_ID_MISSING' : authenticatedMe.errorCode ?? 'DRIVER_ID_LOOKUP_FAILED',
      });
    }

    const saveKey = registrationDraftSaveKey(input.draft);
    const alreadySubmittedOnServer = isRegistrationStatusSubmitted(initialProfile?.registrationStatus);
    let registration: Awaited<ReturnType<typeof submitDriverRegistration>> = {
      ok: true,
      status: 200,
      body: authenticatedMe.body,
      data: null,
      message: null,
      errorCode: null,
    };
    let saveStatuses = readRegistrationSaveStatuses(authenticatedMe.body);

    // Never POST action:"save" after the backend already marked registration submitted —
    // the controller would move RegistrationStatus back to draft.
    if (alreadySubmittedOnServer) {
      if (typeof __DEV__ !== 'undefined' && __DEV__) {
        console.info('[driver-api-registration-flow]', {
          note: 'Skipped registration save — GET /me already RegistrationStatus=submitted',
        });
      }
    } else if (lastSuccessfulSaveKey === saveKey && lastSuccessfulSaveBody != null) {
      registration = {
        ok: true,
        status: 200,
        body: lastSuccessfulSaveBody,
        data:
          lastSuccessfulSaveBody &&
          typeof lastSuccessfulSaveBody === 'object' &&
          !Array.isArray(lastSuccessfulSaveBody)
            ? (lastSuccessfulSaveBody as Record<string, unknown>)
            : null,
        message: null,
        errorCode: null,
      };
      saveStatuses = readRegistrationSaveStatuses(registration.body);
      if (typeof __DEV__ !== 'undefined' && __DEV__) {
        console.info('[driver-api-registration-flow]', {
          note: 'Skipped duplicate registration save — draft unchanged since last successful save',
        });
      }
    } else {
      registration = await submitDriverRegistration(input.draft, { action: 'save' });
      saveStatuses = readRegistrationSaveStatuses(registration.body);
      captureContractShape({
        endpoint: 'POST /api/driver/v1/registration',
        httpStatus: registration.status,
        success: registration.ok,
        body: registration.body,
        notes: [
          'action=save',
          `save.approvalStatus=${saveStatuses.approvalStatus ?? '—'}`,
          `save.registrationStatus=${saveStatuses.registrationStatus ?? '—'}`,
        ],
      });

      if (!registration.ok) {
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
      lastSuccessfulSaveKey = saveKey;
      lastSuccessfulSaveBody = registration.body;
    }

    const plan = buildRegistrationDocumentBatchPlan({
      documents: input.documents,
      identityProof: input.identityProof ?? 'aadhaar',
      vehicleType: input.draft.vehicleType,
      electricCategory: input.electricCategory ?? null,
    });
    const documentsFailed: LiveRegistrationSubmitResult['documentsFailed'] = plan.errors.map(
      (error) => ({ slotId: error.slotId, message: error.message }),
    );
    const documentsNeedingReselection = [...plan.documentsNeedingReselection];
    let documentsUploadedSlots: DocumentSlotId[] = [];
    let receipt: RegistrationDocumentBatchReceipt | null = null;
    let documentBatchErrorCode = plan.errors[0]?.errorCode ?? null;
    let profilePictureUploaded = false;
    let profilePictureNeedsReselection = false;
    let profilePictureError: string | null = null;
    let profilePictureErrorCode: string | null = null;

    if (input.profilePicture) {
      const pictureUpload = await uploadDriverRegistrationProfilePicture({
        driverId,
        fileUri: input.profilePicture.uri,
        fileName: input.profilePicture.name,
        mimeType: input.profilePicture.mimeType,
        sizeBytes: input.profilePicture.sizeBytes,
        needsReselection: input.profilePicture.needsReselection,
        uploadBase64: input.profilePicture.uploadBase64,
      });
      captureContractShape({
        endpoint: 'POST /api/driver/v1/registration/profile-picture',
        httpStatus: pictureUpload.status,
        success: pictureUpload.ok,
        body: pictureUpload.body,
        notes: ['separate profile-picture endpoint', 'DriverId obtained from authenticated GET /me'],
      });
      if (pictureUpload.ok && pictureUpload.data) {
        profilePictureUploaded = true;
      } else {
        profilePictureError = pictureUpload.message ?? 'Profile picture upload failed.';
        profilePictureErrorCode = pictureUpload.errorCode ?? 'PROFILE_PICTURE_UPLOAD_FAILED';
        profilePictureNeedsReselection = pictureUpload.validationError?.needsReselection === true;
        if (pictureUpload.status === 401 && pictureUpload.errorCode === 'TOKEN_INVALID') {
          profilePictureError = 'Session renewed, but the profile picture was not retried. Submit again to retry this upload.';
        }
      }
    } else if (input.hasProfilePhoto === true) {
      // Prior successful upload: UI marks profile_photo submitted and passes hasProfilePhoto
      // without a new file. Do not re-POST; report uploaded rather than a silent false.
      profilePictureUploaded = true;
      if (typeof __DEV__ !== 'undefined' && __DEV__) {
        console.info('[driver-api-upload]', {
          endpointId: 'registration.profilePicture',
          phase: 'skipped-already-uploaded',
          reason: 'hasProfilePhoto without local profilePicture file',
        });
      }
      captureContractShape({
        endpoint: 'POST /api/driver/v1/registration/profile-picture',
        httpStatus: 0,
        success: true,
        body: null,
        notes: ['skipped — already uploaded (hasProfilePhoto, no local file to re-upload)'],
      });
    }

    if (plan.errors.length === 0 && plan.files.length > 0) {
      const upload = await uploadDriverRegistrationDocuments(plan.files);
      captureContractShape({
        endpoint: 'POST /api/driver/v1/registration/documents',
        httpStatus: upload.status,
        success: upload.ok,
        body: upload.body,
        notes: [
          'one multipart batch; repeated documentType/file pairs',
          `batchFiles=${plan.files.length}`,
        ],
      });

      if (!upload.ok || !upload.data) {
        const uploadMessage = upload.message ?? 'The document batch was rejected.';
        documentBatchErrorCode = upload.errorCode ?? 'DOCUMENT_BATCH_FAILED';
        if (upload.validationErrors?.length) {
          for (const error of upload.validationErrors) {
            const slotId = error.slotId ?? plan.files[0]!.slotId;
            documentsFailed.push({ slotId, message: error.message });
            if (error.needsReselection) documentsNeedingReselection.push(slotId);
          }
        } else {
          for (const file of plan.files) {
            documentsFailed.push({ slotId: file.slotId, message: uploadMessage });
          }
        }
        if (upload.status === 401 && upload.errorCode === 'TOKEN_INVALID') {
          for (const failure of documentsFailed) {
            failure.message = 'Session renewed, but the document batch was not retried. Submit again to retry this batch.';
          }
        }
      } else {
        receipt = upload.data;
      }
    }

    const postUploadMe = await fetchDriverMe();
    captureContractShape({
      endpoint: 'GET /api/driver/v1/me',
      httpStatus: postUploadMe.status,
      success: postUploadMe.ok,
      body: postUploadMe.body,
      notes: ['post-document-batch'],
    });

    let profile = postUploadMe.ok ? mapDriverMeProfile(postUploadMe.body) : null;
    if (receipt && postUploadMe.ok && isRegistrationDocumentBatchPersisted(postUploadMe.body, receipt)) {
      documentsUploadedSlots = plan.files.map((file) => file.slotId);
    } else if (receipt) {
      const persistenceMessage = postUploadMe.ok
        ? 'The upload was accepted, but GET /me did not confirm the document batch.'
        : postUploadMe.message ?? 'Could not verify the uploaded documents with GET /me.';
      for (const file of plan.files) {
        documentsFailed.push({ slotId: file.slotId, message: persistenceMessage });
      }
    }

    const documentsUploaded = documentsUploadedSlots.length;
    const allDocumentsPersisted = receipt
      ? documentsUploaded === receipt.totalDocuments
      : plan.errors.length === 0 && plan.files.length === 0 && documentsFailed.length === 0;
    const profilePictureReady =
      profilePictureUploaded ||
      (input.requireProfilePhoto !== true && !input.profilePicture && input.hasProfilePhoto !== true);
    const uploadsReady =
      profilePictureReady &&
      !profilePictureError &&
      documentsFailed.length === 0 &&
      plan.errors.length === 0 &&
      allDocumentsPersisted &&
      postUploadMe.ok;

    if (!uploadsReady) {
      const failureMessages = [
        ...new Set(documentsFailed.map((failure) => failure.message).filter(Boolean)),
      ];
      if (profilePictureError) failureMessages.push(profilePictureError);
      if (!postUploadMe.ok) {
        failureMessages.push(
          postUploadMe.message ?? 'Could not refresh the driver profile after document upload.',
        );
      } else if (!allDocumentsPersisted) {
        failureMessages.push(
          'The upload response succeeded, but document persistence could not be confirmed through GET /me.',
        );
      }
      if (input.requireProfilePhoto === true && !profilePictureUploaded) {
        failureMessages.push('A profile picture is required before final registration submission.');
      }
      const approvalStatus = profile ? inferApprovalStatus(profile) : null;
      const dutyStatus = profile ? inferDutyStatus(profile) : null;
      if (typeof __DEV__ !== 'undefined' && __DEV__) {
        console.info('[driver-api-registration-flow]', {
          registrationSaved: registration.ok || alreadySubmittedOnServer,
          profilePictureUploaded,
          profilePictureErrorCode,
          documentsUploaded,
          documentsFailed: documentsFailed.length,
          persistenceConfirmed: allDocumentsPersisted && postUploadMe.ok,
          submissionConfirmed: false,
          note: 'final submit skipped — uploads incomplete or unconfirmed',
        });
      }
      return {
        ok: false,
        submissionConfirmed: false,
        submissionErrorCode: null,
        profilePictureUploaded,
        profilePictureNeedsReselection,
        profilePictureError,
        profilePictureErrorCode,
        message: failureMessages.filter(Boolean).join(' ') || 'Registration uploads are incomplete.',
        errorCode:
          plan.errors[0]?.errorCode ??
          documentBatchErrorCode ??
          (receipt && !allDocumentsPersisted ? 'DOCUMENT_PERSISTENCE_UNCONFIRMED' : null) ??
          profilePictureErrorCode ??
          (!postUploadMe.ok ? postUploadMe.errorCode ?? 'PROFILE_REFRESH_FAILED' : null) ??
          'REGISTRATION_UPLOADS_INCOMPLETE',
        registrationOk: registration.ok || alreadySubmittedOnServer,
        documentsUploaded,
        documentsUploadedSlots,
        documentsFailed,
        documentsNeedingReselection,
        profile,
        approvalStatus,
        dutyStatus,
        registrationStatus: profile?.registrationStatus ?? null,
        missingFields: [],
        redirectTo: null,
      };
    }

    let submissionConfirmed = false;
    let submissionErrorCode: string | null = null;
    let submissionMessage: string | null = null;
    let finalSubmitStatuses = readRegistrationSaveStatuses(null);

    const alreadySubmittedAfterUploads = isRegistrationStatusSubmitted(profile?.registrationStatus);
    if (alreadySubmittedOnServer || alreadySubmittedAfterUploads || lastSuccessfulSubmitKey === saveKey) {
      submissionConfirmed = isRegistrationStatusSubmitted(profile?.registrationStatus);
      if (!submissionConfirmed) {
        // Session remembered submit but /me lagged — refresh once more.
        const verifyMe = await fetchDriverMe();
        if (verifyMe.ok) {
          profile = mapDriverMeProfile(verifyMe.body);
          submissionConfirmed = isRegistrationStatusSubmitted(profile.registrationStatus);
        }
      }
      if (submissionConfirmed) {
        lastSuccessfulSubmitKey = saveKey;
        if (typeof __DEV__ !== 'undefined' && __DEV__) {
          console.info('[driver-api-registration-flow]', {
            note: 'Skipped duplicate final submit — RegistrationStatus already submitted',
          });
        }
      } else {
        submissionErrorCode = 'REGISTRATION_SUBMIT_PERSISTENCE_UNCONFIRMED';
        submissionMessage =
          'A previous submission could not be confirmed on GET /me. Tap Submit for approval again.';
      }
    } else {
      const finalSubmit = await submitDriverRegistration(input.draft, { action: 'submit' });
      finalSubmitStatuses = readRegistrationSaveStatuses(finalSubmit.body);
      captureContractShape({
        endpoint: 'POST /api/driver/v1/registration',
        httpStatus: finalSubmit.status,
        success: finalSubmit.ok,
        body: finalSubmit.body,
        notes: [
          'action=submit',
          `submit.approvalStatus=${finalSubmitStatuses.approvalStatus ?? '—'}`,
          `submit.registrationStatus=${finalSubmitStatuses.registrationStatus ?? '—'}`,
        ],
      });

      if (!finalSubmit.ok) {
        submissionErrorCode = finalSubmit.errorCode ?? 'REGISTRATION_SUBMIT_FAILED';
        submissionMessage =
          finalSubmit.message ??
          'Final registration submission failed. Your draft and uploaded documents were kept.';
        if (finalSubmit.status === 401 || finalSubmit.errorCode === 'TOKEN_INVALID') {
          submissionMessage =
            'Session renewed, but final submission was not retried. Tap Submit for approval again.';
        }
      } else if (!isRegistrationStatusSubmitted(finalSubmitStatuses.registrationStatus)) {
        submissionErrorCode = 'REGISTRATION_SUBMIT_STATUS_MISMATCH';
        submissionMessage =
          'The server accepted the request but did not return registrationStatus "submitted".';
      } else {
        const verifyMe = await fetchDriverMe();
        captureContractShape({
          endpoint: 'GET /api/driver/v1/me',
          httpStatus: verifyMe.status,
          success: verifyMe.ok,
          body: verifyMe.body,
          notes: ['post-final-submit'],
        });
        if (!verifyMe.ok) {
          submissionErrorCode = verifyMe.errorCode ?? 'PROFILE_REFRESH_FAILED';
          submissionMessage =
            verifyMe.message ??
            'Submission may have succeeded, but GET /me could not confirm RegistrationStatus.';
        } else {
          profile = mapDriverMeProfile(verifyMe.body);
          if (!isRegistrationStatusSubmitted(profile.registrationStatus)) {
            submissionErrorCode = 'REGISTRATION_SUBMIT_PERSISTENCE_UNCONFIRMED';
            submissionMessage =
              'Submit returned registrationStatus "submitted", but GET /me still shows a different RegistrationStatus.';
          } else {
            submissionConfirmed = true;
            lastSuccessfulSubmitKey = saveKey;
          }
        }
      }
    }

    // Prefer /me. RegistrationStatus=submitted + ApprovalStatus=unregistered → pending_approval
    // via inferApprovalStatus (controller does not update ApprovalStatus on submit).
    const approvalStatus = profile ? inferApprovalStatus(profile) : null;
    const dutyStatus = profile ? inferDutyStatus(profile) : null;
    const registrationStatus = profile?.registrationStatus ?? null;
    const ok = submissionConfirmed;

    if (typeof __DEV__ !== 'undefined' && __DEV__) {
      console.info('[driver-api-registration-flow]', {
        registrationSaved: registration.ok || alreadySubmittedOnServer,
        profilePictureUploaded,
        documentsUploaded,
        documentsFailed: documentsFailed.length,
        persistenceConfirmed: allDocumentsPersisted,
        submissionConfirmed,
        submitRegistrationStatus: finalSubmitStatuses.registrationStatus,
        meRegistrationStatus: registrationStatus,
        meApprovalStatus: profile?.approvalStatus ?? null,
        inferredApprovalStatus: approvalStatus,
        note: 'submit confirmation uses registrationStatus=submitted; save approvalStatus=pending is ignored',
      });
    }

    return {
      ok,
      submissionConfirmed,
      submissionErrorCode,
      profilePictureUploaded,
      profilePictureNeedsReselection,
      profilePictureError,
      profilePictureErrorCode,
      message: ok
        ? null
        : submissionMessage ?? 'Final registration submission was not confirmed.',
      errorCode: ok ? null : submissionErrorCode,
      registrationOk: registration.ok || alreadySubmittedOnServer,
      documentsUploaded,
      documentsUploadedSlots,
      documentsFailed,
      documentsNeedingReselection,
      profile,
      approvalStatus,
      dutyStatus,
      registrationStatus,
      missingFields: [],
      redirectTo: null,
    };
  } finally {
    liveRegistrationInFlight = false;
  }
}
