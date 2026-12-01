/**
 * Maps verify-otp / GET /me success bodies into known profile fields
 * using actual backend keys only (no invented values).
 *
 * Live /me driver object (2026-12-01) uses PascalCase:
 * DriverId, ApprovalStatus, DutyStatus, Mobile, FullName, RegistrationStatus, …
 */

import type { ApprovalStatus, DutyStatus } from '@/constants/dutyDemo';

export type DriverProfileSnapshot = {
  rawKeys: string[];
  driverId: string | null;
  mobile: string | null;
  fullName: string | null;
  displayName: string | null;
  approvalStatus: string | null;
  dutyStatus: string | null;
  registrationStatus: string | null;
  registrationComplete: boolean | null;
  documentsComplete: boolean | null;
  storeId: string | null;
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

  return {
    rawKeys: root ? Object.keys(root) : [],
    nestedDriverKeys: driver ? Object.keys(driver) : [],
    driverId: readString(source, ['driverId', 'DriverId', 'id', 'Id']),
    mobile: readString(source, ['mobile', 'Mobile', 'phone', 'Phone']),
    fullName: readString(source, ['fullName', 'FullName', 'name', 'Name']),
    displayName: readString(source, ['displayName', 'DisplayName']),
    approvalStatus: readString(source, ['approvalStatus', 'ApprovalStatus']),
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
    storeId: readString(source, ['storeId', 'StoreId', 'assignedStoreId', 'AssignedStoreId']),
  };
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
