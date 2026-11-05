import { Redirect, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { APPROVAL_STATUS_LABELS } from '@/constants/dutyDemo';
import { colors, control, fonts, radii, shadow, space, typeScale } from '@/constants/theme';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoSession } from '@/context/DemoSessionContext';
import { resolveAccessRedirect } from '@/navigation/accessGuard';

/**
 * Application approval status — pending / rejected / suspended.
 * Includes explicitly labeled preview admin simulation controls.
 */
export default function ApprovalStatusScreen() {
  const insets = useSafeAreaInsets();
  const { session, signOut } = useDemoSession();
  const {
    approvalStatus,
    dutyStatus,
    assignedStore,
    simulateAdminApprovalPreview,
    simulateAdminRejectionPreview,
    simulateAdminSuspensionPreview,
  } = useDemoDuty();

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
          <Text style={styles.cardValue}>{APPROVAL_STATUS_LABELS[approvalStatus]}</Text>
          <Text style={styles.cardMeta}>Assigned hub (after approval)</Text>
          <Text style={styles.cardStore}>{assignedStore.name}</Text>
        </View>

        {approvalStatus === 'pending_approval' ? (
          <View style={styles.devCard} testID="approval-dev-tools">
            <Text style={styles.devTitle}>Ready when approved</Text>
            <Text style={styles.devBody}>
              After approval you can check in at your store and start receiving delivery orders.
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Continue to check in"
              onPress={onContinueApproved}
              style={({ pressed }) => [styles.devBtn, styles.devBtnPrimary, pressed && styles.pressed]}
              testID="simulate-admin-approval">
              <Text style={styles.devBtnPrimaryText}>Continue to Check In</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Mark application rejected"
              onPress={() => simulateAdminRejectionPreview()}
              style={({ pressed }) => [styles.devBtn, pressed && styles.pressed]}
              testID="simulate-admin-rejection">
              <Text style={styles.devBtnText}>Application Rejected</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Mark account suspended"
              onPress={() => simulateAdminSuspensionPreview()}
              style={({ pressed }) => [styles.devBtn, pressed && styles.pressed]}
              testID="simulate-admin-suspension">
              <Text style={styles.devBtnText}>Account Suspended</Text>
            </Pressable>
          </View>
        ) : null}

        {(approvalStatus === 'rejected' || approvalStatus === 'suspended') && (
          <View style={styles.devCard}>
            <Text style={styles.devTitle}>Need help?</Text>
            <Text style={styles.devBody}>
              Support can help you resolve account status and return to store duty.
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Continue to check in"
              onPress={onContinueApproved}
              style={({ pressed }) => [styles.devBtn, styles.devBtnPrimary, pressed && styles.pressed]}
              testID="simulate-admin-approval-recover">
              <Text style={styles.devBtnPrimaryText}>Reactivate & Check In</Text>
            </Pressable>
          </View>
        )}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Help and support"
          onPress={() => router.push('/support')}
          style={({ pressed }) => [styles.linkBtn, pressed && styles.pressed]}
          testID="approval-support">
          <Text style={styles.linkBtnText}>Help & Support</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Sign out"
          onPress={() => {
            signOut();
            router.replace('/welcome');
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
    fontFamily: fonts.extrabold,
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
    gap: 4,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    ...shadow.card,
  },
  cardLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  cardValue: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.heading.size,
    color: colors.text,
  },
  cardMeta: {
    marginTop: space.sm,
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
  devBtn: {
    minHeight: 48,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.softBackground,
    borderWidth: 1,
    borderColor: colors.border,
  },
  devBtnPrimary: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  devBtnText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  devBtnPrimaryText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.ink,
  },
  linkBtn: {
    minHeight: control.button,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  linkBtnText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    color: colors.text,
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
