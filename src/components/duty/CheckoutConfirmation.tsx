import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';

type CheckoutConfirmationProps = {
  visible: boolean;
  checkInTime: string | null;
  blockedByActiveDelivery: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

export function CheckoutConfirmation({
  visible,
  checkInTime,
  blockedByActiveDelivery,
  onCancel,
  onConfirm,
}: CheckoutConfirmationProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} accessibilityLabel="Dismiss" />
        <View style={styles.sheet} accessibilityRole="alert" testID="checkout-confirmation">
          <Text style={styles.title}>
            {blockedByActiveDelivery ? 'Finish delivery first' : 'End your shift?'}
          </Text>
          <Text style={styles.body}>
            {blockedByActiveDelivery
              ? 'You still have an active delivery. Complete it before checking out.'
              : `Checking out ends today’s store duty${checkInTime ? ` (started at ${checkInTime})` : ''}. You will stop receiving new order offers.`}
          </Text>
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel check out"
              onPress={onCancel}
              style={({ pressed }) => [styles.btn, styles.btnGhost, pressed && styles.pressed]}
              testID="checkout-cancel">
              <Text style={styles.btnGhostText}>
                {blockedByActiveDelivery ? 'Back' : 'Stay on duty'}
              </Text>
            </Pressable>
            {!blockedByActiveDelivery ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Confirm check out"
                onPress={onConfirm}
                style={({ pressed }) => [styles.btn, styles.btnDanger, pressed && styles.pressed]}
                testID="checkout-confirm">
                <Text style={styles.btnDangerText}>Check Out</Text>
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
    backgroundColor: 'rgba(11, 18, 32, 0.48)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.xl,
  },
  sheet: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    padding: space.xl,
    gap: space.md,
    ...shadow.fab,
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
  },
  btnGhostText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  btnDanger: {
    backgroundColor: colors.danger,
  },
  btnDangerText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    color: colors.white,
  },
  pressed: {
    opacity: 0.88,
  },
});
