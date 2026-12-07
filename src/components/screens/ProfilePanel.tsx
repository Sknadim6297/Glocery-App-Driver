import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native';

import type { DriverProfileSnapshot } from '@/api/auth/driverProfile';
import { inferApprovalStatus } from '@/api/auth/driverProfile';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { APPROVAL_STATUS_LABELS } from '@/constants/dutyDemo';
import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';

type ProfilePanelProps = {
  profile: DriverProfileSnapshot | null;
  loading?: boolean;
  error?: string | null;
  successNote?: string | null;
  localPhotoUri?: string | null;
  phoneFallback?: string | null;
  onRefresh?: () => void;
  onEditPhoto?: () => void;
  onLogout: () => void;
};

/**
 * Live partner profile — GET /me fields only; no dummy identity.
 * Design craft adapted from Unslop by Damir Sokolovsky (CC BY 4.0).
 */
export function ProfilePanel({
  profile,
  loading = false,
  error = null,
  successNote = null,
  localPhotoUri = null,
  phoneFallback = null,
  onRefresh,
  onEditPhoto,
  onLogout,
}: ProfilePanelProps) {
  const name =
    profile?.fullName?.trim() ||
    profile?.displayName?.trim() ||
    null;
  const mobile = profile?.mobile?.trim() || phoneFallback?.trim() || null;
  const initials = (name ?? 'P')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || 'P';

  const approval = profile ? inferApprovalStatus(profile) : null;
  const approvalLabel = approval
    ? APPROVAL_STATUS_LABELS[approval]
    : profile?.approvalStatus?.trim() || null;
  const approvalTone =
    approval === 'approved'
      ? 'success'
      : approval === 'pending_approval'
        ? 'pending'
        : approval === 'rejected' || approval === 'suspended'
          ? 'danger'
          : 'neutral';

  const photoUri = localPhotoUri || profile?.profilePictureUrl || null;

  return (
    <View style={styles.root}>
      <View style={styles.profileCard}>
        <View style={styles.profileTop}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Edit profile photo"
            onPress={onEditPhoto}
            disabled={!onEditPhoto}
            style={({ pressed }) => [styles.avatarWrap, pressed && onEditPhoto && styles.pressed]}
            testID="profile-photo-edit">
            {photoUri ? (
              <Image source={{ uri: photoUri }} style={styles.avatarImage} contentFit="cover" />
            ) : (
              <View style={styles.avatar}>
                <Text style={styles.avatarInitials}>{initials}</Text>
              </View>
            )}
            {onEditPhoto ? (
              <View style={styles.cameraBadge}>
                <Feather name="camera" size={12} color={colors.ink} />
              </View>
            ) : null}
          </Pressable>

          <View style={styles.identity}>
            <Text style={styles.name} numberOfLines={2} testID="profile-display-name">
              {loading && !name ? 'Loading…' : name || 'Name unavailable'}
            </Text>
            {mobile ? (
              <Text style={styles.phone} testID="profile-mobile">
                +91 {mobile.replace(/^\+?91\s*/, '')}
              </Text>
            ) : (
              <Text style={styles.phoneMuted}>Mobile unavailable</Text>
            )}
            {profile?.driverId ? (
              <Text style={styles.driverId} testID="profile-driver-id">
                ID · {profile.driverId}
              </Text>
            ) : null}
          </View>
        </View>

        {approvalLabel ? (
          <StatusBadge label={approvalLabel} tone={approvalTone} testID="profile-approval-badge" />
        ) : null}

        {successNote ? (
          <Text style={styles.successNote} testID="profile-success-note">
            {successNote}
          </Text>
        ) : null}
        {error ? (
          <Text style={styles.errorNote} accessibilityRole="alert" testID="profile-error">
            {error}
          </Text>
        ) : null}

        <View style={styles.toolbar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Edit profile"
            onPress={() => router.push('/profile/edit')}
            style={({ pressed }) => [styles.toolbarBtn, pressed && styles.pressed]}
            testID="profile-open-edit">
            <Feather name="edit-2" size={16} color={colors.ink} />
            <Text style={styles.toolbarBtnText}>Edit profile</Text>
          </Pressable>
          {onRefresh ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Refresh profile"
              onPress={onRefresh}
              disabled={loading}
              style={({ pressed }) => [styles.toolbarBtnGhost, pressed && styles.pressed]}
              testID="profile-refresh">
              {loading ? (
                <ActivityIndicator color={colors.primaryInk} size="small" />
              ) : (
                <Feather name="refresh-cw" size={16} color={colors.primaryInk} />
              )}
              <Text style={styles.toolbarBtnGhostText}>Refresh</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <Section title="Personal details" icon="user">
        <Row label="Full name" value={name} />
        <Row label="Mobile" value={mobile ? `+91 ${mobile.replace(/^\+?91\s*/, '')}` : null} />
        <Row label="Date of birth" value={profile?.dateOfBirth} />
        <Row label="Gender" value={profile?.gender} />
      </Section>

      <Section title="Address" icon="map-pin">
        <Row label="Current address" value={profile?.addressLine} multiline />
      </Section>

      <Section title="Vehicle" icon="truck">
        <Row label="Vehicle type" value={profile?.vehicleType} />
        <Row label="Registration" value={profile?.vehicleRegistrationNumber} />
      </Section>

      <Section title="Account" icon="shield">
        <Row label="Driver ID" value={profile?.driverId} />
        <Row label="Registration" value={profile?.registrationStatus} />
        <Row label="Duty status" value={profile?.dutyStatus} />
        <Row
          label="Assigned store"
          value={
            profile?.storeName ||
            (profile?.storeId ? `Store ${profile.storeId}` : null)
          }
        />
        <Row label="Approved at" value={profile?.approvalUpdatedAt} />
      </Section>

      <Section title="Documents" icon="file-text">
        {profile?.documents && profile.documents.length > 0 ? (
          profile.documents.map((doc) => (
            <Row
              key={doc.id}
              label={doc.label}
              value={doc.status ?? 'On file'}
            />
          ))
        ) : (
          <Row
            label="Submitted documents"
            value={
              typeof profile?.documentsCount === 'number'
                ? `${profile.documentsCount} on file`
                : null
            }
          />
        )}
      </Section>

      <View style={styles.menu}>
        <MenuRow
          label="Settings"
          icon="settings"
          onPress={() => router.push('/settings')}
          testID="profile-menu-settings"
        />
        <MenuRow
          label="Share & earn"
          icon="gift"
          onPress={() => router.push('/partner/referral')}
          testID="profile-menu-share"
        />
        <MenuRow
          label="Notifications"
          icon="bell"
          onPress={() => router.push('/settings/notifications')}
          testID="profile-menu-notifications"
        />
        <MenuRow
          label="Log out"
          icon="log-out"
          danger
          onPress={onLogout}
          testID="profile-menu-logout"
        />
      </View>
    </View>
  );
}

function Section({
  title,
  icon,
  children,
}: {
  title: string;
  icon: keyof typeof Feather.glyphMap;
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Feather name={icon} size={16} color={colors.primaryInk} />
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      <View style={styles.sectionBody}>{children}</View>
    </View>
  );
}

function Row({
  label,
  value,
  multiline = false,
}: {
  label: string;
  value?: string | null;
  multiline?: boolean;
}) {
  const display = value?.trim() || 'Not provided';
  const missing = !value?.trim();
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text
        style={[styles.rowValue, missing && styles.rowValueMuted, multiline && styles.rowValueMulti]}
        numberOfLines={multiline ? 4 : 2}>
        {display}
      </Text>
    </View>
  );
}

function MenuRow({
  label,
  icon,
  onPress,
  danger = false,
  testID,
}: {
  label: string;
  icon: keyof typeof Feather.glyphMap;
  onPress: () => void;
  danger?: boolean;
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.menuRow, pressed && styles.pressed]}
      testID={testID}>
      <View style={[styles.menuIcon, danger && styles.menuIconDanger]}>
        <Feather name={icon} size={18} color={danger ? colors.danger : colors.textSecondary} />
      </View>
      <Text style={[styles.menuLabel, danger && styles.menuLabelDanger]}>{label}</Text>
      <Feather
        name="chevron-right"
        size={18}
        color={danger ? colors.danger : colors.textSecondary}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: space.md,
  },
  profileCard: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    padding: space.lg,
    gap: space.md,
    ...shadow.soft,
  },
  profileTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
  },
  avatarWrap: {
    width: 72,
    height: 72,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.softBackground,
  },
  avatarInitials: {
    fontFamily: fonts.bold,
    fontSize: 22,
    lineHeight: 28,
    color: colors.primary,
  },
  cameraBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.white,
  } satisfies ViewStyle,
  identity: {
    flex: 1,
    minWidth: 0,
    gap: 2,
    paddingTop: 4,
  },
  name: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.text,
  },
  phone: {
    fontFamily: fonts.medium,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.textSecondary,
  },
  phoneMuted: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  driverId: {
    marginTop: 2,
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  successNote: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.success,
  },
  errorNote: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.danger,
  },
  toolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  toolbarBtn: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radii.xs,
    backgroundColor: colors.primary,
  },
  toolbarBtnText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.ink,
  },
  toolbarBtnGhost: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radii.xs,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  toolbarBtnGhostText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.primaryInk,
  },
  section: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    overflow: 'hidden',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    paddingBottom: space.sm,
  },
  sectionTitle: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
  },
  sectionBody: {
    paddingHorizontal: space.lg,
    paddingBottom: space.sm,
  },
  row: {
    paddingVertical: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSubtle,
    gap: 2,
  },
  rowLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  rowValue: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
  },
  rowValueMuted: {
    fontFamily: fonts.regular,
    color: colors.textSecondary,
  },
  rowValueMulti: {
    fontFamily: fonts.regular,
  },
  menu: {
    gap: space.sm,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.white,
    borderRadius: radii.md,
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    minHeight: 52,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
  },
  menuIcon: {
    width: 40,
    height: 40,
    borderRadius: radii.sm,
    backgroundColor: colors.softBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuIconDanger: {
    backgroundColor: '#FCECEE',
  },
  menuLabel: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
  },
  menuLabelDanger: {
    color: colors.danger,
  },
  pressed: {
    opacity: 0.88,
  },
});
