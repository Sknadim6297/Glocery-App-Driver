import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';

type LogoutConfirmationProps = {
  visible: boolean;
  /** Block logout while any delivery is still running (same rule as checkout). */
  blockedByRunningOrders?: boolean;
  runningCount?: number;
  onCancel: () => void;
  onConfirm: () => void;
};

export function LogoutConfirmation({
  visible,
  blockedByRunningOrders = false,
  runningCount = 0,
  onCancel,
  onConfirm,
}: LogoutConfirmationProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} accessibilityLabel="Dismiss" />
        <View style={styles.sheet} accessibilityRole="alert" testID="logout-confirmation">
          <Text style={styles.title}>
            {blockedByRunningOrders ? 'Finish running orders first' : 'Log out?'}
          </Text>
          <Text style={styles.body}>
            {blockedByRunningOrders
              ? `You still have ${runningCount} running ${
                  runningCount === 1 ? 'order' : 'orders'
                }. Complete, return, or resolve them before logging out — same as check-out.`
              : 'You will return to the welcome screen and end your current session.'}
          </Text>
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={blockedByRunningOrders ? 'Close' : 'Cancel logout'}
              onPress={onCancel}
              style={({ pressed }) => [styles.btn, styles.btnGhost, pressed && styles.pressed]}
              testID="logout-cancel">
              <Text style={styles.btnGhostText}>{blockedByRunningOrders ? 'OK' : 'Cancel'}</Text>
            </Pressable>
            {!blockedByRunningOrders ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Confirm logout"
                onPress={onConfirm}
                style={({ pressed }) => [styles.btn, styles.btnDanger, pressed && styles.pressed]}
                testID="logout-confirm">
                <Text style={styles.btnDangerText}>Logout</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(23, 26, 32, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.xl,
  },
  sheet: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    padding: space.xl,
    gap: space.md,
    ...shadow.soft,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.text,
  },
  body: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
  },
  actions: {
    marginTop: space.sm,
    flexDirection: 'row',
    gap: space.sm,
  },
  btn: {
    flex: 1,
    minHeight: 48,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnGhost: {
    backgroundColor: colors.softBackground,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
  },
  btnGhostText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  btnDanger: {
    backgroundColor: '#FCECEE',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#F0C4C8',
  },
  btnDangerText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.danger,
  },
  pressed: {
    opacity: 0.88,
  },
});
