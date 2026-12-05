import { Feather } from '@expo/vector-icons';
import { Redirect, router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  type AppStateStatus,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fetchDriverMe } from '@/api/auth/driverAuthClient';
import {
  inferApprovalStatus,
  inferDutyStatus,
  mapDriverMeProfile,
  type DriverProfileSnapshot,
} from '@/api/auth/driverProfile';
import { hasSeenApprovalWelcome } from '@/api/auth/approvalWelcomeStore';
import { captureContractShape } from '@/api/auth/saveContractShape';
import { isLiveDriverAuthEnabled } from '@/api/mode';
import { ActionButton } from '@/components/ui/ActionButton';
import { BrandLogo } from '@/components/ui/BrandLogo';
import {
  ProgressTimeline,
  type ProgressTimelineStep,
} from '@/components/ui/ProgressTimeline';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { APPROVAL_STATUS_LABELS } from '@/constants/dutyDemo';
import { colors, control, fonts, layout, radii, space, typeScale } from '@/constants/theme';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoSession } from '@/context/DemoSessionContext';
import { resolveAccessRedirect } from '@/navigation/accessGuard';

function buildTimeline(
  approvalStatus: string,
  profile: DriverProfileSnapshot | null,
): ProgressTimelineStep[] {
  const registrationDone =
    profile?.registrationComplete === true ||
    (profile?.registrationStatus != null &&
      !['draft', 'incomplete', 'in_progress', 'started', ''].includes(
        profile.registrationStatus.toLowerCase().replace(/[\s-]+/g, '_'),
      )) ||
    approvalStatus === 'pending_approval' ||
    approvalStatus === 'approved' ||
    approvalStatus === 'rejected' ||
    approvalStatus === 'suspended';

  const documentsDone =
    profile?.documentsComplete === true ||
    (typeof profile?.documentsCount === 'number' && profile.documentsCount > 0) ||
    approvalStatus === 'pending_approval' ||
    approvalStatus === 'approved';

  const verificationDone = approvalStatus === 'approved';
  const verificationActive =
    approvalStatus === 'pending_approval' ||
    approvalStatus === 'rejected' ||
    approvalStatus === 'suspended';

  return [
    {
      key: 'registration',
      label: 'Registration completed',
      state: registrationDone ? 'done' : 'upcoming',
      icon: 'check-circle',
    },
    {
      key: 'documents',
      label: 'Documents submitted',
      state: documentsDone ? 'done' : registrationDone ? 'active' : 'upcoming',
      icon: 'file',
    },
    {
      key: 'verification',
      label: verificationDone
        ? 'Verification complete'
        : approvalStatus === 'rejected'
          ? 'Verification not approved'
          : approvalStatus === 'suspended'
            ? 'Account restricted'
            : 'Verification in progress',
      state: verificationDone ? 'done' : verificationActive ? 'active' : 'upcoming',
      icon: verificationDone ? 'check-circle' : 'clock',
    },
  ];
}

/**
 * Application approval status — pending / rejected / suspended / draft incomplete.
 * Live auth: refresh from GET /me on focus and foreground.
 */
export default function ApprovalStatusScreen() {
  const insets = useSafeAreaInsets();
  const { session, signOut } = useDemoSession();
  const liveAuth = isLiveDriverAuthEnabled();
  const {
    approvalStatus,
    dutyStatus,
    applyLiveProfileStatuses,
    simulateAdminApprovalPreview,
    simulateAdminRejectionPreview,
    simulateAdminSuspensionPreview,
  } = useDemoDuty();
  const [refreshing, setRefreshing] = useState(false);
  const [refreshNote, setRefreshNote] = useState<string | null>(null);
  const [profile, setProfile] = useState<DriverProfileSnapshot | null>(null);
  const navigatingRef = useRef(false);

  const goApprovedNext = useCallback(
    async (nextProfile: DriverProfileSnapshot | null) => {
      if (navigatingRef.current) return;
      navigatingRef.current = true;
      const driverId = nextProfile?.driverId ?? null;
      const seen = await hasSeenApprovalWelcome(driverId);
      router.replace(seen ? '/duty/check-in' : '/approval/welcome');
    },
    [],
  );

  const refreshFromBackend = useCallback(async () => {
    if (!liveAuth) return;
    setRefreshing(true);
    setRefreshNote(null);
    try {
      const me = await fetchDriverMe();
      captureContractShape({
        endpoint: 'GET /api/driver/v1/me',
        httpStatus: me.status,
        success: me.ok,
        body: me.body,
        notes: ['approval-status refresh'],
      });
      if (!me.ok) {
        setRefreshNote(me.message ?? 'Unable to refresh approval status');
        return;
      }
      const nextProfile = mapDriverMeProfile(me.body);
      setProfile(nextProfile);
      const nextApproval = inferApprovalStatus(nextProfile);
      const nextDuty = inferDutyStatus(nextProfile);
      applyLiveProfileStatuses({
        approvalStatus: nextApproval,
        dutyStatus: nextDuty,
      });
      if (typeof __DEV__ !== 'undefined' && __DEV__) {
        console.info('[approval-status]', {
          ApprovalStatus: nextProfile.approvalStatus,
          RegistrationStatus: nextProfile.registrationStatus,
          inferred: nextApproval,
        });
      }
      setRefreshNote(
        nextApproval === 'pending_approval'
          ? 'Still under review'
          : nextApproval === 'approved'
            ? 'Approved'
            : null,
      );
      if (nextApproval === 'approved') {
        await goApprovedNext(nextProfile);
      }
    } finally {
      setRefreshing(false);
    }
  }, [applyLiveProfileStatuses, goApprovedNext, liveAuth]);

  useFocusEffect(
    useCallback(() => {
      void refreshFromBackend();
    }, [refreshFromBackend]),
  );

  useEffect(() => {
    if (!liveAuth) return;
    const onChange = (state: AppStateStatus) => {
      if (state === 'active') {
        void refreshFromBackend();
      }
    };
    const sub = AppState.addEventListener('change', onChange);
    return () => sub.remove();
  }, [liveAuth, refreshFromBackend]);

  const gate = resolveAccessRedirect({
    signedIn: session.signedIn,
    approvalStatus,
    dutyStatus,
    pathname: '/approval/status',
  });

  if (!session.signedIn) {
    return <Redirect href="/welcome" />;
  }
  if (gate) {
    return <Redirect href={gate as '/duty/check-in'} />;
  }

  const timeline = buildTimeline(approvalStatus, profile);
  const driverName =
    profile?.fullName?.trim() || profile?.displayName?.trim() || null;

  const title =
    approvalStatus === 'pending_approval'
      ? 'Application under review'
      : approvalStatus === 'rejected'
        ? 'Application not approved'
        : approvalStatus === 'suspended'
          ? 'Account restricted'
          : approvalStatus === 'unregistered'
            ? 'Incomplete registration'
            : 'Application status';

  const body =
    approvalStatus === 'pending_approval'
      ? 'Your registration is complete. Our team is verifying your details and documents'
      : approvalStatus === 'rejected'
        ? profile?.approvalReason?.trim() ||
          'Your application was not approved. Update your details and resubmit if permitted'
        : approvalStatus === 'suspended'
          ? profile?.approvalReason?.trim() ||
            'Your partner account is restricted and cannot start store duty. Contact support for help'
          : 'Finish your details and documents, then submit for approval';

  const badgeTone =
    approvalStatus === 'pending_approval'
      ? 'pending'
      : approvalStatus === 'rejected' || approvalStatus === 'suspended'
        ? 'danger'
        : approvalStatus === 'approved'
          ? 'success'
          : 'neutral';

  const heroIconName =
    approvalStatus === 'rejected'
      ? 'x-circle'
      : approvalStatus === 'suspended'
        ? 'slash'
        : approvalStatus === 'pending_approval'
          ? 'clock'
          : 'clipboard';

  const heroIconTone =
    approvalStatus === 'rejected' || approvalStatus === 'suspended'
      ? 'danger'
      : approvalStatus === 'pending_approval'
        ? 'pending'
        : 'neutral';

  function onContinueApproved() {
    simulateAdminApprovalPreview();
    void goApprovedNext(profile);
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]} testID="approval-status-screen">
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingBottom: Math.max(insets.bottom, space.lg) + space.xl,
            paddingHorizontal: Math.max(space.lg, insets.left, insets.right),
          },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <BrandLogo height={40} radius={8} />
          <View
            style={[
              styles.heroIcon,
              heroIconTone === 'danger' && styles.heroIconDanger,
              heroIconTone === 'pending' && styles.heroIconPending,
            ]}
            accessibilityElementsHidden>
            <Feather
              name={heroIconName}
              size={20}
              color={
                heroIconTone === 'danger'
                  ? colors.danger
                  : heroIconTone === 'pending'
                    ? colors.pending
                    : colors.primaryInk
              }
            />
          </View>
        </View>

        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        {driverName ? (
          <Text style={styles.driverName} numberOfLines={2}>
            {driverName}
          </Text>
        ) : null}
        <Text style={styles.body}>{body}</Text>

        <StatusBadge
          label={
            approvalStatus === 'pending_approval'
              ? 'Pending approval'
              : APPROVAL_STATUS_LABELS[approvalStatus]
          }
          tone={badgeTone}
          testID="approval-status-badge"
        />

        <View style={styles.panel}>
          <ProgressTimeline steps={timeline} testID="approval-progress-timeline" />

          {approvalStatus === 'rejected' && profile?.approvalReason ? (
            <View style={styles.reasonBox}>
              <View style={styles.reasonHeader}>
                <Feather name="alert-circle" size={14} color={colors.danger} />
                <Text style={styles.reasonLabel}>Rejection reason</Text>
              </View>
              <Text style={styles.reasonText}>{profile.approvalReason}</Text>
            </View>
          ) : null}

          {approvalStatus === 'suspended' && profile?.approvalReason ? (
            <View style={styles.reasonBox}>
              <View style={styles.reasonHeader}>
                <Feather name="alert-triangle" size={14} color={colors.danger} />
                <Text style={styles.reasonLabel}>Restriction note</Text>
              </View>
              <Text style={styles.reasonText}>{profile.approvalReason}</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.actions}>
          {liveAuth &&
          (approvalStatus === 'pending_approval' ||
            approvalStatus === 'rejected' ||
            approvalStatus === 'suspended') ? (
            <ActionButton
              label={refreshing ? 'Checking…' : 'Check approval status'}
              loading={refreshing}
              onPress={() => {
                void refreshFromBackend();
              }}
              accessibilityLabel="Check approval status"
              testID="refresh-approval-status"
            />
          ) : null}

          {refreshNote && liveAuth && !refreshing ? (
            <Text style={styles.refreshNote}>{refreshNote}</Text>
          ) : null}

          {approvalStatus === 'unregistered' ? (
            <ActionButton
              label="Continue registration"
              onPress={() => router.replace('/basic-details')}
              accessibilityLabel="Continue registration"
              testID="approval-continue-registration"
            />
          ) : null}

          {approvalStatus === 'rejected' ? (
            <View style={styles.correctionBlock}>
              <ActionButton
                label="Edit basic details"
                variant="secondary"
                onPress={() => router.push('/basic-details')}
                accessibilityLabel="Edit basic details"
                testID="approval-edit-basic"
              />
              <ActionButton
                label="Update documents"
                variant="secondary"
                onPress={() => router.push('/onboarding/documents')}
                accessibilityLabel="Update documents"
                testID="approval-edit-documents"
              />
            </View>
          ) : null}

          {!liveAuth && approvalStatus === 'pending_approval' ? (
            <View style={styles.devCard} testID="approval-dev-tools">
              <Text style={styles.devBadge}>Preview tools</Text>
              <ActionButton
                label="Continue to check in"
                onPress={onContinueApproved}
                accessibilityLabel="Continue to check in"
                testID="simulate-admin-approval"
              />
              <ActionButton
                label="Application rejected"
                variant="secondary"
                onPress={() => simulateAdminRejectionPreview()}
                accessibilityLabel="Mark application rejected"
                testID="simulate-admin-rejection"
              />
              <ActionButton
                label="Account suspended"
                variant="ghost"
                onPress={() => simulateAdminSuspensionPreview()}
                accessibilityLabel="Mark account suspended"
                testID="simulate-admin-suspension"
              />
            </View>
          ) : null}

          {!liveAuth && (approvalStatus === 'rejected' || approvalStatus === 'suspended') ? (
            <View style={styles.devCard}>
              <Text style={styles.devBadge}>Preview tools</Text>
              <ActionButton
                label="Reactivate and check in"
                onPress={onContinueApproved}
                accessibilityLabel="Continue to check in"
                testID="simulate-admin-approval-recover"
              />
            </View>
          ) : null}

          <ActionButton
            label="Contact support"
            variant="secondary"
            onPress={() => router.push('/support')}
            accessibilityLabel="Contact support"
            testID="approval-support"
          />

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Log out"
            onPress={() => {
              void (async () => {
                await signOut();
                router.replace('/login');
              })();
            }}
            style={({ pressed }) => [styles.signOut, pressed && styles.pressed]}
            testID="approval-sign-out"
            hitSlop={8}>
            <Text style={styles.signOutText}>Log out</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    paddingTop: space.lg,
    gap: space.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: space.xs,
  },
  heroIcon: {
    width: control.icon,
    height: control.icon,
    borderRadius: radii.sm,
    backgroundColor: colors.softYellow,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#F0E0A8',
  },
  heroIconPending: {
    backgroundColor: colors.softYellow,
    borderColor: '#F0E0A8',
  },
  heroIconDanger: {
    backgroundColor: '#FCECEC',
    borderColor: '#F0C8C8',
  },
  title: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.titleSm.size,
    lineHeight: typeScale.titleSm.line,
    color: colors.text,
  },
  driverName: {
    fontFamily: fonts.medium,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.textSecondary,
    marginTop: -space.xs,
  },
  body: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
  },
  panel: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: space.md,
    borderWidth: 1,
    borderColor: colors.border,
    gap: space.sm,
  },
  reasonBox: {
    marginTop: space.sm,
    padding: space.md,
    borderRadius: radii.sm,
    backgroundColor: '#FCECEC',
    borderWidth: 1,
    borderColor: '#F0C8C8',
    gap: space.xs,
  },
  reasonHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  reasonLabel: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.danger,
  },
  reasonText: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.text,
  },
  actions: {
    gap: space.sm,
    marginTop: space.xs,
  },
  refreshNote: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  correctionBlock: {
    gap: space.sm,
  },
  devCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: space.md,
    gap: space.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  devBadge: {
    alignSelf: 'flex-start',
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    color: colors.textSecondary,
    backgroundColor: colors.softBackground,
    overflow: 'hidden',
    paddingHorizontal: space.sm,
    paddingVertical: space.xs,
    borderRadius: radii.xs,
  },
  signOut: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: control.touch,
    paddingVertical: space.sm,
  },
  signOutText: {
    fontFamily: fonts.medium,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.danger,
  },
  pressed: {
    opacity: 0.72,
  },
});
