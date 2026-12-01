import type { RegistrationDraftPayload } from '@/api/auth/registrationClient';
import { mapVehicleTypeForApi } from '@/api/auth/registrationClient';

export type RegistrationGapHref =
  | '/basic-details'
  | '/address-details'
  | '/onboarding/documents'
  | '/profile-upload';

export type RegistrationFieldGap = {
  field: string;
  href: RegistrationGapHref;
};

export function getRegistrationFieldGaps(
  draft: RegistrationDraftPayload,
  options?: { requireProfilePhoto?: boolean; hasProfilePhoto?: boolean },
): RegistrationFieldGap[] {
  const gaps: RegistrationFieldGap[] = [];
  const fullName = [draft.firstName, draft.middleName, draft.lastName]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(' ');

  if (!draft.firstName.trim()) gaps.push({ field: 'first name', href: '/basic-details' });
  if (!draft.lastName.trim()) gaps.push({ field: 'last name', href: '/basic-details' });
  if (!fullName && gaps.every((g) => g.href !== '/basic-details')) {
    gaps.push({ field: 'full name', href: '/basic-details' });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.dateOfBirth.trim())) {
    gaps.push({ field: 'date of birth (YYYY-MM-DD)', href: '/basic-details' });
  }
  if (!draft.houseNumber.trim() && !draft.buildingName.trim()) {
    gaps.push({ field: 'house / building', href: '/address-details' });
  }
  if (!draft.city.trim()) gaps.push({ field: 'city', href: '/address-details' });
  if (!draft.state.trim()) gaps.push({ field: 'state', href: '/address-details' });
  if (!/^\d{6}$/.test(draft.pincode.trim())) {
    gaps.push({ field: 'pincode', href: '/address-details' });
  }
  const vehicleType = mapVehicleTypeForApi(draft.vehicleType);
  if (!vehicleType) {
    gaps.push({ field: 'vehicle type', href: '/onboarding/documents' });
  } else if (
    vehicleType !== 'bicycle' &&
    !draft.vehicleRegistrationNumber.trim()
  ) {
    // Live request log omitted VehicleRegistrationNumber when empty — required for motor vehicles.
    gaps.push({ field: 'vehicle registration number', href: '/onboarding/documents' });
  }
  if (options?.requireProfilePhoto && !options.hasProfilePhoto) {
    gaps.push({ field: 'profile photo', href: '/profile-upload' });
  }
  return gaps;
}

export function formatRegistrationGapsMessage(gaps: RegistrationFieldGap[]): string {
  if (gaps.length === 0) return 'Required fields are missing.';
  return `Required fields are missing: ${gaps.map((g) => g.field).join(', ')}.`;
}
