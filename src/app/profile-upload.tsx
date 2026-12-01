import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { router } from 'expo-router';

import { mergeRegistrationVehicleFields } from '@/api/auth/registrationClient';
import { submitLiveDriverRegistration } from '@/api/auth/registrationSubmitFlow';
import { isLiveDriverAuthEnabled } from '@/api/mode';
import { DocumentUploadCard } from '@/components/documents/DocumentUploadCard';
import { OnboardingShell } from '@/components/onboarding/OnboardingShell';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SKIP_REGISTRATION_VALIDATION } from '@/constants/preview';
import { colors, fonts, space, typeScale } from '@/constants/theme';
import { PROFILE_PHOTO_REQUIREMENT } from '@/constants/vehicleDocuments';
import type { DocumentSlotId } from '@/constants/vehicleDocuments';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useRegistrationDocuments } from '@/context/RegistrationDocumentsContext';
import { useRegistrationDraft } from '@/context/RegistrationDraftContext';
import type { LocalDocumentFile } from '@/registration/vehicleDocumentState';

/**
 * Profile Upload — onboarding step 4.
 * Live auth: POST registration + documents, then trust GET /me only.
 */
export default function ProfileUploadScreen() {
  const { approvalStatus, submitRegistration, applyLiveProfileStatuses } = useDemoDuty();
  const { snapshot, upsertFile, markSubmitted } = useRegistrationDocuments();
  const { draft, setVehicleDetails } = useRegistrationDraft();
  const liveAuth = isLiveDriverAuthEnabled();
  const [submitting, setSubmitting] = useState(false);
  const [awaitingNav, setAwaitingNav] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const navigatedRef = useRef(false);

  useEffect(() => {
    if (!awaitingNav || navigatedRef.current) return;
    if (approvalStatus !== 'pending_approval' && approvalStatus !== 'approved') return;
    navigatedRef.current = true;
    router.replace(approvalStatus === 'approved' ? '/duty/check-in' : '/approval/status');
  }, [awaitingNav, approvalStatus]);

  async function onContinue() {
    if (submitting || awaitingNav || navigatedRef.current) return;
    setNote(null);
    setSubmitting(true);

    const { vehicleType, vehicleRegistrationNumber } = mergeRegistrationVehicleFields({
      snapshotVehicleType: snapshot.vehicleType,
      snapshotRegistrationNumber: snapshot.registrationNumber,
      draftVehicleType: draft.vehicleType,
      draftRegistrationNumber: draft.vehicleRegistrationNumber,
    });
    setVehicleDetails({ vehicleType, vehicleRegistrationNumber });

    const nextDraft = {
      ...draft,
      vehicleType,
      vehicleRegistrationNumber,
    };

    if (liveAuth) {
      const documents: { slotId: DocumentSlotId; file: LocalDocumentFile }[] = [];
      for (const [slotId, file] of Object.entries(snapshot.files) as [
        DocumentSlotId,
        LocalDocumentFile | null | undefined,
      ][]) {
        if (file && (file.status === 'local_selected' || file.status === 'submitted')) {
          documents.push({ slotId, file });
        }
      }

      const result = await submitLiveDriverRegistration({
        draft: nextDraft,
        documents,
        requireProfilePhoto: !SKIP_REGISTRATION_VALIDATION,
      });

      if (result.missingFields.length > 0) {
        setSubmitting(false);
        setNote(result.message);
        if (result.redirectTo && result.redirectTo !== '/profile-upload') {
          router.push(result.redirectTo);
        }
        return;
      }

      applyLiveProfileStatuses({
        approvalStatus: result.approvalStatus,
        dutyStatus: result.dutyStatus,
      });

      if (
        result.approvalStatus === 'pending_approval' ||
        result.approvalStatus === 'approved'
      ) {
        markSubmitted();
        setAwaitingNav(true);
        setSubmitting(false);
        return;
      }

      setSubmitting(false);
      setNote(
        result.message ??
          'Registration was not accepted by the server. Fix the details and try again.',
      );
      return;
    }

    markSubmitted();
    const next = submitRegistration();
    if (next.approvalStatus !== 'pending_approval') {
      setSubmitting(false);
      setNote('Unable to submit registration. Please try again.');
      return;
    }
    setAwaitingNav(true);
    setSubmitting(false);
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

      {note ? <Text style={styles.note}>{note}</Text> : null}

      <PrimaryButton
        label={submitting || awaitingNav ? 'Submitting…' : 'Submit for approval'}
        onPress={() => {
          void onContinue();
        }}
        loading={submitting || awaitingNav}
        disabled={submitting || awaitingNav}
        accessibilityLabel="Submit for approval"
        testID="profile-continue"
      />
    </OnboardingShell>
  );
}

const styles = StyleSheet.create({
  note: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
    marginBottom: space.sm,
  },
});
