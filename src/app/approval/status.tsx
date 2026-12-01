import { Redirect, router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fetchDriverMe } from '@/api/auth/driverAuthClient';
import {
  inferApprovalStatus,
  inferDutyStatus,
  mapDriverMeProfile,
} from '@/api/auth/driverProfile';
import { captureContractShape } from '@/api/auth/saveContractShape';
import { isLiveDriverAuthEnabled } from '@/api/mode';
import { ActionButton } from '@/components/ui/ActionButton';
import { APPROVAL_STATUS_LABELS } from '@/constants/dutyDemo';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoSession } from '@/context/DemoSessionContext';
import { resolveAccessRedirect } from '@/navigation/accessGuard';

/**
 * Application approval status — pending / rejected / suspended.
 * Live auth: refresh from GET /me; preview admin simulation is demo-only.
 */
export default function ApprovalStatusScreen() {
  const insets = useSafeAreaInsets();
  const { session, signOut } = useDemoSession();
  const liveAuth = isLiveDriverAuthEnabled();
  const {
    approvalStatus,
    dutyStatus,
    assignedStore,
    applyLiveProfileStatuses,
    simulateAdminApprovalPreview,
    simulateAdminRejectionPreview,
    simulateAdminSuspensionPreview,
  } = useDemoDuty();
  const [refreshing, setRefreshing] = useState(false);
  const [refreshNote, setRefreshNote] = useState<string | null>(null);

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
        setRefreshNote(me.message ?? 'Unable to refresh approval status.');
        return;
      }
      const profile = mapDriverMeProfile(me.body);
      applyLiveProfileStatuses({
        approvalStatus: inferApprovalStatus(profile),
        dutyStatus: inferDutyStatus(profile),
      });
      setRefreshNote(
        `Server: ApprovalStatus=${profile.approvalStatus ?? '—'}, RegistrationStatus=${profile.registrationStatus ?? '—'}`,
      );
    } finally {
      setRefreshing(false);
    }
  }, [applyLiveProfileStatuses, liveAuth]);

  useFocusEffect(
    useCallback(() => {
      void refreshFromBackend();
    }, [refreshFromBackend]),
  );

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

  const title =
    approvalStatus === 'pending_approval'
      ? 'Application under review'
      : approvalStatus === 'rejected'
        ? 'Application rejected'
        : approvalStatus === 'suspended'
          ? 'Account suspended'
          : 'Application status';

  const body =
    approvalStatus === 'pending_approval'
      ? 'Your registration is complete. MayapurBazaar will review your partner application before you can check in at your assigned store.'
      : approvalStatus === 'rejected'
        ? 'Your application was not approved. Contact support for guidance or to re-apply.'
        : 'Your partner account is suspended and cannot start store duty. Please contact support.';

  const statusTone =
    approvalStatus === 'pending_approval'
      ? 'pending'
      : approvalStatus === 'rejected' || approvalStatus === 'suspended'
        ? 'blocked'
        : 'ok';

  function onContinueApproved() {
    simulateAdminApprovalPreview();
    router.replace('/duty/check-in');
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]} testID="approval-status-screen">
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, space.lg) + space.xl },
        ]}
        showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.body}>{body}</Text>

        <View style={styles.card}>
          <Text style={styles.cardLabel}>Status</Text>
          <View
            style={[
              styles.statusPill,
              statusTone === 'pending' && styles.statusPillPending,
              statusTone === 'blocked' && styles.statusPillBlocked,
            ]}>
            <Text
              style={[
                styles.statusPillText,
                statusTone === 'blocked' && styles.statusPillTextBlocked,
              ]}>
              {APPROVAL_STATUS_LABELS[approvalStatus]}
            </Text>
          </View>
          <Text style={styles.cardMeta}>Assigned hub (after approval)</Text>
          <Text style={styles.cardStore}>{assignedStore.name}</Text>
        </View>

        {liveAuth ? (
          <View style={styles.devCard} testID="approval-live-refresh">
            <Text style={styles.devBadge}>Live status</Text>
            <Text style={styles.devTitle}>Refresh from server</Text>
            <Text style={styles.devBody}>
              Approval and registration status come from GET /me. Preview approve controls are
              disabled while live auth is on.
            </Text>
            {refreshNote ? <Text style={styles.devBody}>{refreshNote}</Text> : null}
            <ActionButton
              label={refreshing ? 'Refreshing…' : 'Refresh approval status'}
              onPress={() => {
                void refreshFromBackend();
              }}
              accessibilityLabel="Refresh approval status"
              testID="refresh-approval-status"
            />
          </View>
        ) : null}

        {!liveAuth && approvalStatus === 'pending_approval' ? (
          <View style={styles.devCard} testID="approval-dev-tools">
            <Text style={styles.devBadge}>Preview tools</Text>
            <Text style={styles.devTitle}>Ready when approved</Text>
            <Text style={styles.devBody}>
              After approval you can check in at your store and start receiving delivery orders.
            </Text>
            <ActionButton
              label="Continue to Check In"
              onPress={onContinueApproved}
              accessibilityLabel="Continue to check in"
              testID="simulate-admin-approval"
            />
            <ActionButton
              label="Application Rejected"
              variant="secondary"
              onPress={() => simulateAdminRejectionPreview()}
              accessibilityLabel="Mark application rejected"
              testID="simulate-admin-rejection"
            />
            <ActionButton
              label="Account Suspended"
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
            <Text style={styles.devTitle}>Need help?</Text>
            <Text style={styles.devBody}>
              Support can help you resolve account status and return to store duty.
            </Text>
            <ActionButton
              label="Reactivate & Check In"
              onPress={onContinueApproved}
              accessibilityLabel="Continue to check in"
              testID="simulate-admin-approval-recover"
            />
          </View>
        ) : null}

        <ActionButton
          label="Help & Support"
          variant="secondary"
          onPress={() => router.push('/support')}
          accessibilityLabel="Help and support"
          testID="approval-support"
        />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Sign out"
          onPress={() => {
            void (async () => {
              await signOut();
              router.replace('/login');
            })();
          }}
          style={({ pressed }) => [styles.signOut, pressed && styles.pressed]}
          testID="approval-sign-out">
          <Text style={styles.signOutText}>Sign out</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.cream,
  },
  content: {
    paddingHorizontal: space.lg,
    paddingTop: space.xl,
    gap: space.md,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: typeScale.title.size,
    lineHeight: typeScale.title.line,
    color: colors.text,
  },
  body: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    padding: space.lg,
    gap: space.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  cardLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
  },
  statusPill: {
    alignSelf: 'flex-start',
    backgroundColor: colors.onlineWash,
    borderRadius: radii.xs,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  statusPillPending: {
    backgroundColor: colors.softYellow,
  },
  statusPillBlocked: {
    backgroundColor: '#FCE8EA',
  },
  statusPillText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.onlineTitle,
  },
  statusPillTextBlocked: {
    color: colors.danger,
  },
  cardMeta: {
    marginTop: space.xs,
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
  },
  cardStore: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  devCard: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    padding: space.lg,
    gap: space.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  devBadge: {
    alignSelf: 'flex-start',
    fontFamily: fonts.semibold,
    fontSize: typeScale.micro.size,
    color: colors.primaryInk,
    backgroundColor: colors.softYellow,
    overflow: 'hidden',
    paddingHorizontal: space.sm,
    paddingVertical: 4,
    borderRadius: radii.xs,
  },
  devTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  devBody: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
    marginBottom: space.xs,
  },
  signOut: {
    alignItems: 'center',
    paddingVertical: space.md,
  },
  signOutText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    color: colors.danger,
  },
  pressed: {
    opacity: 0.88,
  },
});
