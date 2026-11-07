import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { SlideToConfirm } from '@/components/ui/SlideToConfirm';
import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';

type ProofPhotoConfirmModalProps = {
  visible: boolean;
  orderId: string;
  photoCount: number;
  busy?: boolean;
  onGoBack: () => void;
  onConfirm: () => void;
};

/**
 * Confirm local proof photos before leaving Proof of Delivery.
 * Photos stay on-device preview data — not server-verified.
 */
export function ProofPhotoConfirmModal({
  visible,
  orderId,
  photoCount,
  busy = false,
  onGoBack,
  onConfirm,
}: ProofPhotoConfirmModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onGoBack}>
      <GestureHandlerRootView style={styles.gestureRoot}>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onGoBack} accessibilityLabel="Dismiss" />
          <View style={styles.sheet} accessibilityRole="alert" testID="proof-photo-confirmation">
            <Text style={styles.title}>Confirm delivery photos?</Text>
            <Text style={styles.body}>
              {photoCount} photo{photoCount === 1 ? '' : 's'} will be kept for this order as local
              preview proof. This does not complete the delivery or upload to a server.
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back to edit photos"
              onPress={onGoBack}
              style={({ pressed }) => [styles.cancelBtn, pressed && styles.pressed]}
              testID="proof-photo-go-back">
              <Text style={styles.cancelText}>Go Back</Text>
            </Pressable>
            <SlideToConfirm
              key={`proof:${orderId}:${visible ? '1' : '0'}`}
              label="Slide to Confirm Photos"
              resetKey={`proof:${orderId}:${visible ? '1' : '0'}`}
              disabled={busy || photoCount < 1}
              loading={busy}
              onConfirm={onConfirm}
              testID="proof-photo-confirm-slide"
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
