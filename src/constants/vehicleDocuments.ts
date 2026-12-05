/**
 * Centralized vehicle → document requirement rules for MayapurBazaar Driver.
 * Frontend registration only — verification status comes from backend later.
 */

export type VehicleType = 'bicycle' | 'motorcycle' | 'scooter' | 'electric_scooter';

/** Electric scooters may be registered motor vehicles or legally exempt. */
export type ElectricScooterCategory = 'registered' | 'legally_exempt';

export type IdentityProofType = 'aadhaar' | 'voter';

export type DocumentSlotId =
  | 'id_front'
  | 'id_back'
  | 'pan'
  | 'driving_licence'
  | 'registration_certificate'
  | 'vehicle_insurance'
  | 'profile_photo';

/** Local selection lifecycle — never invent admin verification. */
export type DocumentFileStatus = 'empty' | 'local_selected' | 'submitted';

export type DocumentRequirement = {
  id: DocumentSlotId;
  label: string;
  required: boolean;
  accept: 'image' | 'image_or_pdf';
  helper?: string;
};

export type VehicleTypeOption = {
  id: VehicleType;
  label: string;
  description: string;
};

export const VEHICLE_TYPE_OPTIONS: readonly VehicleTypeOption[] = [
  {
    id: 'bicycle',
    label: 'Bicycle / Cycle',
    description: 'No driving licence or RC required',
  },
  {
    id: 'motorcycle',
    label: 'Motorcycle / Bike',
    description: 'Licence, RC and insurance required',
  },
  {
    id: 'scooter',
    label: 'Scooter',
    description: 'Licence, RC and insurance required',
  },
  {
    id: 'electric_scooter',
    label: 'Electric Scooter',
    description: 'Requirements depend on registration category',
  },
] as const;

export const ELECTRIC_SCOOTER_CATEGORY_OPTIONS = [
  {
    id: 'registered' as const,
    label: 'Registered e-scooter',
    description: 'Has number plate / RC — motor documents apply',
  },
  {
    id: 'legally_exempt' as const,
    label: 'Legally exempt',
    description: 'Low-speed exempt class — no RC / licence required',
  },
] as const;

export const IDENTITY_PROOF_OPTIONS = [
  { id: 'aadhaar' as const, label: 'Aadhaar card' },
  { id: 'voter' as const, label: 'Voter ID' },
] as const;

const IDENTITY_DOCS: DocumentRequirement[] = [
  {
    id: 'id_front',
    label: 'ID proof — front',
    required: true,
    accept: 'image_or_pdf',
    helper: 'Use Gallery or Camera for a clear JPG/PNG (PDF optional)',
  },
  {
    id: 'id_back',
    label: 'ID proof — back',
    required: true,
    accept: 'image_or_pdf',
    helper: 'Use Gallery or Camera for a clear JPG/PNG (PDF optional)',
  },
  {
    id: 'pan',
    label: 'PAN card',
    required: false,
    accept: 'image_or_pdf',
    helper: 'Optional',
  },
];

const MOTOR_DOCS: DocumentRequirement[] = [
  {
    id: 'driving_licence',
    label: 'Driving licence',
    required: true,
    accept: 'image_or_pdf',
    helper: 'Valid licence for two-wheelers',
  },
  {
    id: 'registration_certificate',
    label: 'Registration certificate (RC)',
    required: true,
    accept: 'image_or_pdf',
  },
  {
    id: 'vehicle_insurance',
    label: 'Vehicle insurance',
    required: true,
    accept: 'image_or_pdf',
    helper: 'Active policy document',
  },
];

export const PROFILE_PHOTO_REQUIREMENT: DocumentRequirement = {
  id: 'profile_photo',
  label: 'Profile photo',
  required: true,
  accept: 'image',
  helper: 'Use Gallery or Camera — clear face photo for store recognition',
};

export type VehicleFieldFlags = {
  requiresRegistrationNumber: boolean;
  requiresLicenceExpiry: boolean;
  requiresInsuranceExpiry: boolean;
  allowsOptionalBrandModel: boolean;
  requiresElectricCategory: boolean;
};

export type VehicleDocumentRuleSet = {
  vehicleType: VehicleType;
  electricCategory: ElectricScooterCategory | null;
  documents: DocumentRequirement[];
  fields: VehicleFieldFlags;
};

function motorFieldFlags(active: boolean): VehicleFieldFlags {
  return {
    requiresRegistrationNumber: active,
    requiresLicenceExpiry: active,
    requiresInsuranceExpiry: active,
    allowsOptionalBrandModel: !active,
    requiresElectricCategory: false,
  };
}

/**
 * Resolve document + field requirements for a vehicle selection.
 * Pure config — screens must not hardcode vehicle conditionals.
 */
export function resolveVehicleDocumentRules(input: {
  vehicleType: VehicleType | null;
  electricCategory: ElectricScooterCategory | null;
}): VehicleDocumentRuleSet | null {
  const { vehicleType, electricCategory } = input;
  if (!vehicleType) return null;

  if (vehicleType === 'bicycle') {
    return {
      vehicleType,
      electricCategory: null,
      documents: [...IDENTITY_DOCS],
      fields: {
        requiresRegistrationNumber: false,
        requiresLicenceExpiry: false,
        requiresInsuranceExpiry: false,
        allowsOptionalBrandModel: true,
        requiresElectricCategory: false,
      },
    };
  }

  if (vehicleType === 'motorcycle' || vehicleType === 'scooter') {
    return {
      vehicleType,
      electricCategory: null,
      documents: [...IDENTITY_DOCS, ...MOTOR_DOCS],
      fields: motorFieldFlags(true),
    };
  }

  // electric_scooter — do not assume exempt
  if (!electricCategory) {
    return {
      vehicleType,
      electricCategory: null,
      documents: [...IDENTITY_DOCS],
      fields: {
        requiresRegistrationNumber: false,
        requiresLicenceExpiry: false,
        requiresInsuranceExpiry: false,
        allowsOptionalBrandModel: true,
        requiresElectricCategory: true,
      },
    };
  }

  if (electricCategory === 'legally_exempt') {
    return {
      vehicleType,
      electricCategory,
      documents: [...IDENTITY_DOCS],
      fields: {
        requiresRegistrationNumber: false,
        requiresLicenceExpiry: false,
        requiresInsuranceExpiry: false,
        allowsOptionalBrandModel: true,
        requiresElectricCategory: true,
      },
    };
  }

  return {
    vehicleType,
    electricCategory: 'registered',
    documents: [...IDENTITY_DOCS, ...MOTOR_DOCS],
    fields: {
      ...motorFieldFlags(true),
      requiresElectricCategory: true,
      allowsOptionalBrandModel: false,
    },
  };
}

export const MOTOR_DOCUMENT_SLOT_IDS: readonly DocumentSlotId[] = [
  'driving_licence',
  'registration_certificate',
  'vehicle_insurance',
] as const;

export function documentStatusLabel(status: DocumentFileStatus): string {
  switch (status) {
    case 'local_selected':
      return 'Selected on device';
    case 'submitted':
      return 'Submitted — pending review';
    default:
      return 'Not uploaded';
  }
}

/** Human label for a document slot (friendly reselection errors). */
export function documentSlotLabel(slotId: DocumentSlotId): string {
  if (slotId === PROFILE_PHOTO_REQUIREMENT.id) return PROFILE_PHOTO_REQUIREMENT.label;
  for (const doc of [...IDENTITY_DOCS, ...MOTOR_DOCS]) {
    if (doc.id === slotId) return doc.label;
  }
  return slotId.replace(/_/g, ' ');
}
