import { Feather } from '@expo/vector-icons';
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
import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';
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
          <View style={styles.heroTop}>
            <View style={styles.heroIcon}>
              <Feather name="folder" size={18} color={colors.primaryInk} />
            </View>
            <View style={styles.heroCopy}>
              <Text style={styles.heroEyebrow}>Account</Text>
              <Text style={styles.heroTitle}>Documents & verification</Text>
            </View>
          </View>
          <Text style={styles.heroBody}>
            Requirements follow your selected vehicle ({vehicleLabel}). Uploads are local until a
            backend is connected — this app will not show fake “verified” badges.
          </Text>
        </View>

        <View style={styles.list}>
          {statusRows.map((row) => {
            const empty = row.status === 'Not uploaded';
            return (
              <View key={row.id} style={styles.row}>
                <View style={styles.rowText}>
                  <Text style={styles.label}>{row.label}</Text>
                  {!SKIP_REGISTRATION_VALIDATION ? (
                    <Text style={styles.meta}>{row.required ? 'Required' : 'Optional'}</Text>
                  ) : null}
                </View>
                <View
                  style={[
                    styles.statusChip,
                    empty ? styles.statusChipMuted : styles.statusChipActive,
                  ]}>
                  <Text style={[styles.status, empty ? styles.statusMuted : styles.statusActive]}>
                    {row.status}
                  </Text>
                </View>
              </View>
            );
          })}
          {statusRows.length === 0 ? (
            <View style={styles.row}>
              <Text style={styles.label}>No vehicle selected yet</Text>
              <View style={[styles.statusChip, styles.statusChipMuted]}>
                <Text style={[styles.status, styles.statusMuted]}>Choose a vehicle below</Text>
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

        {note ? (
          <View style={styles.noteRow}>
            <Feather name="check-circle" size={14} color={colors.success} />
            <Text style={styles.note}>{note}</Text>
          </View>
        ) : null}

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
    gap: space.md,
    paddingBottom: space.xxl,
  },
  hero: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.md,
    gap: space.sm,
    ...shadow.soft,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  heroIcon: {
    width: 40,
    height: 40,
    borderRadius: radii.sm,
    backgroundColor: colors.softYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCopy: {
    flex: 1,
    gap: space.xxs,
    minWidth: 0,
  },
  heroEyebrow: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.primaryInk,
  },
  heroTitle: {
    fontFamily: fonts.semibold,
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
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
  },
  rowText: {
    flex: 1,
    gap: space.xxs,
  },
  label: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
  },
  meta: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  statusChip: {
    maxWidth: '42%',
    borderRadius: radii.xs,
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
  },
  statusChipMuted: {
    backgroundColor: colors.softBackground,
  },
  statusChipActive: {
    backgroundColor: colors.softYellow,
  },
  status: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    textAlign: 'right',
  },
  statusMuted: {
    color: colors.textSecondary,
  },
  statusActive: {
    color: colors.primaryInk,
  },
  noteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
  },
  note: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.success,
  },
});
