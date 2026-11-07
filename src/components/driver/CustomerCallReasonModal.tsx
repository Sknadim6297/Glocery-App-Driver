import { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { CustomerCallReason } from '@/constants/dashboardDemo';
import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';
import {
  CUSTOMER_CALL_LABELS,
  CUSTOMER_CALL_REASONS,
  validateCustomerCallNotes,
} from '@/orders/customerCall';

type NotesInputRef = ComponentRef<typeof TextInput>;

type CustomerCallReasonModalProps = {
  visible: boolean;
  orderId: string;
  customerName?: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: (payload: { reason: CustomerCallReason; notes: string }) => void;
};

/**
 * Reason required before opening the customer dialer.
 * Does not claim the call was answered or completed.
 */
export function CustomerCallReasonModal({
  visible,
  orderId,
  customerName,
  busy = false,
  onCancel,
  onConfirm,
}: CustomerCallReasonModalProps) {
  const insets = useSafeAreaInsets();
  const [reason, setReason] = useState<CustomerCallReason | null>(null);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const keyboardOpenRef = useRef(false);
  const notesRef = useRef<NotesInputRef | null>(null);

  useEffect(() => {
    if (!visible) {
      keyboardOpenRef.current = false;
      Keyboard.dismiss();
      return;
    }
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const onShow = Keyboard.addListener(showEvent, () => {
      keyboardOpenRef.current = true;
    });
    const onHide = Keyboard.addListener(hideEvent, () => {
      keyboardOpenRef.current = false;
    });
    return () => {
      onShow.remove();
      onHide.remove();
    };
  }, [visible]);

  function resetForm() {
    setReason(null);
    setNotes('');
    setError(null);
  }

  function dismissKeyboardOnly() {
    notesRef.current?.blur();
    Keyboard.dismiss();
  }

  function resetAndClose() {
    if (busy) return;
    dismissKeyboardOnly();
    resetForm();
    onCancel();
  }

  function handleRequestClose() {
    if (keyboardOpenRef.current) {
      dismissKeyboardOnly();
      return;
    }
    resetAndClose();
  }

  function onSubmit() {
    if (busy) return;
    dismissKeyboardOnly();
    if (!reason) {
      setError('Select a call reason.');
      return;
    }
    const notesCheck = validateCustomerCallNotes(reason, notes);
    if (!notesCheck.ok) {
      setError(notesCheck.message);
      return;
    }
    setError(null);
    onConfirm({ reason, notes: notes.trim() });
  }

  const locked = busy;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleRequestClose}
      statusBarTranslucent>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}>
        <View
          style={[styles.backdrop, { paddingBottom: Math.max(insets.bottom, space.sm) }]}
          testID="customer-call-reason-backdrop">
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => {
              if (keyboardOpenRef.current) {
                dismissKeyboardOnly();
                return;
              }
              resetAndClose();
            }}
            accessibilityLabel="Dismiss keyboard or close"
          />
          <View style={styles.sheet} accessibilityRole="alert" testID="customer-call-reason-sheet">
            <ScrollView
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              showsVerticalScrollIndicator={false}
              bounces={false}
              contentContainerStyle={styles.scrollContent}>
              <Text style={styles.title}>Call reason</Text>
              <Text style={styles.body}>
                Select why you are calling. This records intent only — it does not mark the call as
                answered.
              </Text>

              <View style={styles.meta}>
                <Text style={styles.metaLabel}>Order</Text>
                <Text style={styles.metaValue} testID="customer-call-reason-order">
                  #{orderId}
                </Text>
                {customerName?.trim() ? (
                  <>
                    <Text style={styles.metaLabel}>Customer</Text>
                    <Text style={styles.metaValue}>{customerName.trim()}</Text>
                  </>
                ) : null}
              </View>

              <View style={styles.reasonList}>
                {CUSTOMER_CALL_REASONS.map((item) => {
                  const selected = reason === item;
                  return (
                    <Pressable
                      key={item}
                      accessibilityRole="radio"
                      accessibilityState={{ selected, disabled: locked }}
                      disabled={locked}
                      onPress={() => {
                        dismissKeyboardOnly();
                        setReason(item);
                        setError(null);
                      }}
                      style={[styles.reasonRow, selected && styles.reasonRowOn]}
                      testID={`customer-call-reason-${item}`}>
                      <View style={[styles.radio, selected && styles.radioOn]} />
                      <Text style={styles.reasonText}>{CUSTOMER_CALL_LABELS[item]}</Text>
                    </Pressable>
                  );
                })}
              </View>

              {reason === 'other' ? (
                <>
                  <Text style={styles.notesLabel}>Explanation (required)</Text>
                  <TextInput
                    ref={notesRef}
                    value={notes}
                    editable={!locked}
                    onChangeText={(text) => {
                      setNotes(text);
                      setError(null);
                    }}
                    placeholder="Briefly explain the call reason"
                    placeholderTextColor={colors.textSecondary}
                    multiline
                    style={styles.notesInput}
                    testID="customer-call-reason-notes"
                  />
                </>
              ) : null}

              {error ? (
                <Text
                  accessibilityRole="alert"
                  style={styles.error}
                  testID="customer-call-reason-error">
                  {error}
                </Text>
              ) : null}
            </ScrollView>

            <View style={styles.actions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cancel"
                disabled={locked}
                onPress={resetAndClose}
                style={({ pressed }) => [
                  styles.btn,
                  styles.btnGhost,
                  locked && styles.btnDisabled,
                  pressed && !locked && styles.pressed,
                ]}
                testID="customer-call-reason-cancel">
                <Text style={styles.btnGhostText}>Cancel</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Continue to dialer"
                disabled={locked}
                onPress={onSubmit}
                style={({ pressed }) => [
                  styles.btn,
                  styles.btnPrimary,
                  locked && styles.btnDisabled,
                  pressed && !locked && styles.pressed,
                ]}
                testID="customer-call-reason-submit">
                <Text style={styles.btnPrimaryText}>{locked ? 'Opening…' : 'Call Customer'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 18, 32, 0.48)',
    justifyContent: 'flex-end',
    paddingHorizontal: space.lg,
    paddingTop: space.md,
  },
  sheet: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    maxHeight: '88%',
    backgroundColor: colors.cream,
    borderRadius: radii.sheet,
    overflow: 'hidden',
    ...shadow.fab,
  },
  scrollContent: {
    paddingHorizontal: space.lg,
    paddingTop: space.lg,
    paddingBottom: space.md,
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
    letterSpacing: 0.3,
  },
  metaValue: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  reasonList: {
    gap: space.sm,
  },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 48,
    borderRadius: radii.xs,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    paddingHorizontal: space.md,
  },
  reasonRowOn: {
    borderColor: colors.primaryInk,
    backgroundColor: colors.softYellow,
  },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  radioOn: {
    borderColor: colors.primaryInk,
    backgroundColor: colors.primary,
  },
  reasonText: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  notesLabel: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  notesInput: {
    minHeight: 72,
    borderRadius: radii.xs,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    color: colors.text,
    textAlignVertical: 'top',
  },
  error: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.danger,
  },
  actions: {
    flexDirection: 'row',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    paddingBottom: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSubtle,
    backgroundColor: colors.cream,
  },
  btn: {
    flex: 1,
    minHeight: 48,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnGhost: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  btnGhostText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  btnPrimary: {
    backgroundColor: colors.primary,
  },
  btnPrimaryText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.ink,
  },
  btnDisabled: {
    opacity: 0.5,
  },
  pressed: {
    opacity: 0.88,
  },
});
