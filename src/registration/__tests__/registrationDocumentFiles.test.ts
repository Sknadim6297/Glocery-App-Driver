import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { stripDataUriBase64Prefix } from '../../api/auth/registrationClient';
import { documentSlotLabel } from '../../constants/vehicleDocuments';
import { dumpFsError, readLocalUriAsBase64 } from '../androidLocalFileBytes';
import {
  isRegistrationOwnedDocumentUri,
  readOwnedRegistrationDocumentBase64,
} from '../registrationDocumentFiles';

describe('registration document files', () => {
  it('detects owned session URIs', () => {
    assert.equal(
      isRegistrationOwnedDocumentUri(
        'file:///data/user/0/host.exp.exponent/files/registration-docs/1-id_front.pdf',
      ),
      true,
    );
    assert.equal(
      isRegistrationOwnedDocumentUri(
        'file:///data/user/0/host.exp.exponent/cache/DocumentPicker/x.pdf',
      ),
      false,
    );
  });

  it('reads data-URI Base64 without prefix', async () => {
    const raw =
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const encoded = await readOwnedRegistrationDocumentBase64(`data:image/png;base64,${raw}`);
    assert.equal(encoded.ok, true);
    if (!encoded.ok) return;
    assert.equal(encoded.base64, raw);
    assert.equal(encoded.partMode, 'android-safe:data-uri');
  });

  it('prefers cached Base64 over URI when provided', async () => {
    const raw = 'YWJjMTIz';
    const encoded = await readOwnedRegistrationDocumentBase64(
      'local://image/missing.jpg',
      raw,
    );
    assert.equal(encoded.ok, true);
    if (!encoded.ok) return;
    assert.equal(encoded.base64, raw);
    assert.equal(encoded.partMode, 'cached-base64-text');
  });

  it('dumps full FS error cause without truncation', () => {
    const err = new Error(
      "Call to function 'ExponentFileSystem.readAsStringAsync' has been rejected. → Caused by: java.io.IOException: Location 'file:///data/user/0/host.exp.exponent/cache/DocumentPicker/abc.jpg' isn't readable",
    );
    (err as Error & { cause: Error }).cause = new Error(
      "java.io.IOException: Location 'file:///data/user/0/host.exp.exponent/cache/DocumentPicker/abc.jpg' isn't readable",
    );
    const dump = dumpFsError(err);
    assert.match(dump.message, /DocumentPicker\/abc\.jpg/);
    assert.match(dump.causeMessage ?? '', /isn't readable/);
  });

  it('reads data URI through android-safe reader', async () => {
    const raw = 'QQ==';
    const result = await readLocalUriAsBase64(`data:image/jpeg;base64,${raw}`);
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.base64, raw);
  });

  it('exposes friendly slot labels', () => {
    assert.equal(documentSlotLabel('id_front'), 'ID proof — front');
    assert.equal(documentSlotLabel('profile_photo'), 'Profile photo');
  });

  it('strips data-URI prefix for raw Base64', () => {
    const raw = 'abc123';
    assert.equal(stripDataUriBase64Prefix(`data:application/pdf;base64,${raw}`), raw);
  });
});
