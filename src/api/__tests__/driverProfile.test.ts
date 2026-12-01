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
  it('builds proposed fullName + address without fake success', () => {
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
      vehicleType: 'motorcycle',
      vehicleRegistrationNumber: 'WB52AB1234',
    });
    assert.equal(body.FullName, 'Rahul Sen');
    assert.equal(body.DOB, '1995-04-12');
    assert.equal(body.VehicleType, 'bike');
    assert.equal(body.VehicleRegistrationNumber, 'WB52AB1234');
    assert.equal(body.City, 'Mayapur');
    assert.equal(body.Pincode, '741313');
    assert.equal(body.Address, '12, Gouranga Road');
    assert.equal(body.fullName, undefined);
    assert.equal(body.address, undefined);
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
    assert.equal(body.VehicleType, 'scooter');
    assert.equal(body.VehicleRegistrationNumber, 'WB52AB1234');
  });

  it('omits VehicleRegistrationNumber when empty and flags motor gap', () => {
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
    assert.equal(body.VehicleRegistrationNumber, undefined);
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
