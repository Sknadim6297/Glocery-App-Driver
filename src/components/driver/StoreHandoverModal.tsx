import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { SlideToConfirm } from '@/components/ui/SlideToConfirm';
import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';

type StoreHandoverModalProps = {
  visible: boolean;
  orderId: string;
  storeName: string;
  issueReason: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => boolean | void | Promise<boolean | void>;
};

export function StoreHandoverModal({
  visible,
  orderId,
  storeName,
  issueReason,
  busy = false,
  onCancel,
  onConfirm,
}: StoreHandoverModalProps) {
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [slideEpoch, setSlideEpoch] = useState(0);

  function close() {
    setConfirmed(false);
    setError(null);
    onCancel();
  }

  function onSlideConfirm(): boolean {
    if (!confirmed) {
      setError('Confirm store handover before completing the return.');
      setSlideEpoch((value) => value + 1);
      return false;
    }
    setError(null);
    const result = onConfirm();
    if (result === false) {
      setSlideEpoch((value) => value + 1);
      return false;
    }
    setConfirmed(false);
    return true;
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <GestureHandlerRootView style={styles.gestureRoot}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Dismiss" />
        <View style={styles.sheet} accessibilityRole="alert" testID="store-handover-sheet">
          <Text style={styles.title}>Store Handover</Text>
          <Text style={styles.body}>
            Confirm the store has received this return. Completing return does not count as a
            successful customer delivery.
          </Text>
          <View style={styles.meta}>
            <Text style={styles.metaLabel}>Order</Text>
            <Text style={styles.metaValue}>#{orderId}</Text>
            <Text style={styles.metaLabel}>Store</Text>
            <Text style={styles.metaValue}>{storeName}</Text>
            <Text style={styles.metaLabel}>Issue</Text>
            <Text style={styles.metaValue}>{issueReason}</Text>
          </View>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: confirmed }}
            onPress={() => {
              setConfirmed((prev) => !prev);
              setError(null);
            }}
            style={styles.checkRow}
            testID="handover-confirm-check">
            <View style={[styles.checkbox, confirmed && styles.checkboxOn]}>
              {confirmed ? <View style={styles.checkboxMark} /> : null}
            </View>
            <Text style={styles.checkLabel}>Package handed over to store staff</Text>
          </Pressable>
          {error ? (
            <Text accessibilityRole="alert" style={styles.error} testID="handover-error">
              {error}
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            onPress={close}
            style={({ pressed }) => [styles.cancelBtn, pressed && styles.pressed]}
            testID="handover-cancel">
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
          <SlideToConfirm
            key={`handover:${orderId}:${confirmed ? '1' : '0'}:${slideEpoch}:${visible ? '1' : '0'}`}
            label="Slide to Confirm Handover"
            resetKey={`handover:${orderId}:${confirmed ? '1' : '0'}:${slideEpoch}:${visible ? '1' : '0'}`}
            disabled={!confirmed || busy}
            loading={busy}
            onConfirm={onSlideConfirm}
            testID="handover-confirm-slide"
            statusMessage={!confirmed ? 'Check handover before sliding.' : null}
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
    justifyContent: 'flex-end',
    paddingHorizontal: space.lg,
    paddingBottom: space.xl,
  },
  sheet: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    backgroundColor: colors.cream,
    borderRadius: radii.sheet,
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
  meta: {
    gap: 2,
    backgroundColor: colors.white,
    borderRadius: radii.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    padding: space.md,
  },
  metaLabel: {
    marginTop: 4,
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
    textTransform: 'uppercase',
  },
  metaValue: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 44,
    backgroundColor: colors.white,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    paddingHorizontal: space.md,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  checkboxOn: {
    borderColor: colors.primaryInk,
    backgroundColor: colors.primary,
  },
  checkboxMark: {
    width: 10,
    height: 6,
    borderLeftWidth: 2,
    borderBottomWidth: 2,
    borderColor: colors.ink,
    transform: [{ rotate: '-45deg' }, { translateY: -1 }],
  },
  checkLabel: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  error: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.danger,
  },
  cancelBtn: {
    minHeight: 44,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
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
