import { useState } from 'react';
import { router } from 'expo-router';

import { OnboardingShell } from '@/components/onboarding/OnboardingShell';
import { FormInput } from '@/components/ui/FormInput';
import { PrimaryButton } from '@/components/ui/PrimaryButton';

/**
 * Address Details — onboarding step 2.
 */
export default function AddressDetailsScreen() {
  const [houseNumber, setHouseNumber] = useState('');
  const [buildingName, setBuildingName] = useState('');
  const [landmark, setLandmark] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');

  function onContinue() {
    router.push('/onboarding/documents');
  }

  return (
    <OnboardingShell
      step={2}
      title="Enter your current address"
      subtitle="Used for store assignment and partner verification.">
      <FormInput
        label="House / flat number"
        value={houseNumber}
        onChangeText={setHouseNumber}
        placeholder="e.g. 12A"
        autoCapitalize="characters"
        autoCorrect={false}
        testID="address-house-number"
      />
      <FormInput
        label="Building / street"
        value={buildingName}
        onChangeText={setBuildingName}
        placeholder="Building or street name"
        autoCapitalize="words"
        autoCorrect={false}
        testID="address-building-name"
      />
      <FormInput
        label="Landmark"
        value={landmark}
        onChangeText={setLandmark}
        placeholder="Nearby landmark"
        autoCapitalize="words"
        autoCorrect={false}
        testID="address-landmark"
      />
      <FormInput
        label="City"
        value={city}
        onChangeText={setCity}
        placeholder="Enter city"
        autoCapitalize="words"
        autoCorrect={false}
        testID="address-city"
      />
      <FormInput
        label="State"
        value={stateName}
        onChangeText={setStateName}
        placeholder="Enter state"
        autoCapitalize="words"
        autoCorrect={false}
        testID="address-state"
      />

      <PrimaryButton
        label="Continue"
        onPress={onContinue}
        accessibilityLabel="Continue"
        testID="address-continue"
      />
    </OnboardingShell>
  );
}
