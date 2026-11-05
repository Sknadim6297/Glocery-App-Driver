import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { ChoiceChip } from '@/components/onboarding/ChoiceChip';
import { OnboardingShell } from '@/components/onboarding/OnboardingShell';
import { FormInput } from '@/components/ui/FormInput';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { colors, fonts, space, typeScale } from '@/constants/theme';

type Gender = 'male' | 'female';

/**
 * Basic Details — onboarding step 1.
 */
export default function BasicDetailsScreen() {
  const [firstName, setFirstName] = useState('');
  const [middleName, setMiddleName] = useState('');
  const [lastName, setLastName] = useState('');
  const [gender, setGender] = useState<Gender>('male');
  const [touched, setTouched] = useState(false);

  const firstError = touched && firstName.trim().length === 0 ? 'Enter your first name.' : null;
  const lastError = touched && lastName.trim().length === 0 ? 'Enter your last name.' : null;

  function onContinue() {
    setTouched(true);
    router.push('/address-details');
  }

  return (
    <OnboardingShell
      step={1}
      title="Enter your basic details"
      subtitle="Tell us how we should address you on deliveries.">
      <FormInput
        label="First name"
        value={firstName}
        onChangeText={setFirstName}
        placeholder="Enter first name"
        autoCapitalize="words"
        autoCorrect={false}
        error={firstError}
        testID="basic-first-name"
      />
      <FormInput
        label="Middle name (optional)"
        value={middleName}
        onChangeText={setMiddleName}
        placeholder="Enter middle name"
        autoCapitalize="words"
        autoCorrect={false}
        testID="basic-middle-name"
      />
      <FormInput
        label="Last name"
        value={lastName}
        onChangeText={setLastName}
        placeholder="Enter last name"
        autoCapitalize="words"
        autoCorrect={false}
        error={lastError}
        testID="basic-last-name"
      />

      <View style={styles.block}>
        <Text style={styles.label}>Gender</Text>
        <View style={styles.row}>
          <ChoiceChip
            label="Male"
            selected={gender === 'male'}
            onPress={() => setGender('male')}
            testID="basic-gender-male"
          />
          <ChoiceChip
            label="Female"
            selected={gender === 'female'}
            onPress={() => setGender('female')}
            testID="basic-gender-female"
          />
        </View>
      </View>

      <PrimaryButton
        label="Continue"
        onPress={onContinue}
        accessibilityLabel="Continue"
        testID="basic-continue"
      />
    </OnboardingShell>
  );
}

const styles = StyleSheet.create({
  block: {
    gap: space.sm,
  },
  label: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  row: {
    flexDirection: 'row',
    gap: space.md,
  },
});
