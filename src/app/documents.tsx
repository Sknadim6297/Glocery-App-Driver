import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { VehicleDocumentForm } from '@/components/documents/VehicleDocumentForm';
import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SKIP_REGISTRATION_VALIDATION } from '@/constants/preview';
import {
  documentStatusLabel,
  PROFILE_PHOTO_REQUIREMENT,
  resolveVehicleDocumentRules,
  VEHICLE_TYPE_OPTIONS,
} from '@/constants/vehicleDocuments';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';
import { useRegistrationDocuments } from '@/context/RegistrationDocumentsContext';
import { getDocumentDisplayStatus } from '@/registration/vehicleDocumentState';

/**
 * Documents & Verification — authenticated account screen.
 * Same vehicle rules as onboarding; never claims admin verification locally.
 */
export default function DocumentsVerificationScreen() {
  const { snapshot, markSubmitted } = useRegistrationDocuments();
  const [note, setNote] = useState<string | null>(null);

  const rules = useMemo(
    () =>
      resolveVehicleDocumentRules({
        vehicleType: snapshot.vehicleType,
        electricCategory: snapshot.electricCategory,
      }),
    [snapshot.vehicleType, snapshot.electricCategory],
  );

  const vehicleLabel =
    VEHICLE_TYPE_OPTIONS.find((item) => item.id === snapshot.vehicleType)?.label ??
    'Select a vehicle below';

  const statusRows = useMemo(() => {
    const docs = [...(rules?.documents ?? []), PROFILE_PHOTO_REQUIREMENT];
    return docs.map((doc) => ({
      id: doc.id,
      label: doc.label,
      required: doc.required,
      status: documentStatusLabel(getDocumentDisplayStatus(snapshot.files[doc.id])),
    }));
  }, [rules, snapshot.files]);

  function onSave() {
    markSubmitted();
    setNote(
      'Documents saved on this device and marked submitted. Verification status will appear only after admin review on the backend.',
    );
  }

  return (
    <DriverScreenLayout title="Documents">
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled">
        <View style={styles.hero}>
          <Text style={styles.heroEyebrow}>Account</Text>
          <Text style={styles.heroTitle}>Documents & verification</Text>
          <Text style={styles.heroBody}>
            Requirements follow your selected vehicle ({vehicleLabel}). Uploads are local until a
            backend is connected — this app will not show fake “verified” badges.
          </Text>
        </View>

        <View style={styles.list}>
          {statusRows.map((row) => (
            <View key={row.id} style={styles.row}>
              <View style={styles.rowText}>
                <Text style={styles.label}>{row.label}</Text>
                {!SKIP_REGISTRATION_VALIDATION ? (
                  <Text style={styles.meta}>{row.required ? 'Required' : 'Optional'}</Text>
                ) : null}
              </View>
              <View style={styles.statusChip}>
                <Text style={styles.status}>{row.status}</Text>
              </View>
            </View>
          ))}
          {statusRows.length === 0 ? (
            <View style={styles.row}>
              <Text style={styles.label}>No vehicle selected yet</Text>
              <View style={styles.statusChip}>
                <Text style={styles.status}>Choose a vehicle below</Text>
              </View>
            </View>
          ) : null}
        </View>

        <VehicleDocumentForm
          errors={{}}
          includeProfilePhoto
          showValidationHints={!SKIP_REGISTRATION_VALIDATION}
          testIDPrefix="account-docs"
        />

        {note ? <Text style={styles.note}>{note}</Text> : null}

        <PrimaryButton
          label="Save documents"
          onPress={onSave}
          accessibilityLabel="Save documents"
          testID="documents-save"
        />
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
  hero: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: space.lg,
    gap: space.sm,
  },
  heroEyebrow: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.micro.size,
    color: colors.primaryInk,
  },
  heroTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.text,
  },
  heroBody: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
  },
  list: {
    gap: space.sm,
  },
  row: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    padding: space.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  label: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.text,
  },
  meta: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  statusChip: {
    maxWidth: '42%',
    backgroundColor: colors.softYellow,
    borderRadius: radii.xs,
    paddingHorizontal: space.sm,
    paddingVertical: 4,
  },
  status: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.primaryInk,
    textAlign: 'right',
  },
  note: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.success,
  },
});
