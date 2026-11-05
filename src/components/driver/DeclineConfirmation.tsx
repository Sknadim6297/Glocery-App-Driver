import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';

type DeclineConfirmationProps = {
  visible: boolean;
  orderId: string | null;
  onCancel: () => void;
  onConfirm: () => void;
};

export function DeclineConfirmation({
  visible,
  orderId,
  onCancel,
  onConfirm,
}: DeclineConfirmationProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} accessibilityLabel="Dismiss" />
        <View style={styles.sheet} accessibilityRole="alert" testID="decline-confirmation">
          <Text style={styles.title}>Decline request?</Text>
          <Text style={styles.body}>
            {orderId
              ? `Order #${orderId} will be removed from your available requests.`
              : 'This request will be removed from your available requests.'}
          </Text>
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel decline"
              onPress={onCancel}
              style={({ pressed }) => [styles.btn, styles.btnGhost, pressed && styles.pressed]}
              testID="decline-cancel">
              <Text style={styles.btnGhostText}>Keep</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Confirm decline"
              onPress={onConfirm}
              style={({ pressed }) => [styles.btn, styles.btnDanger, pressed && styles.pressed]}
              testID="decline-confirm">
              <Text style={styles.btnDangerText}>Decline</Text>
            </Pressable>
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
