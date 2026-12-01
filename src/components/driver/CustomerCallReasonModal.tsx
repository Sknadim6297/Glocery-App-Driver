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
 * Options only — no instructional copy.
 */
export function CustomerCallReasonModal({
  visible,
  orderId,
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
      resetForm();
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
            accessibilityLabel="Close"
          />
          <View style={styles.sheet} accessibilityRole="alert" testID="customer-call-reason-sheet">
            <Text style={styles.hiddenOrder} testID="customer-call-reason-order">
              #{orderId}
            </Text>
            <Text style={styles.title} accessibilityRole="header">
              Calling Reason
            </Text>

            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              showsVerticalScrollIndicator
              bounces={false}
              nestedScrollEnabled>
              <View style={styles.reasonList} testID="customer-call-reason-list">
                {CUSTOMER_CALL_REASONS.map((item) => {
                  const selected = reason === item;
                  return (
                    <Pressable
                      key={item}
                      accessibilityRole="radio"
                      accessibilityState={{ selected, disabled: locked }}
                      accessibilityLabel={CUSTOMER_CALL_LABELS[item]}
                      disabled={locked}
                      onPress={() => {
                        dismissKeyboardOnly();
                        setReason(item);
                        if (item !== 'other') setNotes('');
                        setError(null);
                      }}
                      style={({ pressed }) => [
                        styles.reasonRow,
                        selected && styles.reasonRowOn,
                        pressed && !locked && styles.pressed,
                      ]}
                      testID={`customer-call-reason-${item}`}>
                      <View style={[styles.radio, selected && styles.radioOn]} />
                      <Text style={[styles.reasonText, selected && styles.reasonTextOn]}>
                        {CUSTOMER_CALL_LABELS[item]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {reason === 'other' ? (
                <TextInput
                  ref={notesRef}
                  value={notes}
                  editable={!locked}
                  onChangeText={(text) => {
                    setNotes(text);
                    setError(null);
                  }}
                  placeholder="Brief explanation"
                  placeholderTextColor={colors.textSecondary}
                  multiline
                  style={styles.notesInput}
                  testID="customer-call-reason-notes"
                />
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
                accessibilityLabel="Call customer"
                disabled={locked || !reason}
                onPress={onSubmit}
                style={({ pressed }) => [
                  styles.btn,
                  styles.btnPrimary,
                  (locked || !reason) && styles.btnDisabled,
                  pressed && !locked && !!reason && styles.pressed,
                ]}
                testID="customer-call-reason-submit">
                <Text style={styles.btnPrimaryText}>{locked ? 'Opening…' : 'Call'}</Text>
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
    maxHeight: '90%',
    backgroundColor: colors.cream,
    borderRadius: radii.sheet,
    overflow: 'hidden',
    ...shadow.fab,
  },
  hiddenOrder: {
    position: 'absolute' as const,
    width: 1,
    height: 1,
    opacity: 0,
  },
  title: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.title.size,
    lineHeight: typeScale.title.line,
    color: colors.text,
    paddingHorizontal: space.lg,
    paddingTop: space.lg,
    paddingBottom: space.sm,
  },
  scroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  scrollContent: {
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    paddingBottom: space.md,
    gap: space.sm,
  },
  reasonList: {
    gap: space.sm,
  },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 52,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  reasonRowOn: {
    borderColor: colors.primaryInk,
    backgroundColor: colors.softYellow,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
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
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.text,
  },
  reasonTextOn: {
    color: colors.ink,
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
