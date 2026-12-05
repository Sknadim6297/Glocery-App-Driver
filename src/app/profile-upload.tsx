import { Feather } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { mergeRegistrationVehicleFields } from '@/api/auth/registrationClient';
import {
  canNavigateToRegistrationApproval,
  submitLiveDriverRegistration,
} from '@/api/auth/registrationSubmitFlow';
import { isLiveDriverAuthEnabled } from '@/api/mode';
import { DocumentUploadCard } from '@/components/documents/DocumentUploadCard';
import { OnboardingShell } from '@/components/onboarding/OnboardingShell';
import { PrimaryButton } from '@/components/ui/PrimaryButton';
import { SKIP_REGISTRATION_VALIDATION } from '@/constants/preview';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';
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
  const {
    snapshot,
    upsertFile,
    markSubmitted,
    markNeedsReselection,
    markProfilePictureUploaded,
  } = useRegistrationDocuments();
  const { draft, setVehicleDetails } = useRegistrationDraft();
  const liveAuth = isLiveDriverAuthEnabled();
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [awaitingNav, setAwaitingNav] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [profilePhotoError, setProfilePhotoError] = useState<string | null>(null);
  const navigatedRef = useRef(false);

  useEffect(() => {
    if (!awaitingNav || navigatedRef.current) return;
    if (
      approvalStatus !== 'pending_approval' &&
      approvalStatus !== 'approved' &&
      approvalStatus !== 'rejected' &&
      approvalStatus !== 'suspended'
    ) {
      return;
    }
    navigatedRef.current = true;
    if (approvalStatus === 'approved') {
      router.replace('/approval/welcome');
      return;
    }
    router.replace('/approval/status');
  }, [awaitingNav, approvalStatus]);

  async function onContinue() {
    if (submittingRef.current || submitting || awaitingNav || navigatedRef.current) return;
    submittingRef.current = true;
    setNote(null);
    setProfilePhotoError(null);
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
      const selectedProfilePicture =
        snapshot.files.profile_photo?.status === 'local_selected'
          ? snapshot.files.profile_photo
          : null;
      const hasProfilePhoto =
        snapshot.profilePictureUploaded === true || selectedProfilePicture != null;
      for (const [slotId, file] of Object.entries(snapshot.files) as [
        DocumentSlotId,
        LocalDocumentFile | null | undefined,
      ][]) {
        // Upload only newly selected files — skip already-submitted to avoid duplicates.
        if (file && slotId !== 'profile_photo' && file.status === 'local_selected') {
          documents.push({ slotId, file });
        }
      }

      const result = await submitLiveDriverRegistration({
        draft: nextDraft,
        documents,
        profilePicture: selectedProfilePicture,
        identityProof: snapshot.identityProof,
        electricCategory: snapshot.electricCategory,
        requireProfilePhoto: !SKIP_REGISTRATION_VALIDATION,
        hasProfilePhoto,
      });

      if (result.missingFields.length > 0) {
        submittingRef.current = false;
        setSubmitting(false);
        setNote(result.message);
        if (result.redirectTo && result.redirectTo !== '/profile-upload') {
          router.push(result.redirectTo);
        }
        return;
      }

      for (const slotId of result.documentsUploadedSlots) {
        const file = snapshot.files[slotId];
        if (file) {
          upsertFile(slotId, {
            ...file,
            uri: '',
            status: 'submitted',
            needsReselection: false,
          });
        }
      }

      if (result.documentsNeedingReselection.length > 0) {
        markNeedsReselection(result.documentsNeedingReselection);
      }
      if (result.profilePictureUploaded) {
        markProfilePictureUploaded();
      }
      if (result.profilePictureNeedsReselection) {
        markNeedsReselection(['profile_photo']);
      }
      if (result.profilePictureError) {
        setProfilePhotoError(result.profilePictureError);
      }

      if (result.submissionConfirmed) {
        applyLiveProfileStatuses({
          approvalStatus: result.approvalStatus,
          dutyStatus: result.dutyStatus,
        });
      }

      if (canNavigateToRegistrationApproval(result)) {
        markSubmitted();
        setAwaitingNav(true);
        submittingRef.current = false;
        setSubmitting(false);
        return;
      }

      submittingRef.current = false;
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
      submittingRef.current = false;
      setSubmitting(false);
      setNote('Unable to submit registration. Please try again.');
      return;
    }
    setAwaitingNav(true);
    submittingRef.current = false;
    setSubmitting(false);
  }

  return (
    <OnboardingShell
      step={4}
      title="Profile photo"
      subtitle="Use a clear face photo so stores can recognize you.">
      <DocumentUploadCard
        requirement={PROFILE_PHOTO_REQUIREMENT}
        file={snapshot.files.profile_photo}
        error={profilePhotoError}
        showRequirementBadge={!SKIP_REGISTRATION_VALIDATION}
        onChange={(file) => {
          setProfilePhotoError(null);
          upsertFile('profile_photo', file);
        }}
        testID="profile-upload-box"
      />

      {note ? (
        <View style={styles.noteRow}>
          <Feather name="alert-circle" size={14} color={colors.pending} />
          <Text style={styles.note}>{note}</Text>
        </View>
      ) : null}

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
  noteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
    padding: space.md,
    borderRadius: radii.sm,
    backgroundColor: colors.softYellow,
    borderWidth: 1,
    borderColor: '#F0E0A8',
  },
  note: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.primaryInk,
  },
});
