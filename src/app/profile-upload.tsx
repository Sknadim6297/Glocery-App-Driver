import { useState } from 'react';
import { router } from 'expo-router';

import { OnboardingShell } from '@/components/onboarding/OnboardingShell';
import { UploadSlot } from '@/components/onboarding/UploadSlot';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { useDemoDuty } from '@/context/DemoDutyContext';

/**
 * Profile Upload — onboarding step 4.
 * Continue submits registration → pending approval.
 */
export default function ProfileUploadScreen() {
  const [uploaded, setUploaded] = useState(false);
  const { submitRegistration } = useDemoDuty();

  function onContinue() {
    submitRegistration();
    router.replace('/approval/status');
  }

  return (
    <OnboardingShell
      step={4}
      title="Upload your profile photo"
      subtitle="Use a clear face photo. This helps stores recognize you.">
      <UploadSlot
        label="Upload profile photo"
        uploaded={uploaded}
        onPress={() => setUploaded(true)}
        testID="profile-upload-box"
        large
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
