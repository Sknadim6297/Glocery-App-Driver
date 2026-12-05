/**
 * Duty check-in store resolution for the single-store Mayapur Bazaar deployment.
 *
 * Authoritative StoreId comes only from GET /me (Drivers.StoreId / assignedStore).
 * Never use CompanyId (e.g. products company 8787888888), demo hub ids, or invented values.
 */

import type { DriverProfileSnapshot } from '@/api/auth/driverProfile';

/** Products / company mobile is not a store primary key. */
export const MAYAPUR_BAZAAR_COMPANY_ID = '8787888888';

export type DutyCheckInStoreResolution =
  | { ok: true; storeId: string }
  | {
      ok: false;
      reason: 'missing_store_id' | 'company_id_rejected';
      message: string;
    };

/**
 * Resolve the storeId that may be sent to POST /duty/check-in.
 * Returns failure when /me has no StoreId — frontend must not invent one.
 */
export function resolveDutyCheckInStoreId(
  profile: Pick<DriverProfileSnapshot, 'storeId' | 'driverId'>,
): DutyCheckInStoreResolution {
  const storeId = profile.storeId?.trim() || '';
  if (!storeId) {
    const driverHint = profile.driverId?.trim()
      ? ` Driver ${profile.driverId.trim()} has StoreId null.`
      : '';
    return {
      ok: false,
      reason: 'missing_store_id',
      message:
        `Drivers.StoreId is missing on GET /me.${driverHint}` +
        ' Backend must persist the Mayapur Bazaar store on the driver record' +
        ' (registration submit or admin approval). CompanyId is not StoreId.' +
        ' No driver store-assignment API exists on the published Help catalog.',
    };
  }
  if (storeId === MAYAPUR_BAZAAR_COMPANY_ID) {
    return {
      ok: false,
      reason: 'company_id_rejected',
      message:
        'Refusing to use CompanyId as storeId for duty check-in. Persist Drivers.StoreId from the Stores table.',
    };
  }
  return { ok: true, storeId };
}

/** Registration payload must never invent a store assignment field. */
export function registrationBodyIncludesStoreAssignment(
  body: Record<string, unknown>,
): boolean {
  const keys = Object.keys(body);
  return keys.some((key) => {
    const normalized = key.replace(/[_-]/g, '').toLowerCase();
    return (
      normalized === 'storeid' ||
      normalized === 'assignedstoreid' ||
      normalized === 'assignedstore'
    );
  });
}
