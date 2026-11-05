import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { ChoiceChip } from '@/components/onboarding/ChoiceChip';
import { OnboardingShell } from '@/components/onboarding/OnboardingShell';
import { UploadSlot } from '@/components/onboarding/UploadSlot';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { colors, fonts, space, typeScale } from '@/constants/theme';

type IdProof = 'aadhar' | 'voter';

/**
 * Onboarding documents — step 3 (signup flow).
 * Authenticated verification hub lives at `/documents`.
 */
export default function DocumentsScreen() {
  const [idProof, setIdProof] = useState<IdProof>('aadhar');
  const [frontUploaded, setFrontUploaded] = useState(false);
  const [backUploaded, setBackUploaded] = useState(false);

  function onContinue() {
    router.push('/profile-upload');
  }

  return (
    <OnboardingShell
      step={3}
      title="Upload your documents"
      subtitle="Add a clear photo of both sides of your ID proof.">
      <View style={styles.block}>
        <Text style={styles.label}>Identity proof</Text>
        <View style={styles.row}>
          <ChoiceChip
            label="Aadhaar card"
            selected={idProof === 'aadhar'}
            onPress={() => setIdProof('aadhar')}
            testID="doc-aadhar"
          />
          <ChoiceChip
            label="Voter ID"
            selected={idProof === 'voter'}
            onPress={() => setIdProof('voter')}
            testID="doc-voter"
          />
        </View>
      </View>

      <View style={styles.block}>
        <Text style={styles.label}>Front side</Text>
        <UploadSlot
          label="Upload front photo"
          uploaded={frontUploaded}
          onPress={() => setFrontUploaded(true)}
          testID="doc-upload-front"
        />
      </View>

      <View style={styles.block}>
        <Text style={styles.label}>Back side</Text>
        <UploadSlot
          label="Upload back photo"
          uploaded={backUploaded}
          onPress={() => setBackUploaded(true)}
          testID="doc-upload-back"
        />
      </View>

      <PrimaryButton
        label="Continue"
        onPress={onContinue}
        accessibilityLabel="Continue"
        testID="documents-continue"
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
