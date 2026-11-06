import { router } from 'expo-router';

import { DocumentUploadCard } from '@/components/documents/DocumentUploadCard';
import { OnboardingShell } from '@/components/onboarding/OnboardingShell';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SKIP_REGISTRATION_VALIDATION } from '@/constants/preview';
import { PROFILE_PHOTO_REQUIREMENT } from '@/constants/vehicleDocuments';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useRegistrationDocuments } from '@/context/RegistrationDocumentsContext';

/**
 * Profile Upload — onboarding step 4.
 * Continue submits registration → pending approval (local preview).
 * Preview/test mode skips validation.
 */
export default function ProfileUploadScreen() {
  const { submitRegistration } = useDemoDuty();
  const { snapshot, upsertFile, markSubmitted } = useRegistrationDocuments();

  function onContinue() {
    markSubmitted();
    submitRegistration();
    router.replace('/approval/status');
  }

  return (
    <OnboardingShell
      step={4}
      title="Upload your profile photo"
      subtitle="Use a clear face photo. This helps stores recognize you.">
      <DocumentUploadCard
        requirement={PROFILE_PHOTO_REQUIREMENT}
        file={snapshot.files.profile_photo}
        error={null}
        showRequirementBadge={!SKIP_REGISTRATION_VALIDATION}
        onChange={(file) => upsertFile('profile_photo', file)}
        testID="profile-upload-box"
      />

      <PrimaryButton
        label="Submit for approval"
        onPress={onContinue}
        accessibilityLabel="Submit for approval"
        testID="profile-continue"
      />
    </OnboardingShell>
  );
}
