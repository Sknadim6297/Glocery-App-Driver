import { useState } from 'react';
import { router } from 'expo-router';

import { OnboardingShell } from '@/components/onboarding/OnboardingShell';
import { FormInput } from '@/components/ui/FormInput';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { useRegistrationDraft } from '@/context/RegistrationDraftContext';

/**
 * Address Details — onboarding step 2.
 */
export default function AddressDetailsScreen() {
  const { draft, setAddressDetails } = useRegistrationDraft();
  const [houseNumber, setHouseNumber] = useState(draft.houseNumber);
  const [buildingName, setBuildingName] = useState(draft.buildingName);
  const [landmark, setLandmark] = useState(draft.landmark);
  const [city, setCity] = useState(draft.city);
  const [stateName, setStateName] = useState(draft.state);
  const [pincode, setPincode] = useState(draft.pincode);
  const [touched, setTouched] = useState(false);

  const pinError =
    touched && !/^\d{6}$/.test(pincode.trim()) ? 'Enter a valid 6-digit pincode.' : null;

  function onContinue() {
    setTouched(true);
    if (!/^\d{6}$/.test(pincode.trim())) return;
    setAddressDetails({
      houseNumber,
      buildingName,
      landmark,
      city,
      state: stateName,
      pincode: pincode.trim(),
    });
    router.push('/onboarding/documents');
  }

  return (
    <OnboardingShell
      step={2}
      title="Current address"
      subtitle="Used for partner verification. Store linking is set by the backend after approval.">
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
      <FormInput
        label="Pincode"
        value={pincode}
        onChangeText={setPincode}
        placeholder="6-digit pincode"
        keyboardType="number-pad"
        autoCapitalize="none"
        autoCorrect={false}
        error={pinError}
        testID="address-pincode"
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
