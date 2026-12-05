/**
 * Maps verify-otp / GET /me success bodies into known profile fields
 * using actual backend keys only (no invented values).
 *
 * Live /me driver object (2026-12-01) uses PascalCase:
 * DriverId, ApprovalStatus, DutyStatus, Mobile, FullName, RegistrationStatus, …
 */

import type { ApprovalStatus, DutyStatus } from '@/constants/dutyDemo';

export type DriverDocumentSummary = {
  id: string;
  label: string;
  status: string | null;
};

export type DriverProfileSnapshot = {
  rawKeys: string[];
  driverId: string | null;
  mobile: string | null;
  fullName: string | null;
  displayName: string | null;
  approvalStatus: string | null;
  approvalReason: string | null;
  approvalUpdatedAt: string | null;
  dutyStatus: string | null;
  registrationStatus: string | null;
  registrationComplete: boolean | null;
  documentsComplete: boolean | null;
  documentsCount: number | null;
  documents: DriverDocumentSummary[];
  storeId: string | null;
  storeName: string | null;
  dateOfBirth: string | null;
  gender: string | null;
  addressLine: string | null;
  vehicleType: string | null;
  vehicleRegistrationNumber: string | null;
  profilePictureUrl: string | null;
  nestedDriverKeys: string[];
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function readString(record: Record<string, unknown> | null, names: string[]): string | null {
  if (!record) return null;
  for (const name of names) {
    const value = record[name];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  }
  return null;
}

function readBoolean(record: Record<string, unknown> | null, names: string[]): boolean | null {
  if (!record) return null;
  for (const name of names) {
    const value = record[name];
    if (typeof value === 'boolean') return value;
  }
  return null;
}

/**
 * Works for:
 * - verify-otp: `{ Message, accessToken, driver: { … } }`
 * - /me: `{ Status, Message, driver: { ApprovalStatus, RegistrationStatus, … } }`
 */
export function mapDriverMeProfile(body: unknown): DriverProfileSnapshot {
  const root = asRecord(body);
  const driver = asRecord(root?.driver) ?? asRecord(root?.Driver) ?? null;
  const source = driver ?? root;

  const documentsValue = source?.documents ?? source?.Documents ?? null;
  const documents = mapDriverDocuments(documentsValue);
  const documentsCount = Array.isArray(documentsValue)
    ? documentsValue.length
    : documents.length > 0
      ? documents.length
      : typeof documentsValue === 'object' && documentsValue
        ? Object.keys(documentsValue as object).length
        : null;

  const address =
    asRecord(source?.address) ??
    asRecord(source?.Address) ??
    null;

  const assignedStore =
    asRecord(source?.assignedStore) ??
    asRecord(source?.AssignedStore) ??
    asRecord(source?.store) ??
    asRecord(source?.Store) ??
    null;

  return {
    rawKeys: root ? Object.keys(root) : [],
    nestedDriverKeys: driver ? Object.keys(driver) : [],
    driverId: readString(source, ['driverId', 'DriverId', 'id', 'Id']),
    mobile: readString(source, ['mobile', 'Mobile', 'phone', 'Phone']),
    fullName: readString(source, ['fullName', 'FullName', 'name', 'Name']),
    displayName: readString(source, ['displayName', 'DisplayName']),
    approvalStatus: readString(source, ['approvalStatus', 'ApprovalStatus']),
    approvalReason: readString(source, [
      'approvalReason',
      'ApprovalReason',
      'rejectionReason',
      'RejectionReason',
      'reason',
      'Reason',
    ]),
    approvalUpdatedAt: readString(source, [
      'approvalUpdatedAt',
      'ApprovalUpdatedAt',
      'approvalUpdatedAtUtc',
      'ApprovalUpdatedAtUtc',
    ]),
    dutyStatus: readString(source, ['dutyStatus', 'DutyStatus', 'duty', 'Duty']),
    registrationStatus: readString(source, ['registrationStatus', 'RegistrationStatus']),
    registrationComplete: readBoolean(source, [
      'registrationComplete',
      'RegistrationComplete',
      'isRegistered',
      'IsRegistered',
    ]),
    documentsComplete: readBoolean(source, [
      'documentsComplete',
      'DocumentsComplete',
      'documentsSubmitted',
      'DocumentsSubmitted',
    ]),
    documentsCount,
    documents,
    storeId: resolveStoreIdFromDriverRecord(source),
    storeName: readString(assignedStore, ['name', 'Name', 'storeName', 'StoreName']),
    dateOfBirth: readString(source, [
      'dateOfBirth',
      'DateOfBirth',
      'dob',
      'DOB',
      'birthDate',
      'BirthDate',
    ]),
    gender: readString(source, ['gender', 'Gender']),
    addressLine: formatAddressLine(
      readString(source, ['addressLine', 'AddressLine', 'address', 'Address']) ??
        joinAddressParts(address),
    ),
    vehicleType: readString(source, ['vehicleType', 'VehicleType']),
    vehicleRegistrationNumber: readString(source, [
      'vehicleRegistrationNumber',
      'VehicleRegistrationNumber',
      'registrationNumber',
      'RegistrationNumber',
    ]),
    profilePictureUrl: readString(source, [
      'profilePictureUrl',
      'ProfilePictureUrl',
      'photoUrl',
      'PhotoUrl',
      'avatarUrl',
      'AvatarUrl',
      'profilePhotoUrl',
      'ProfilePhotoUrl',
    ]),
  };
}

function formatAddressLine(value: string | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.startsWith('{')) return null;
  return trimmed;
}

function joinAddressParts(address: Record<string, unknown> | null): string | null {
  if (!address) return null;
  const parts = [
    readString(address, ['line1', 'Line1', 'addressLine1', 'AddressLine1']),
    readString(address, ['line2', 'Line2', 'addressLine2', 'AddressLine2', 'landmark', 'Landmark']),
    readString(address, ['city', 'City']),
    readString(address, ['state', 'State']),
    readString(address, ['pincode', 'Pincode', 'pinCode', 'PinCode', 'postalCode']),
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : null;
}

export function mapDriverDocuments(value: unknown): DriverDocumentSummary[] {
  if (Array.isArray(value)) {
    return value
      .map((item, index) => {
        const row = asRecord(item);
        if (!row) return null;
        const label =
          readString(row, ['documentType', 'DocumentType', 'type', 'Type', 'name', 'Name']) ??
          `Document ${index + 1}`;
        const status = readString(row, ['status', 'Status']);
        const id =
          readString(row, ['id', 'Id', 'documentId', 'DocumentId']) ?? `${label}-${index}`;
        return { id, label, status };
      })
      .filter((item): item is DriverDocumentSummary => item != null);
  }

  const record = asRecord(value);
  if (!record) return [];

  return Object.entries(record).map(([key, item]) => {
    const nested = asRecord(item);
    if (nested) {
      return {
        id: key,
        label:
          readString(nested, ['documentType', 'DocumentType', 'type', 'Type', 'name', 'Name']) ??
          key,
        status: readString(nested, ['status', 'Status']),
      };
    }
    if (typeof item === 'string' && item.trim()) {
      return { id: key, label: key, status: item.trim() };
    }
    if (typeof item === 'boolean') {
      return { id: key, label: key, status: item ? 'present' : 'missing' };
    }
    return { id: key, label: key, status: item == null ? null : 'present' };
  });
}

/**
 * Authoritative home-store id from GET /me / verify-otp driver object.
 * Supports flat StoreId and nested assignedStore shapes from the proposed contract.
 * Never invents a default store — null means backend has not assigned one.
 */
export function resolveStoreIdFromDriverRecord(
  source: Record<string, unknown> | null,
): string | null {
  if (!source) return null;
  const flat = readString(source, [
    'storeId',
    'StoreId',
    'assignedStoreId',
    'AssignedStoreId',
  ]);
  if (flat) return flat;

  const nested =
    asRecord(source.assignedStore) ??
    asRecord(source.AssignedStore) ??
    asRecord(source.store) ??
    asRecord(source.Store);
  return readString(nested, ['storeId', 'StoreId', 'id', 'Id']);
}

function normalizeStatusToken(value: string): string {
  return value
    .replace(/([a-z])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
}

export function inferApprovalStatus(profile: DriverProfileSnapshot): ApprovalStatus | null {
  const approval = normalizeStatusToken(profile.approvalStatus ?? '');
  const registration = normalizeStatusToken(profile.registrationStatus ?? '');

  // Explicit approval wins when backend already decided.
  // Check "pend" before "approv" — "pending_approval" contains both substrings.
  if (approval) {
    if (approval.includes('pend')) return 'pending_approval';
    if (approval.includes('reject')) return 'rejected';
    if (approval.includes('suspend')) return 'suspended';
    if (approval.includes('approv') || approval === 'active') return 'approved';
    if (approval.includes('unregist') || approval === 'new' || approval === 'incomplete') {
      // Fall through to RegistrationStatus when still draft/unregistered.
    } else {
      return null;
    }
  }

  if (registration) {
    if (
      registration === 'draft' ||
      registration === 'incomplete' ||
      registration === 'in_progress' ||
      registration === 'started'
    ) {
      return 'unregistered';
    }
    if (
      registration === 'submitted' ||
      registration === 'pending' ||
      registration === 'pending_approval' ||
      registration === 'under_review' ||
      registration === 'review'
    ) {
      return 'pending_approval';
    }
    if (registration === 'approved' || registration === 'complete' || registration === 'completed') {
      return 'approved';
    }
  }

  if (profile.registrationComplete === false) return 'unregistered';
  if (profile.registrationComplete === true && profile.documentsComplete === false) {
    return 'unregistered';
  }
  if (profile.registrationComplete === true) return 'pending_approval';

  if (approval.includes('unregist') || approval === 'new' || approval === 'incomplete') {
    return 'unregistered';
  }
  return null;
}

export function inferDutyStatus(profile: DriverProfileSnapshot): DutyStatus | null {
  const raw = normalizeStatusToken(profile.dutyStatus ?? '');
  if (!raw) return null;
  if (
    raw.includes('check_in') ||
    raw.includes('checked_in') ||
    raw === 'on_duty' ||
    raw === 'onduty' ||
    raw === 'online'
  ) {
    return 'checked_in';
  }
  if (
    raw.includes('check_out') ||
    raw.includes('checked_out') ||
    raw === 'off_duty' ||
    raw === 'offduty' ||
    raw === 'offline'
  ) {
    return 'checked_out';
  }
  return null;
}
