import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { SlideToConfirm } from '@/components/ui/SlideToConfirm';
import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';

type PickupConfirmModalProps = {
  visible: boolean;
  orderId: string;
  storeName: string;
  /** When false, Confirm Pickup stays disabled (pickup QR gate). */
  pickupVerified?: boolean;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => boolean | void | Promise<boolean | void>;
};

export function PickupConfirmModal({
  visible,
  orderId,
  storeName,
  pickupVerified = false,
  busy = false,
  onCancel,
  onConfirm,
}: PickupConfirmModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      {/* Android Modals sit outside the app root view — gestures need their own root. */}
      <GestureHandlerRootView style={styles.gestureRoot}>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} accessibilityLabel="Dismiss" />
          <View style={styles.sheet} accessibilityRole="alert" testID="pickup-confirmation">
            <Text style={styles.title}>Confirm pickup?</Text>
            <Text style={styles.body}>
              Confirm that you have collected the packed order from {storeName}.
            </Text>
            {!pickupVerified ? (
              <Text style={styles.gateHint} testID="pickup-unverified-hint">
                Scan the pickup QR or enter the 4-digit pickup code before confirming.
              </Text>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel pickup confirmation"
              onPress={onCancel}
              style={({ pressed }) => [styles.cancelBtn, pressed && styles.pressed]}
              testID="pickup-cancel">
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <SlideToConfirm
              key={`pickup:${orderId}:${visible ? '1' : '0'}`}
              label="Slide to Confirm Pickup"
              resetKey={`pickup:${orderId}:${visible ? '1' : '0'}`}
              disabled={!pickupVerified || busy}
              loading={busy}
              onConfirm={onConfirm}
              testID="pickup-confirm-slide"
              accessibilityHint="Swipe to confirm pickup for this order only after the pickup code is verified."
            />
          </View>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  gestureRoot: {
    flex: 1,
  },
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
    borderRadius: radii.md,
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
  gateHint: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.danger,
  },
  cancelBtn: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.sm,
    backgroundColor: colors.softBackground,
  },
  cancelText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  pressed: {
    opacity: 0.88,
  },
});
