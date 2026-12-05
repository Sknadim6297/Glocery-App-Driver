import { Feather } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';

import { ChoiceChip } from '@/components/onboarding/ChoiceChip';
import { DocumentUploadCard } from '@/components/documents/DocumentUploadCard';
import { FormInput } from '@/components/ui/FormInput';
import {
  ELECTRIC_SCOOTER_CATEGORY_OPTIONS,
  IDENTITY_PROOF_OPTIONS,
  PROFILE_PHOTO_REQUIREMENT,
  VEHICLE_TYPE_OPTIONS,
  resolveVehicleDocumentRules,
} from '@/constants/vehicleDocuments';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';
import { useRegistrationDocuments } from '@/context/RegistrationDocumentsContext';
import type { FieldErrors } from '@/registration/vehicleDocumentState';

type VehicleDocumentFormProps = {
  errors?: FieldErrors;
  /** Include profile photo slot (profile-upload / documents hub). */
  includeProfilePhoto?: boolean;
  /** Compact copy for authenticated screens. */
  showSectionTitles?: boolean;
  /** When false, hide required badges and inline field errors (test/preview). */
  showValidationHints?: boolean;
  testIDPrefix?: string;
};

/** Shared vehicle + dynamic document fields for onboarding and account screens. */
export function VehicleDocumentForm({
  errors = {},
  includeProfilePhoto = false,
  showSectionTitles = true,
  showValidationHints = true,
  testIDPrefix = 'vehicle-docs',
}: VehicleDocumentFormProps) {
  const {
    snapshot,
    setVehicleType,
    setElectricCategory,
    setIdentityProof,
    setRegistrationNumber,
    setLicenceExpiry,
    setInsuranceExpiry,
    setBrandModel,
    upsertFile,
  } = useRegistrationDocuments();

  const rules = resolveVehicleDocumentRules({
    vehicleType: snapshot.vehicleType,
    electricCategory: snapshot.electricCategory,
  });

  return (
    <View style={styles.root} testID={testIDPrefix}>
      {showSectionTitles ? (
        <View style={styles.sectionHeader}>
          <Feather name="truck" size={16} color={colors.textSecondary} />
          <Text style={styles.section}>Delivery vehicle</Text>
        </View>
      ) : null}
      <View style={styles.chipGrid}>
        {VEHICLE_TYPE_OPTIONS.map((option) => (
          <View key={option.id} style={styles.chipWrap}>
            <ChoiceChip
              label={option.label}
              selected={snapshot.vehicleType === option.id}
              onPress={() => setVehicleType(option.id)}
              testID={`${testIDPrefix}-vehicle-${option.id}`}
            />
            <Text style={styles.chipHint}>{option.description}</Text>
          </View>
        ))}
      </View>
      {showValidationHints && errors.vehicleType ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {errors.vehicleType}
        </Text>
      ) : null}

      {snapshot.vehicleType === 'electric_scooter' ? (
        <View style={styles.block}>
          <View style={styles.sectionHeader}>
            <Feather name="zap" size={16} color={colors.textSecondary} />
            <Text style={styles.section}>E-scooter category</Text>
          </View>
          <Text style={styles.note}>
            Do not assume exemption — choose the category that matches this vehicle.
          </Text>
          <View style={styles.chipGrid}>
            {ELECTRIC_SCOOTER_CATEGORY_OPTIONS.map((option) => (
              <View key={option.id} style={styles.chipWrap}>
                <ChoiceChip
                  label={option.label}
                  selected={snapshot.electricCategory === option.id}
                  onPress={() => setElectricCategory(option.id)}
                  testID={`${testIDPrefix}-electric-${option.id}`}
                />
                <Text style={styles.chipHint}>{option.description}</Text>
              </View>
            ))}
          </View>
          {showValidationHints && errors.electricCategory ? (
            <Text accessibilityRole="alert" style={styles.error}>
              {errors.electricCategory}
            </Text>
          ) : null}
        </View>
      ) : null}

      {rules?.fields.allowsOptionalBrandModel ? (
        <FormInput
          label="Bicycle / scooter brand & model (optional)"
          value={snapshot.brandModel}
          onChangeText={setBrandModel}
          placeholder="e.g. Hero Sprint, Ather 450"
          autoCapitalize="words"
          testID={`${testIDPrefix}-brand-model`}
        />
      ) : null}

      {rules?.fields.requiresRegistrationNumber ? (
        <FormInput
          label="Vehicle registration number"
          value={snapshot.registrationNumber}
          onChangeText={setRegistrationNumber}
          placeholder="e.g. WB26AB1234"
          autoCapitalize="characters"
          autoCorrect={false}
          error={showValidationHints ? errors.registrationNumber : null}
          testID={`${testIDPrefix}-reg-number`}
        />
      ) : null}

      {rules?.fields.requiresLicenceExpiry ? (
        <FormInput
          label="Driving licence expiry"
          value={snapshot.licenceExpiry}
          onChangeText={setLicenceExpiry}
          placeholder="YYYY-MM-DD or DD/MM/YYYY"
          autoCorrect={false}
          error={showValidationHints ? errors.licenceExpiry : null}
          testID={`${testIDPrefix}-licence-expiry`}
        />
      ) : null}

      {rules?.fields.requiresInsuranceExpiry ? (
        <FormInput
          label="Insurance expiry"
          value={snapshot.insuranceExpiry}
          onChangeText={setInsuranceExpiry}
          placeholder="YYYY-MM-DD or DD/MM/YYYY"
          autoCorrect={false}
          error={showValidationHints ? errors.insuranceExpiry : null}
          testID={`${testIDPrefix}-insurance-expiry`}
        />
      ) : null}

      {showSectionTitles ? (
        <View style={styles.sectionHeader}>
          <Feather name="credit-card" size={16} color={colors.textSecondary} />
          <Text style={styles.section}>Identity proof</Text>
        </View>
      ) : null}
      <View style={styles.row}>
        {IDENTITY_PROOF_OPTIONS.map((option) => (
          <ChoiceChip
            key={option.id}
            label={option.label}
            selected={snapshot.identityProof === option.id}
            onPress={() => setIdentityProof(option.id)}
            testID={`${testIDPrefix}-id-${option.id}`}
          />
        ))}
      </View>

      {rules
        ? rules.documents.map((requirement) => (
            <DocumentUploadCard
              key={requirement.id}
              requirement={requirement}
              file={snapshot.files[requirement.id]}
              error={showValidationHints ? errors[requirement.id] : null}
              showRequirementBadge={showValidationHints}
              onChange={(file) => upsertFile(requirement.id, file)}
              testID={`${testIDPrefix}-file-${requirement.id}`}
            />
          ))
        : null}

      {includeProfilePhoto ? (
        <DocumentUploadCard
          requirement={PROFILE_PHOTO_REQUIREMENT}
          file={snapshot.files.profile_photo}
          error={showValidationHints ? errors.profile_photo : null}
          showRequirementBadge={showValidationHints}
          onChange={(file) => upsertFile('profile_photo', file)}
          testID={`${testIDPrefix}-file-profile_photo`}
        />
      ) : null}

      {snapshot.vehicleType && !rules?.fields.requiresElectricCategory ? (
        <View style={styles.infoCard}>
          <View style={styles.infoHeader}>
            <Feather name="info" size={14} color={colors.textSecondary} />
            <Text style={styles.infoTitle}>Document status</Text>
          </View>
          <Text style={styles.infoBody}>
            Files stay on this device until you submit. Admin verification appears only after a
            backend review — this screen will never mark documents as verified locally.
          </Text>
        </View>
      ) : null}

      {showValidationHints && errors.form ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {errors.form}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: space.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  section: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
  },
  note: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
    marginTop: -space.xs,
  },
  chipGrid: {
    gap: space.sm,
  },
  chipWrap: {
    gap: space.xs,
  },
  chipHint: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
    paddingHorizontal: space.xs,
  },
  row: {
    flexDirection: 'row',
    gap: space.sm,
  },
  block: {
    gap: space.md,
  },
  infoCard: {
    backgroundColor: colors.softBackground,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: space.md,
    gap: space.xs,
  },
  infoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  infoTitle: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.text,
  },
  infoBody: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  error: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.danger,
  },
});
