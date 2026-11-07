import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { SlideToConfirm } from '@/components/ui/SlideToConfirm';
import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';

type PieceReviewConfirmModalProps = {
  visible: boolean;
  orderId: string;
  deliveredPieces: number;
  orderedPieces: number;
  busy?: boolean;
  onGoBack: () => void;
  onConfirm: () => void;
};

/**
 * Confirm delivered quantities before leaving Piece Review.
 * Go Back keeps the draft editable; slide writes consentedQty.
 */
export function PieceReviewConfirmModal({
  visible,
  orderId,
  deliveredPieces,
  orderedPieces,
  busy = false,
  onGoBack,
  onConfirm,
}: PieceReviewConfirmModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onGoBack}>
      <GestureHandlerRootView style={styles.gestureRoot}>
        <View style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onGoBack} accessibilityLabel="Dismiss" />
          <View style={styles.sheet} accessibilityRole="alert" testID="piece-review-confirmation">
            <Text style={styles.title}>Confirm quantities?</Text>
            <Text style={styles.body}>
              You are marking {deliveredPieces} of {orderedPieces} ordered pieces as delivered. This
              does not complete the delivery yet.
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back to edit quantities"
              onPress={onGoBack}
              style={({ pressed }) => [styles.cancelBtn, pressed && styles.pressed]}
              testID="piece-review-go-back">
              <Text style={styles.cancelText}>Go Back to Edit</Text>
            </Pressable>
            <SlideToConfirm
              key={`piece-review:${orderId}:${visible ? '1' : '0'}`}
              label="Slide to Confirm Review"
              resetKey={`piece-review:${orderId}:${visible ? '1' : '0'}`}
              disabled={busy}
              loading={busy}
              onConfirm={onConfirm}
              testID="piece-review-confirm-slide"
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
    paddingHorizontal: space.sm,
  },
  cancelText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.text,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.88,
  },
});
