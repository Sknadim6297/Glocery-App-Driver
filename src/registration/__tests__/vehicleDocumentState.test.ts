import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { resolveVehicleDocumentRules } from '@/constants/vehicleDocuments';
import {
  applyElectricCategoryChange,
  applyVehicleTypeChange,
  createEmptyRegistrationDocuments,
  isExpiryValid,
  isRegistrationNumberValid,
  setDocumentFile,
  validateRegistrationDocuments,
  type LocalDocumentFile,
} from '@/registration/vehicleDocumentState';

function fakeFile(name = 'doc.jpg'): LocalDocumentFile {
  return {
    name,
    uri: `local://${name}`,
    mimeType: 'image/jpeg',
    status: 'local_selected',
    selectedAt: new Date().toISOString(),
  };
}

function withIdentity(state = createEmptyRegistrationDocuments()) {
  let next = setDocumentFile(state, 'id_front', fakeFile('id-front.jpg'));
  next = setDocumentFile(next, 'id_back', fakeFile('id-back.jpg'));
  return next;
}

describe('resolveVehicleDocumentRules', () => {
  it('does not require motor documents for bicycle', () => {
    const rules = resolveVehicleDocumentRules({
      vehicleType: 'bicycle',
      electricCategory: null,
    });
    assert.ok(rules);
    assert.equal(rules!.fields.requiresRegistrationNumber, false);
    assert.equal(
      rules!.documents.some((doc) => doc.id === 'driving_licence'),
      false,
    );
  });

  it('offers PAN as an optional document without changing required fields', () => {
    const rules = resolveVehicleDocumentRules({
      vehicleType: 'bicycle',
      electricCategory: null,
    });
    assert.ok(rules);
    const pan = rules!.documents.find((doc) => doc.id === 'pan');
    assert.ok(pan);
    assert.equal(pan.required, false);
    assert.equal(
      validateRegistrationDocuments(
        applyVehicleTypeChange(withIdentity(), 'bicycle'),
        { today: new Date(2026, 10, 6) },
      ).ok,
      true,
    );
  });

  it('requires motor documents for motorcycle and scooter', () => {
    for (const vehicleType of ['motorcycle', 'scooter'] as const) {
      const rules = resolveVehicleDocumentRules({
        vehicleType,
        electricCategory: null,
      });
      assert.ok(rules);
      assert.equal(rules!.fields.requiresRegistrationNumber, true);
      assert.ok(rules!.documents.some((doc) => doc.id === 'driving_licence'));
      assert.ok(rules!.documents.some((doc) => doc.id === 'registration_certificate'));
      assert.ok(rules!.documents.some((doc) => doc.id === 'vehicle_insurance'));
    }
  });

  it('requires category before motor docs for electric scooter', () => {
    const pending = resolveVehicleDocumentRules({
      vehicleType: 'electric_scooter',
      electricCategory: null,
    });
    assert.ok(pending);
    assert.equal(pending!.fields.requiresElectricCategory, true);
    assert.equal(pending!.fields.requiresRegistrationNumber, false);

    const registered = resolveVehicleDocumentRules({
      vehicleType: 'electric_scooter',
      electricCategory: 'registered',
    });
    assert.equal(registered!.fields.requiresRegistrationNumber, true);
    assert.ok(registered!.documents.some((doc) => doc.id === 'driving_licence'));

    const exempt = resolveVehicleDocumentRules({
      vehicleType: 'electric_scooter',
      electricCategory: 'legally_exempt',
    });
    assert.equal(exempt!.fields.requiresRegistrationNumber, false);
    assert.equal(
      exempt!.documents.some((doc) => doc.id === 'driving_licence'),
      false,
    );
  });
});

describe('validateRegistrationDocuments', () => {
  const today = new Date(2026, 10, 6);

  it('allows bicycle registration without licence or RC', () => {
    let state = applyVehicleTypeChange(withIdentity(), 'bicycle');
    const result = validateRegistrationDocuments(state, { today });
    assert.equal(result.ok, true);
  });

  it('requires motorcycle documents, reg number and valid expiries', () => {
    let state = applyVehicleTypeChange(withIdentity(), 'motorcycle');
    let result = validateRegistrationDocuments(state, { today });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.ok(result.errors.driving_licence);
    assert.ok(result.errors.registrationNumber);

    state = setDocumentFile(state, 'driving_licence', fakeFile('dl.jpg'));
    state = setDocumentFile(state, 'registration_certificate', fakeFile('rc.jpg'));
    state = setDocumentFile(state, 'vehicle_insurance', fakeFile('ins.jpg'));
    state = {
      ...state,
      registrationNumber: 'WB26AB1234',
      licenceExpiry: '2030-01-15',
      insuranceExpiry: '15/12/2027',
    };
    result = validateRegistrationDocuments(state, { today });
    assert.equal(result.ok, true);
  });

  it('blocks expired licence dates', () => {
    let state = applyVehicleTypeChange(withIdentity(), 'scooter');
    state = setDocumentFile(state, 'driving_licence', fakeFile('dl.jpg'));
    state = setDocumentFile(state, 'registration_certificate', fakeFile('rc.jpg'));
    state = setDocumentFile(state, 'vehicle_insurance', fakeFile('ins.jpg'));
    state = {
      ...state,
      registrationNumber: 'MH12CD9999',
      licenceExpiry: '2020-01-01',
      insuranceExpiry: '2030-01-01',
    };
    const result = validateRegistrationDocuments(state, { today });
    assert.equal(result.ok, false);
    if (!result.ok) assert.ok(result.errors.licenceExpiry);
  });

  it('handles registered vs legally exempt electric scooters', () => {
    let state = applyVehicleTypeChange(withIdentity(), 'electric_scooter');
    let result = validateRegistrationDocuments(state, { today });
    assert.equal(result.ok, false);
    if (!result.ok) assert.ok(result.errors.electricCategory);

    state = applyElectricCategoryChange(state, 'legally_exempt');
    result = validateRegistrationDocuments(state, { today });
    assert.equal(result.ok, true);

    state = applyElectricCategoryChange(state, 'registered');
    result = validateRegistrationDocuments(state, { today });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.ok(result.errors.driving_licence);
      assert.ok(result.errors.registrationNumber);
    }
  });

  it('clears irrelevant motor documents when switching to bicycle', () => {
    let state = applyVehicleTypeChange(withIdentity(), 'motorcycle');
    state = setDocumentFile(state, 'driving_licence', fakeFile('dl.jpg'));
    state = setDocumentFile(state, 'registration_certificate', fakeFile('rc.jpg'));
    state = {
      ...state,
      registrationNumber: 'WB26AB1234',
      licenceExpiry: '2030-01-01',
      insuranceExpiry: '2030-01-01',
    };
    state = applyVehicleTypeChange(state, 'bicycle');
    assert.equal(state.files.driving_licence, undefined);
    assert.equal(state.registrationNumber, '');
    assert.ok(state.files.id_front);
  });

  it('requires profile photo when asked', () => {
    const state = applyVehicleTypeChange(withIdentity(), 'bicycle');
    const result = validateRegistrationDocuments(state, {
      requireProfilePhoto: true,
      today,
    });
    assert.equal(result.ok, false);
    if (!result.ok) assert.ok(result.errors.profile_photo);
  });
});

describe('date and registration helpers', () => {
  it('validates registration numbers', () => {
    assert.equal(isRegistrationNumberValid('WB26AB1234'), true);
    assert.equal(isRegistrationNumberValid('wb 26 ab 1234'), true);
    assert.equal(isRegistrationNumberValid('1234'), false);
  });

  it('validates expiry dates', () => {
    const today = new Date(2026, 10, 6);
    assert.equal(isExpiryValid('2026-11-06', today), true);
    assert.equal(isExpiryValid('06/11/2026', today), true);
    assert.equal(isExpiryValid('2020-01-01', today), false);
    assert.equal(isExpiryValid('not-a-date', today), false);
  });
});
