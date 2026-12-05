import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { buildRegistrationCandidateBody } from '../auth/registrationClient';
import {
  MAYAPUR_BAZAAR_COMPANY_ID,
  registrationBodyIncludesStoreAssignment,
  resolveDutyCheckInStoreId,
} from '../auth/dutyCheckInStore';
import { resolvePostAuthDestination } from '../../navigation/accessGuard';

describe('resolveDutyCheckInStoreId', () => {
  it('fails when GET /me StoreId is null (no invented default)', () => {
    const result = resolveDutyCheckInStoreId({
      driverId: 'DRV5B8B3C19D7C3',
      storeId: null,
    });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.reason, 'missing_store_id');
      assert.match(result.message, /DRV5B8B3C19D7C3/);
      assert.match(result.message, /CompanyId is not StoreId/i);
    }
  });

  it('rejects CompanyId masquerading as StoreId', () => {
    const result = resolveDutyCheckInStoreId({
      driverId: 'DRV5B8B3C19D7C3',
      storeId: MAYAPUR_BAZAAR_COMPANY_ID,
    });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.reason, 'company_id_rejected');
    }
  });

  it('accepts only a real StoreId from /me', () => {
    const result = resolveDutyCheckInStoreId({
      driverId: 'DRV5B8B3C19D7C3',
      storeId: 'verified-from-me',
    });
    assert.deepEqual(result, { ok: true, storeId: 'verified-from-me' });
  });
});

describe('registration payload store assignment', () => {
  it('does not send storeId on confirmed registration body', () => {
    const body = buildRegistrationCandidateBody(
      {
        firstName: 'A',
        middleName: '',
        lastName: 'B',
        dateOfBirth: '1990-01-01',
        gender: 'male',
        vehicleType: 'bicycle',
        vehicleRegistrationNumber: '',
        houseNumber: '1',
        buildingName: 'Road',
        landmark: '',
        city: 'Mayapur',
        state: 'WB',
        pincode: '741313',
      },
      'submit',
    );
    assert.equal(registrationBodyIncludesStoreAssignment(body), false);
    assert.equal('storeId' in body, false);
    assert.equal('StoreId' in body, false);
  });
});

describe('approved driver journey routing', () => {
  it('sends approved checked-out drivers to Start Your Journey (approval welcome)', () => {
    assert.equal(
      resolvePostAuthDestination({
        approvalStatus: 'approved',
        dutyStatus: 'checked_out',
        onboardingBypass: false,
      }),
      '/approval/welcome',
    );
  });

  it('sends checked-in drivers to Waiting for Orders', () => {
    assert.equal(
      resolvePostAuthDestination({
        approvalStatus: 'approved',
        dutyStatus: 'checked_in',
        onboardingBypass: false,
      }),
      '/orders/new',
    );
  });
});
