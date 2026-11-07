import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { VehicleDocumentForm } from '@/components/documents/VehicleDocumentForm';
import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SKIP_REGISTRATION_VALIDATION } from '@/constants/preview';
import { documentStatusLabel, VEHICLE_TYPE_OPTIONS } from '@/constants/vehicleDocuments';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';
import { useRegistrationDocuments } from '@/context/RegistrationDocumentsContext';
import { getDocumentDisplayStatus } from '@/registration/vehicleDocumentState';

/** Vehicle Details — edit vehicle type and motor documents. */
export default function VehicleScreen() {
  const { snapshot, markSubmitted } = useRegistrationDocuments();
  const [savedNote, setSavedNote] = useState<string | null>(null);

  const vehicleLabel =
    VEHICLE_TYPE_OPTIONS.find((item) => item.id === snapshot.vehicleType)?.label ?? 'Not selected';

  function onSave() {
    markSubmitted();
    setSavedNote(
      'Vehicle details saved on this device. Partner verification still requires admin review after backend submission.',
    );
  }

  return (
    <DriverScreenLayout title="Vehicle Details">
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled">
        <View style={styles.summary}>
          <View style={styles.summaryHero}>
            <Text style={styles.summaryLabel}>Current vehicle</Text>
            <Text style={styles.summaryValue}>{vehicleLabel}</Text>
          </View>
          <View style={styles.summaryBody}>
            {snapshot.registrationNumber ? (
              <Text style={styles.summaryMeta}>
                Reg. {snapshot.registrationNumber.toUpperCase()}
              </Text>
            ) : null}
            {snapshot.submittedAt ? (
              <Text style={styles.summaryMeta}>
                Locally submitted · not verified by admin yet
              </Text>
            ) : (
              <Text style={styles.summaryMeta}>Draft — not submitted</Text>
            )}
          </View>
        </View>

        <VehicleDocumentForm
          errors={{}}
          includeProfilePhoto={false}
          showValidationHints={!SKIP_REGISTRATION_VALIDATION}
          testIDPrefix="vehicle-screen"
        />

        {savedNote ? <Text style={styles.note}>{savedNote}</Text> : null}

        <PrimaryButton
          label="Save vehicle details"
          onPress={onSave}
          accessibilityLabel="Save vehicle details"
          testID="vehicle-save"
        />

        <View style={styles.statusList}>
          <Text style={styles.statusHeading}>Upload status</Text>
          {(['id_front', 'id_back', 'driving_licence', 'registration_certificate', 'vehicle_insurance'] as const).map(
            (slot) => {
              const file = snapshot.files[slot];
              if (!file) return null;
              return (
                <View key={slot} style={styles.statusRow}>
                  <Text style={styles.statusLabel}>{slot.replace(/_/g, ' ')}</Text>
                  <Text style={styles.statusValue}>
                    {documentStatusLabel(getDocumentDisplayStatus(file))}
                  </Text>
                </View>
              );
            },
          )}
        </View>
      </ScrollView>
    </DriverScreenLayout>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: space.lg,
    gap: space.lg,
    paddingBottom: space.xxl,
  },
  summary: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    overflow: 'hidden',
  },
  summaryHero: {
    backgroundColor: colors.ink,
    paddingHorizontal: space.lg,
    paddingVertical: space.lg,
    gap: 4,
  },
  summaryBody: {
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    gap: 4,
  },
  summaryLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: 'rgba(255,255,255,0.72)',
  },
  summaryValue: {
    fontFamily: fonts.bold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.white,
  },
  summaryMeta: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  note: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.success,
  },
  statusList: {
    gap: space.sm,
  },
  statusHeading: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  statusRow: {
    backgroundColor: colors.white,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: space.md,
  },
  statusLabel: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.text,
    textTransform: 'capitalize',
  },
  statusValue: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
});
