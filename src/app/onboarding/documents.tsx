import { useEffect, useState } from 'react';
import { router } from 'expo-router';

import { mergeRegistrationVehicleFields } from '@/api/auth/registrationClient';
import { VehicleDocumentForm } from '@/components/documents/VehicleDocumentForm';
import { OnboardingShell } from '@/components/onboarding/OnboardingShell';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SKIP_REGISTRATION_VALIDATION } from '@/constants/preview';
import {
  VEHICLE_TYPE_OPTIONS,
  type VehicleType,
} from '@/constants/vehicleDocuments';
import { useRegistrationDocuments } from '@/context/RegistrationDocumentsContext';
import { useRegistrationDraft } from '@/context/RegistrationDraftContext';
import type { FieldErrors } from '@/registration/vehicleDocumentState';

/**
 * Onboarding documents — step 3.
 * Vehicle choice drives which uploads and fields appear.
 * Live auth test enforces validation so registration payloads stay complete.
 */
export default function DocumentsScreen() {
  const { snapshot, validate, setVehicleType, setRegistrationNumber } =
    useRegistrationDocuments();
  const { draft, setVehicleDetails } = useRegistrationDraft();
  const [errors, setErrors] = useState<FieldErrors>({});

  // Documents snapshot is in-memory only; restore vehicle fields from persisted draft.
  useEffect(() => {
    if (snapshot.vehicleType) return;
    const savedType = draft.vehicleType.trim() as VehicleType;
    if (!VEHICLE_TYPE_OPTIONS.some((option) => option.id === savedType)) return;
    setVehicleType(savedType);
    if (draft.vehicleRegistrationNumber.trim()) {
      setRegistrationNumber(draft.vehicleRegistrationNumber);
    }
    // One-time hydrate after mount / draft restore.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function onContinue() {
    if (!SKIP_REGISTRATION_VALIDATION) {
      const result = validate({ requireProfilePhoto: false });
      if (!result.ok) {
        setErrors(result.errors);
        return;
      }
    }
    setErrors({});
    const merged = mergeRegistrationVehicleFields({
      snapshotVehicleType: snapshot.vehicleType,
      snapshotRegistrationNumber: snapshot.registrationNumber,
      draftVehicleType: draft.vehicleType,
      draftRegistrationNumber: draft.vehicleRegistrationNumber,
    });
    setVehicleDetails(merged);
    router.push('/profile-upload');
  }

  return (
    <OnboardingShell
      step={3}
      title="Vehicle & documents"
      subtitle="Choose your delivery vehicle. Required uploads update with your selection.">
      <VehicleDocumentForm
        errors={errors}
        includeProfilePhoto={false}
        showValidationHints={!SKIP_REGISTRATION_VALIDATION}
        testIDPrefix="onboarding-docs"
      />

      <PrimaryButton
        label="Continue"
        onPress={onContinue}
        accessibilityLabel="Continue"
        testID="documents-continue"
      />
    </OnboardingShell>
  );
}
