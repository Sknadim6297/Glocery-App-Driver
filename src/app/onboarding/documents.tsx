import { router } from 'expo-router';

import { VehicleDocumentForm } from '@/components/documents/VehicleDocumentForm';
import { OnboardingShell } from '@/components/onboarding/OnboardingShell';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SKIP_REGISTRATION_VALIDATION } from '@/constants/preview';

/**
 * Onboarding documents — step 3.
 * Vehicle choice drives which uploads and fields appear.
 * Preview/test mode skips validation so flows can be exercised freely.
 */
export default function DocumentsScreen() {
  function onContinue() {
    router.push('/profile-upload');
  }

  return (
    <OnboardingShell
      step={3}
      title="Vehicle & documents"
      subtitle="Choose your delivery vehicle. Required uploads update automatically.">
      <VehicleDocumentForm
        errors={{}}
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
