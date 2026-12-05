import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { fetchDriverMe } from '@/api/auth/driverAuthClient';
import {
  inferApprovalStatus,
  inferDutyStatus,
  mapDriverMeProfile,
  type DriverProfileSnapshot,
} from '@/api/auth/driverProfile';
import { uploadDriverRegistrationProfilePicture } from '@/api/auth/registrationClient';
import { isLiveDriverAuthEnabled } from '@/api/mode';
import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { ActionButton } from '@/components/ui/ActionButton';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';
import { useDemoDuty } from '@/context/DemoDutyContext';
import type { LocalDocumentFile } from '@/registration/vehicleDocumentState';
import { pickDocumentFile } from '@/utils/pickDocumentFile';

/**
 * Edit Profile — only fields with a confirmed backend update contract.
 * Today: profile picture via POST /registration/profile-picture.
 * Identity / address / vehicle remain read-only (no safe update API).
 */
export default function ProfileEditScreen() {
  const liveAuth = isLiveDriverAuthEnabled();
  const { applyLiveProfileStatuses } = useDemoDuty();
  const [profile, setProfile] = useState<DriverProfileSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingFile, setPendingFile] = useState<LocalDocumentFile | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);

  const loadProfile = useCallback(async () => {
    if (!liveAuth) {
      setLoading(false);
      setError('Live authentication is required to edit your profile photo.');
      return;
    }
    setLoading(true);
    setError(null);
    const me = await fetchDriverMe();
    if (!me.ok) {
      setError(me.message ?? 'Unable to load profile.');
      setLoading(false);
      return;
    }
    const next = mapDriverMeProfile(me.body);
    setProfile(next);
    applyLiveProfileStatuses({
      approvalStatus: inferApprovalStatus(next),
      dutyStatus: inferDutyStatus(next),
    });
    setLoading(false);
  }, [applyLiveProfileStatuses, liveAuth]);

  useFocusEffect(
    useCallback(() => {
      void loadProfile();
      return undefined;
    }, [loadProfile]),
  );

  async function onPick(source: 'gallery' | 'camera') {
    if (picking || uploading) return;
    setPicking(true);
    setError(null);
    setSuccess(null);
    try {
      const result = await pickDocumentFile({
        accept: 'image',
        slotId: 'profile_photo',
        source,
      });
      if (!result.ok) {
        if (!result.cancelled && result.message) setError(result.message);
        return;
      }
      setPendingFile(result.file);
    } finally {
      setPicking(false);
    }
  }

  async function onSavePhoto() {
    if (!pendingFile || uploading) return;
    setUploading(true);
    setError(null);
    setSuccess(null);
    const upload = await uploadDriverRegistrationProfilePicture({
      driverId: profile?.driverId ?? '',
      fileUri: pendingFile.uri,
      fileName: pendingFile.name,
      mimeType: pendingFile.mimeType,
      sizeBytes: pendingFile.sizeBytes,
      needsReselection: pendingFile.needsReselection,
      uploadBase64: pendingFile.uploadBase64,
    });
    if (!upload.ok) {
      setError(upload.message ?? 'Profile picture upload failed.');
      setUploading(false);
      return;
    }
    setSuccess('Profile picture updated.');
    setPendingFile(null);
    await loadProfile();
    setUploading(false);
  }

  const previewUri = pendingFile?.uri || profile?.profilePictureUrl || null;
  const name = profile?.fullName?.trim() || profile?.displayName?.trim() || 'Partner';

  return (
    <DriverScreenLayout title="Edit profile" subtitle="Photo updates only">
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        {loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator color={colors.primaryInk} />
            <Text style={styles.helper}>Loading your profile…</Text>
          </View>
        ) : (
          <>
            <View style={styles.photoCard}>
              <View style={styles.previewWrap}>
                {previewUri ? (
                  <Image source={{ uri: previewUri }} style={styles.preview} contentFit="cover" />
                ) : (
                  <View style={styles.previewFallback}>
                    <Feather name="user" size={36} color={colors.textSecondary} />
                  </View>
                )}
              </View>
              <Text style={styles.name}>{name}</Text>
              <Text style={styles.helper}>
                Choose a clear face photo. Updates use the confirmed profile-picture API and persist
                on your account.
              </Text>

              <View style={styles.pickRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Choose from gallery"
                  disabled={picking || uploading}
                  onPress={() => {
                    void onPick('gallery');
                  }}
                  style={({ pressed }) => [styles.pickBtn, pressed && styles.pressed]}
                  testID="profile-edit-gallery">
                  <Feather name="image" size={16} color={colors.ink} />
                  <Text style={styles.pickBtnText}>Gallery</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Take photo"
                  disabled={picking || uploading}
                  onPress={() => {
                    void onPick('camera');
                  }}
                  style={({ pressed }) => [styles.pickBtn, pressed && styles.pressed]}
                  testID="profile-edit-camera">
                  <Feather name="camera" size={16} color={colors.ink} />
                  <Text style={styles.pickBtnText}>Camera</Text>
                </Pressable>
              </View>

              {pendingFile ? (
                <ActionButton
                  label={uploading ? 'Uploading…' : 'Save photo'}
                  loading={uploading}
                  onPress={() => {
                    void onSavePhoto();
                  }}
                  testID="profile-edit-save-photo"
                />
              ) : null}

              {success ? (
                <Text style={styles.success} testID="profile-edit-success">
                  {success}
                </Text>
              ) : null}
              {error ? (
                <Text style={styles.error} accessibilityRole="alert" testID="profile-edit-error">
                  {error}
                </Text>
              ) : null}
            </View>

            <View style={styles.readonlyCard}>
              <Text style={styles.readonlyTitle}>Read-only identity</Text>
              <Text style={styles.helper}>
                Name, mobile, date of birth, gender, address and vehicle details stay read-only until
                the backend publishes a dedicated profile-update contract. Registration `action:
                save` is not used here because it can revert RegistrationStatus to draft.
              </Text>
              <ReadonlyRow label="Full name" value={profile?.fullName} />
              <ReadonlyRow label="Mobile" value={profile?.mobile} />
              <ReadonlyRow label="Date of birth" value={profile?.dateOfBirth} />
              <ReadonlyRow label="Gender" value={profile?.gender} />
              <ReadonlyRow label="Address" value={profile?.addressLine} />
              <ReadonlyRow label="Vehicle" value={profile?.vehicleType} />
              <ReadonlyRow label="VRN" value={profile?.vehicleRegistrationNumber} />
              <ReadonlyRow label="Store" value={profile?.storeId} />
            </View>

            <ActionButton
              label="Done"
              variant="secondary"
              onPress={() => {
                if (router.canGoBack()) router.back();
                else router.replace('/profile');
              }}
              testID="profile-edit-done"
            />
          </>
        )}
      </ScrollView>
    </DriverScreenLayout>
  );
}

function ReadonlyRow({ label, value }: { label: string; value?: string | null }) {
  return (
    <View style={styles.readonlyRow}>
      <Text style={styles.readonlyLabel}>{label}</Text>
      <Text style={styles.readonlyValue}>{value?.trim() || 'Not provided'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: space.lg,
    paddingBottom: space.xxl,
    gap: space.md,
    maxWidth: 480,
    width: '100%',
    alignSelf: 'center',
  },
  loadingBox: {
    paddingVertical: space.xxl,
    alignItems: 'center',
    gap: space.md,
  },
  photoCard: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    padding: space.lg,
    gap: space.md,
    alignItems: 'center',
  },
  previewWrap: {
    width: 112,
    height: 112,
    borderRadius: 56,
    overflow: 'hidden',
    backgroundColor: colors.softBackground,
  },
  preview: {
    width: '100%',
    height: '100%',
  },
  previewFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.text,
    textAlign: 'center',
  },
  helper: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  pickRow: {
    flexDirection: 'row',
    gap: space.sm,
    width: '100%',
  },
  pickBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: radii.xs,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  pickBtnText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.ink,
  },
  success: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.success,
    textAlign: 'center',
  },
  error: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.danger,
    textAlign: 'center',
  },
  readonlyCard: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    padding: space.lg,
    gap: space.sm,
  },
  readonlyTitle: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
  },
  readonlyRow: {
    paddingTop: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSubtle,
    gap: 2,
  },
  readonlyLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  readonlyValue: {
    fontFamily: fonts.regular,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
  },
  pressed: {
    opacity: 0.88,
  },
});
