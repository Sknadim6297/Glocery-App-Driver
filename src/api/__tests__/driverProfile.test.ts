import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  inferApprovalStatus,
  inferDutyStatus,
  mapDriverMeProfile,
} from '../auth/driverProfile';
import { getRegistrationFieldGaps } from '../auth/registrationGaps';
import {
  buildRegistrationCandidateBody,
  getRegistrationPayloadGaps,
  mergeRegistrationVehicleFields,
} from '../auth/registrationClient';
import { inventoryResponseShape } from '../auth/responseShape';

describe('driverProfile mapping', () => {
  it('maps nested driver object without inventing missing flags', () => {
    const profile = mapDriverMeProfile({
      Status: 'Success',
      driver: {
        driverId: 'DRV-1',
        approvalStatus: 'PendingApproval',
        dutyStatus: 'CheckedOut',
        registrationComplete: false,
      },
    });
    assert.equal(profile.driverId, 'DRV-1');
    assert.equal(profile.registrationComplete, false);
    assert.equal(inferApprovalStatus(profile), 'pending_approval');
    assert.equal(inferDutyStatus(profile), 'checked_out');
  });

  it('maps live verify-otp driver payload (Message Verified, no Status)', () => {
    const profile = mapDriverMeProfile({
      Message: 'Verified',
      accessToken: 'redacted',
      refreshToken: 'redacted',
      expiresInSeconds: 3600,
      driver: {
        driverId: 'DRV71FBFC30F950',
        approvalStatus: 'unregistered',
        dutyStatus: 'checked_out',
        mobile: '9876543210',
        displayName: '',
      },
    });
    assert.equal(profile.driverId, 'DRV71FBFC30F950');
    assert.equal(profile.approvalStatus, 'unregistered');
    assert.equal(inferApprovalStatus(profile), 'unregistered');
    assert.equal(inferDutyStatus(profile), 'checked_out');
  });

  it('maps live /me PascalCase RegistrationStatus draft as unregistered', () => {
    const profile = mapDriverMeProfile({
      Status: 'Success',
      Message: 'OK',
      driver: {
        DriverId: 'DRV5B8B3C19D7C3',
        ApprovalStatus: 'unregistered',
        DutyStatus: 'checked_out',
        RegistrationStatus: 'draft',
        FullName: null,
        Mobile: '9876543210',
      },
    });
    assert.equal(profile.driverId, 'DRV5B8B3C19D7C3');
    assert.equal(profile.registrationStatus, 'draft');
    assert.equal(inferApprovalStatus(profile), 'unregistered');
  });

  it('maps RegistrationStatus submitted to pending_approval', () => {
    const profile = mapDriverMeProfile({
      driver: {
        DriverId: 'DRV1',
        ApprovalStatus: 'unregistered',
        RegistrationStatus: 'submitted',
        DutyStatus: 'checked_out',
      },
    });
    assert.equal(inferApprovalStatus(profile), 'pending_approval');
  });

  it('maps ApprovalStatus pending even when RegistrationStatus is still draft', () => {
    const profile = mapDriverMeProfile({
      driver: {
        DriverId: 'DRV1',
        ApprovalStatus: 'pending',
        RegistrationStatus: 'draft',
        DutyStatus: 'checked_out',
        Documents: [{ DocumentType: 'id_front' }],
      },
    });
    assert.equal(profile.documentsCount, 1);
    assert.equal(inferApprovalStatus(profile), 'pending_approval');
  });

  it('keeps storeId null when live /me returns StoreId null (no invented default)', () => {
    const profile = mapDriverMeProfile({
      Status: 'Success',
      driver: {
        DriverId: 'DRV5B8B3C19D7C3',
        ApprovalStatus: 'approved',
        RegistrationStatus: 'submitted',
        DutyStatus: 'checked_out',
        StoreId: null,
      },
    });
    assert.equal(inferApprovalStatus(profile), 'approved');
    assert.equal(profile.storeId, null);
  });

  it('maps flat StoreId and nested assignedStore.storeId without inventing values', () => {
    const flat = mapDriverMeProfile({
      driver: {
        DriverId: 'DRV1',
        ApprovalStatus: 'approved',
        StoreId: 156974,
      },
    });
    assert.equal(flat.storeId, '156974');

    const nested = mapDriverMeProfile({
      driver: {
        DriverId: 'DRV2',
        ApprovalStatus: 'approved',
        assignedStore: { storeId: 'store-mayapur-hub-01', name: 'Mayapur Bazaar Hub' },
      },
    });
    assert.equal(nested.storeId, 'store-mayapur-hub-01');
    assert.equal(nested.storeName, 'Mayapur Bazaar Hub');
  });

  it('maps approved live /me vehicle and document fields without dummy values', () => {
    const profile = mapDriverMeProfile({
      Status: 'Success',
      driver: {
        DriverId: 'DRV5B8B3C19D7C3',
        ApprovalStatus: 'approved',
        ApprovalUpdatedAtUtc: '2026-12-05T09:42:51',
        FullName: 'Sk Nadim',
        Mobile: '********18',
        RegistrationStatus: 'submitted',
        StoreId: null,
        VehicleType: 'Bicycle',
        VehicleRegistrationNumber: '',
        documents: {
          aadhaar_front: { Status: 'submitted' },
          aadhaar_back: { Status: 'submitted' },
        },
      },
    });
    assert.equal(profile.fullName, 'Sk Nadim');
    assert.equal(profile.vehicleType, 'Bicycle');
    assert.equal(profile.vehicleRegistrationNumber, null);
    assert.equal(profile.profilePictureUrl, null);
    assert.equal(profile.dateOfBirth, null);
    assert.equal(profile.addressLine, null);
    assert.equal(profile.documents.length, 2);
    assert.equal(profile.approvalUpdatedAt, '2026-12-05T09:42:51');
  });

  it('redacts secret keys in shape inventory', () => {
    const shape = inventoryResponseShape({
      Status: 'Success',
      accessToken: 'secret-value',
      mobile: '9876543210',
      expiresInSeconds: 3600,
    });
    assert.equal(shape.kind, 'object');
    if (shape.kind !== 'object') return;
    assert.deepEqual(shape.keys.accessToken, { kind: 'string', redacted: true });
    assert.deepEqual(shape.keys.mobile, { kind: 'string', redacted: true });
    assert.deepEqual(shape.keys.expiresInSeconds, { kind: 'number' });
  });
});

describe('registration candidate body', () => {
  it('builds confirmed nested save contract from form values', () => {
    const body = buildRegistrationCandidateBody({
      firstName: 'Rahul',
      middleName: '',
      lastName: 'Sen',
      gender: 'male',
      dateOfBirth: '1995-04-12',
      houseNumber: '12',
      buildingName: 'Gouranga Road',
      landmark: 'Near Market',
      city: 'Mayapur',
      state: 'West Bengal',
      pincode: '741313',
      vehicleType: 'motorcycle',
      vehicleRegistrationNumber: 'WB52AB1234',
    });
    assert.equal(body.action, 'save');
    assert.equal(
      buildRegistrationCandidateBody(
        {
          firstName: 'Rahul',
          middleName: '',
          lastName: 'Sen',
          gender: 'male',
          dateOfBirth: '1995-04-12',
          houseNumber: '12',
          buildingName: 'Gouranga Road',
          landmark: 'Near Market',
          city: 'Mayapur',
          state: 'West Bengal',
          pincode: '741313',
          vehicleType: 'motorcycle',
          vehicleRegistrationNumber: 'WB52AB1234',
        },
        'submit',
      ).action,
      'submit',
    );
    assert.equal(body.fullName, 'Rahul Sen');
    assert.equal(body.dateOfBirth, '1995-04-12');
    assert.equal(body.gender, 'Male');
    assert.equal(body.vehicleType, 'Bike');
    assert.equal(body.vehicleRegistrationNumber, 'WB52AB1234');
    assert.deepEqual(body.address, {
      line1: '12, Gouranga Road',
      line2: 'Near Market',
      city: 'Mayapur',
      state: 'West Bengal',
      pincode: '741313',
    });
    assert.equal(body.FullName, undefined);
    assert.equal(body.DOB, undefined);
    assert.equal(body.Address, undefined);
  });

  it('does not let empty snapshot registrationNumber mask draft VRN', () => {
    const merged = mergeRegistrationVehicleFields({
      snapshotVehicleType: null,
      snapshotRegistrationNumber: '',
      draftVehicleType: 'scooter',
      draftRegistrationNumber: 'WB52AB1234',
    });
    assert.equal(merged.vehicleType, 'scooter');
    assert.equal(merged.vehicleRegistrationNumber, 'WB52AB1234');
    const body = buildRegistrationCandidateBody({
      firstName: 'Rahul',
      middleName: '',
      lastName: 'Sen',
      gender: 'male',
      dateOfBirth: '1995-04-12',
      houseNumber: '12',
      buildingName: 'Gouranga Road',
      landmark: '',
      city: 'Mayapur',
      state: 'West Bengal',
      pincode: '741313',
      ...merged,
    });
    assert.equal(body.vehicleType, 'Scooter');
    assert.equal(body.vehicleRegistrationNumber, 'WB52AB1234');
  });

  it('omits vehicleRegistrationNumber when empty and flags motor gap', () => {
    const draft = {
      firstName: 'Rahul',
      middleName: '',
      lastName: 'Sen',
      gender: 'male' as const,
      dateOfBirth: '1995-04-12',
      houseNumber: '12',
      buildingName: 'Gouranga Road',
      landmark: '',
      city: 'Mayapur',
      state: 'West Bengal',
      pincode: '741313',
      vehicleType: 'motorcycle',
      vehicleRegistrationNumber: '  ',
    };
    const body = buildRegistrationCandidateBody(draft);
    assert.equal(body.vehicleRegistrationNumber, undefined);
    assert.ok(getRegistrationPayloadGaps(draft).includes('vehicle registration number'));
    assert.ok(
      getRegistrationFieldGaps(draft).some((g) => g.field === 'vehicle registration number'),
    );
  });

  it('reports payload gaps for incomplete live drafts', () => {
    const draft = {
      firstName: '',
      middleName: '',
      lastName: '',
      gender: 'male' as const,
      dateOfBirth: '',
      houseNumber: '',
      buildingName: '',
      landmark: '',
      city: '',
      state: '',
      pincode: '',
      vehicleType: '',
      vehicleRegistrationNumber: '',
    };
    const gaps = getRegistrationPayloadGaps(draft);
    assert.ok(gaps.includes('first name'));
    assert.ok(gaps.includes('date of birth (YYYY-MM-DD)'));
    assert.ok(gaps.includes('pincode'));
    assert.ok(gaps.includes('vehicle type'));
    const detailed = getRegistrationFieldGaps(draft, {
      requireProfilePhoto: true,
      hasProfilePhoto: false,
    });
    assert.equal(detailed[0]?.href, '/basic-details');
    assert.ok(detailed.some((g) => g.field === 'profile photo'));
  });
});
