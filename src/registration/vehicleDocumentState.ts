import {
  MOTOR_DOCUMENT_SLOT_IDS,
  resolveVehicleDocumentRules,
  type DocumentFileStatus,
  type DocumentSlotId,
  type ElectricScooterCategory,
  type IdentityProofType,
  type VehicleType,
} from '@/constants/vehicleDocuments';

export type LocalDocumentFile = {
  name: string;
  uri: string;
  mimeType: string;
  sizeBytes?: number;
  status: Exclude<DocumentFileStatus, 'empty'>;
  selectedAt: string;
  /** True when the cached/owned file is missing and must be picked again. */
  needsReselection?: boolean;
  /**
   * Verified raw Base64 captured at pick time (Android Expo Go safe path).
   * Prefer this for upload when DocumentPicker cache URIs are not FS-readable.
   */
  uploadBase64?: string;
};

export type RegistrationDocumentsSnapshot = {
  vehicleType: VehicleType | null;
  electricCategory: ElectricScooterCategory | null;
  identityProof: IdentityProofType;
  registrationNumber: string;
  licenceExpiry: string;
  insuranceExpiry: string;
  brandModel: string;
  files: Partial<Record<DocumentSlotId, LocalDocumentFile | null>>;
  profilePictureUploaded?: boolean;
  submittedAt: string | null;
};

export type FieldErrors = Partial<
  Record<
    | DocumentSlotId
    | 'vehicleType'
    | 'electricCategory'
    | 'registrationNumber'
    | 'licenceExpiry'
    | 'insuranceExpiry'
    | 'form',
    string
  >
>;

export function createEmptyRegistrationDocuments(): RegistrationDocumentsSnapshot {
  return {
    vehicleType: null,
    electricCategory: null,
    identityProof: 'aadhaar',
    registrationNumber: '',
    licenceExpiry: '',
    insuranceExpiry: '',
    brandModel: '',
    files: {},
    profilePictureUploaded: false,
    submittedAt: null,
  };
}

function isFilled(file: LocalDocumentFile | null | undefined): boolean {
  return Boolean(file && (file.status === 'local_selected' || file.status === 'submitted'));
}

/** Parse YYYY-MM-DD or DD/MM/YYYY into a Date at local midnight; null if invalid. */
export function parseDocumentDate(value: string): Date | null {
  const raw = value.trim();
  if (!raw) return null;

  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    const date = new Date(year, month - 1, day);
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
      return null;
    }
    return date;
  }

  const dmy = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(raw);
  if (dmy) {
    const day = Number(dmy[1]);
    const month = Number(dmy[2]);
    const year = Number(dmy[3]);
    const date = new Date(year, month - 1, day);
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
      return null;
    }
    return date;
  }

  return null;
}

export function isExpiryValid(value: string, today = new Date()): boolean {
  const date = parseDocumentDate(value);
  if (!date) return false;
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return date.getTime() >= startOfToday.getTime();
}

export function normalizeRegistrationNumber(value: string): string {
  return value.replace(/\s+/g, '').toUpperCase();
}

/** Indian-style plate: 2 letters + 1–2 digits + 1–3 letters + 1–4 digits (simplified). */
export function isRegistrationNumberValid(value: string): boolean {
  const normalized = normalizeRegistrationNumber(value);
  return /^[A-Z]{2}[0-9]{1,2}[A-Z]{1,3}[0-9]{1,4}$/.test(normalized);
}

/**
 * When vehicle type changes, drop motor docs that no longer apply.
 * Identity + profile files are preserved.
 */
export function applyVehicleTypeChange(
  state: RegistrationDocumentsSnapshot,
  nextType: VehicleType,
): RegistrationDocumentsSnapshot {
  const rules = resolveVehicleDocumentRules({
    vehicleType: nextType,
    electricCategory: nextType === 'electric_scooter' ? state.electricCategory : null,
  });

  const allowed = new Set(rules?.documents.map((doc) => doc.id) ?? []);
  allowed.add('profile_photo');

  const files: RegistrationDocumentsSnapshot['files'] = {};
  for (const [key, value] of Object.entries(state.files) as [
    DocumentSlotId,
    LocalDocumentFile | null | undefined,
  ][]) {
    if (allowed.has(key) || key === 'profile_photo') {
      files[key] = value ?? null;
    }
  }

  const motorRequired = Boolean(
    rules?.fields.requiresRegistrationNumber ||
      rules?.fields.requiresLicenceExpiry ||
      rules?.fields.requiresInsuranceExpiry,
  );

  return {
    ...state,
    vehicleType: nextType,
    electricCategory: nextType === 'electric_scooter' ? state.electricCategory : null,
    registrationNumber: motorRequired ? state.registrationNumber : '',
    licenceExpiry: motorRequired ? state.licenceExpiry : '',
    insuranceExpiry: motorRequired ? state.insuranceExpiry : '',
    brandModel: rules?.fields.allowsOptionalBrandModel ? state.brandModel : '',
    files,
    submittedAt: null,
  };
}

export function applyElectricCategoryChange(
  state: RegistrationDocumentsSnapshot,
  category: ElectricScooterCategory,
): RegistrationDocumentsSnapshot {
  if (state.vehicleType !== 'electric_scooter') return state;

  const rules = resolveVehicleDocumentRules({
    vehicleType: 'electric_scooter',
    electricCategory: category,
  });
  const allowed = new Set(rules?.documents.map((doc) => doc.id) ?? []);
  allowed.add('profile_photo');

  const files: RegistrationDocumentsSnapshot['files'] = {};
  for (const [key, value] of Object.entries(state.files) as [
    DocumentSlotId,
    LocalDocumentFile | null | undefined,
  ][]) {
    if (allowed.has(key) || key === 'profile_photo') {
      files[key] = value ?? null;
    } else if ((MOTOR_DOCUMENT_SLOT_IDS as readonly string[]).includes(key)) {
      // Drop motor docs when switching to exempt
      continue;
    } else {
      files[key] = value ?? null;
    }
  }

  const motorRequired = Boolean(rules?.fields.requiresRegistrationNumber);

  return {
    ...state,
    electricCategory: category,
    registrationNumber: motorRequired ? state.registrationNumber : '',
    licenceExpiry: motorRequired ? state.licenceExpiry : '',
    insuranceExpiry: motorRequired ? state.insuranceExpiry : '',
    brandModel: rules?.fields.allowsOptionalBrandModel ? state.brandModel : '',
    files,
    submittedAt: null,
  };
}

export function setDocumentFile(
  state: RegistrationDocumentsSnapshot,
  slotId: DocumentSlotId,
  file: LocalDocumentFile | null,
): RegistrationDocumentsSnapshot {
  return {
    ...state,
    files: {
      ...state.files,
      [slotId]: file,
    },
    submittedAt: null,
  };
}

export type ValidateOptions = {
  requireProfilePhoto?: boolean;
  today?: Date;
};

/**
 * Validate vehicle + document snapshot against centralized rules.
 */
export function validateRegistrationDocuments(
  state: RegistrationDocumentsSnapshot,
  options: ValidateOptions = {},
): { ok: true } | { ok: false; errors: FieldErrors } {
  const errors: FieldErrors = {};
  const today = options.today ?? new Date();

  if (!state.vehicleType) {
    errors.vehicleType = 'Select your delivery vehicle.';
    return { ok: false, errors };
  }

  const rules = resolveVehicleDocumentRules({
    vehicleType: state.vehicleType,
    electricCategory: state.electricCategory,
  });

  if (!rules) {
    errors.form = 'Unable to resolve document requirements.';
    return { ok: false, errors };
  }

  if (rules.fields.requiresElectricCategory && !state.electricCategory) {
    errors.electricCategory = 'Select whether this e-scooter is registered or legally exempt.';
  }

  for (const doc of rules.documents) {
    if (!doc.required) continue;
    if (!isFilled(state.files[doc.id])) {
      errors[doc.id] = `Upload ${doc.label.toLowerCase()}.`;
    }
  }

  if (options.requireProfilePhoto && !isFilled(state.files.profile_photo)) {
    errors.profile_photo = 'Upload a clear profile photo.';
  }

  if (rules.fields.requiresRegistrationNumber) {
    if (!state.registrationNumber.trim()) {
      errors.registrationNumber = 'Enter the vehicle registration number.';
    } else if (!isRegistrationNumberValid(state.registrationNumber)) {
      errors.registrationNumber = 'Enter a valid registration number (e.g. WB26AB1234).';
    }
  }

  if (rules.fields.requiresLicenceExpiry) {
    if (!state.licenceExpiry.trim()) {
      errors.licenceExpiry = 'Enter driving licence expiry date.';
    } else if (!isExpiryValid(state.licenceExpiry, today)) {
      errors.licenceExpiry = 'Licence expiry must be today or a future date (YYYY-MM-DD or DD/MM/YYYY).';
    }
  }

  if (rules.fields.requiresInsuranceExpiry) {
    if (!state.insuranceExpiry.trim()) {
      errors.insuranceExpiry = 'Enter insurance expiry date.';
    } else if (!isExpiryValid(state.insuranceExpiry, today)) {
      errors.insuranceExpiry = 'Insurance expiry must be today or a future date (YYYY-MM-DD or DD/MM/YYYY).';
    }
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }
  return { ok: true };
}

/** Mark currently selected files as submitted (still not verified). */
export function markDocumentsSubmitted(
  state: RegistrationDocumentsSnapshot,
  submittedAt = new Date().toISOString(),
): RegistrationDocumentsSnapshot {
  const files: RegistrationDocumentsSnapshot['files'] = {};
  for (const [key, value] of Object.entries(state.files) as [
    DocumentSlotId,
    LocalDocumentFile | null | undefined,
  ][]) {
    if (!value) {
      files[key] = null;
      continue;
    }
    files[key] = {
      ...value,
      status: 'submitted',
    };
  }
  return {
    ...state,
    files,
    submittedAt,
  };
}

export function getDocumentDisplayStatus(
  file: LocalDocumentFile | null | undefined,
): DocumentFileStatus {
  if (!file) return 'empty';
  return file.status;
}
