import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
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

import type { DeliveryIssueReason, DemoPaymentType } from '@/constants/dashboardDemo';
import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';
import {
  DELIVERY_ISSUE_LABELS,
  DELIVERY_ISSUE_REASONS,
  getIssuePolicy,
  validateIssueNotes,
} from '@/orders/failedDelivery';

type NotesInputRef = ComponentRef<typeof TextInput>;

type ReportDeliveryIssueModalProps = {
  visible: boolean;
  orderId: string;
  dropoff: string;
  customerName?: string;
  payment?: DemoPaymentType;
  collectAmount?: string;
  /** Driver-facing title — Undelivered reuses this modal. */
  title?: string;
  selectBody?: string;
  onCancel: () => void;
  onConfirm: (payload: {
    reason: DeliveryIssueReason;
    notes: string;
    /** COD cash already taken before failing — reconciliation only, not a collection. */
    codCashRecorded?: boolean;
  }) => void;
};

export function ReportDeliveryIssueModal({
  visible,
  orderId,
  dropoff,
  customerName,
  payment,
  collectAmount,
  title = 'Report Issue',
  selectBody = 'Select a reason. Reporting does not complete or cancel the order.',
  onCancel,
  onConfirm,
}: ReportDeliveryIssueModalProps) {
  const insets = useSafeAreaInsets();
  const [reason, setReason] = useState<DeliveryIssueReason | null>(null);
  const [notes, setNotes] = useState('');
  const [codCashRecorded, setCodCashRecorded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<'select' | 'confirm'>('select');
  const keyboardOpenRef = useRef(false);
  const notesRef = useRef<NotesInputRef | null>(null);

  const policy = useMemo(() => (reason ? getIssuePolicy(reason) : null), [reason]);
  const showCodCashFlag = payment === 'COD' && Boolean(collectAmount);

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
    setCodCashRecorded(false);
    setError(null);
    setStep('select');
  }

  function dismissKeyboardOnly() {
    notesRef.current?.blur();
    Keyboard.dismiss();
  }

  function resetAndClose() {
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

  function onContinue() {
    dismissKeyboardOnly();
    if (!reason) {
      setError('Select an issue reason.');
      return;
    }
    const notesCheck = validateIssueNotes(reason, notes);
    if (!notesCheck.ok) {
      setError(notesCheck.message);
      return;
    }
    setError(null);
    setStep('confirm');
  }

  function onSubmit() {
    if (!reason) return;
    const notesCheck = validateIssueNotes(reason, notes);
    if (!notesCheck.ok) {
      setError(notesCheck.message);
      setStep('select');
      return;
    }
    dismissKeyboardOnly();
    onConfirm({
      reason,
      notes: notes.trim(),
      codCashRecorded: showCodCashFlag ? codCashRecorded : undefined,
    });
    resetForm();
  }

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
          testID="report-issue-backdrop">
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
          <View style={styles.sheet} accessibilityRole="alert" testID="report-issue-sheet">
            <ScrollView
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              showsVerticalScrollIndicator={false}
              bounces={false}
              contentContainerStyle={styles.scrollContent}>
              <Text style={styles.title}>
                {step === 'select' ? title : `Confirm ${title}`}
              </Text>
              <Text style={styles.body}>
                {step === 'select'
                  ? selectBody
                  : 'Confirm details. The order stays active until you retry, return, or complete delivery.'}
              </Text>

              <View style={styles.meta}>
                <Text style={styles.metaLabel}>Order</Text>
                <Text style={styles.metaValue} testID="report-issue-order">
                  #{orderId}
                </Text>
                {customerName?.trim() ? (
                  <>
                    <Text style={styles.metaLabel}>Customer</Text>
                    <Text style={styles.metaValue}>{customerName.trim()}</Text>
                  </>
                ) : null}
                <Text style={styles.metaLabel}>Address</Text>
                <Text style={styles.metaValue} numberOfLines={2}>
                  {dropoff}
                </Text>
              </View>

              {step === 'select' ? (
                <View style={styles.reasonList}>
                  {DELIVERY_ISSUE_REASONS.map((item) => {
                    const selected = reason === item;
                    return (
                      <Pressable
                        key={item}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        onPress={() => {
                          dismissKeyboardOnly();
                          setReason(item);
                          setError(null);
                        }}
                        style={[styles.reasonRow, selected && styles.reasonRowOn]}
                        testID={`report-reason-${item}`}>
                        <View style={[styles.radio, selected && styles.radioOn]} />
                        <Text style={styles.reasonText}>{DELIVERY_ISSUE_LABELS[item]}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : (
                <View style={styles.confirmBlock} testID="report-issue-confirm-step">
                  <Text style={styles.confirmLabel}>Reason</Text>
                  <Text style={styles.confirmValue}>
                    {reason ? DELIVERY_ISSUE_LABELS[reason] : '—'}
                  </Text>
                  {policy ? (
                    <>
                      <Text style={styles.confirmLabel}>Next steps</Text>
                      <Text style={styles.confirmValue}>{policy.nextSteps}</Text>
                    </>
                  ) : null}
                </View>
              )}

              {step === 'select' ? (
                <>
                  {showCodCashFlag ? (
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: codCashRecorded }}
                      accessibilityLabel={`COD cash already collected ${collectAmount}`}
                      onPress={() => {
                        dismissKeyboardOnly();
                        setCodCashRecorded((prev) => !prev);
                      }}
                      style={styles.checkRow}
                      testID="report-issue-cod-cash">
                      <View style={[styles.checkbox, codCashRecorded && styles.checkboxOn]}>
                        {codCashRecorded ? <View style={styles.checkboxMark} /> : null}
                      </View>
                      <Text style={styles.checkLabel}>
                        COD cash already collected · {collectAmount} (reconciliation only)
                      </Text>
                    </Pressable>
                  ) : null}
                  <Text style={styles.notesLabel}>
                    Notes{policy?.notesRequired ? ' (required)' : ' (optional)'}
                  </Text>
                  <TextInput
                    ref={notesRef}
                    value={notes}
                    onChangeText={(text) => {
                      setNotes(text);
                      setError(null);
                    }}
                    placeholder="Add relevant details"
                    placeholderTextColor={colors.textSecondary}
                    multiline
                    style={styles.notesInput}
                    testID="report-issue-notes"
                  />
                </>
              ) : (
                <>
                  {notes.trim() ? (
                    <View style={styles.confirmBlock}>
                      <Text style={styles.confirmLabel}>Notes</Text>
                      <Text style={styles.confirmValue}>{notes.trim()}</Text>
                    </View>
                  ) : null}
                  {showCodCashFlag && codCashRecorded ? (
                    <View style={styles.confirmBlock} testID="report-issue-cod-confirm">
                      <Text style={styles.confirmLabel}>COD</Text>
                      <Text style={styles.confirmValue}>
                        Cash already collected · {collectAmount} — will flag reconciliation, not a
                        settled collection.
                      </Text>
                    </View>
                  ) : null}
                </>
              )}

              {error ? (
                <Text accessibilityRole="alert" style={styles.error} testID="report-issue-error">
                  {error}
                </Text>
              ) : null}
            </ScrollView>

            <View style={styles.actions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={step === 'confirm' ? 'Back' : 'Cancel'}
                onPress={() => {
                  dismissKeyboardOnly();
                  if (step === 'confirm') {
                    setStep('select');
                    return;
                  }
                  resetAndClose();
                }}
                style={({ pressed }) => [styles.btn, styles.btnGhost, pressed && styles.pressed]}
                testID="report-issue-cancel">
                <Text style={styles.btnGhostText}>{step === 'confirm' ? 'Back' : 'Cancel'}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={step === 'confirm' ? 'Submit issue' : 'Continue'}
                onPress={step === 'confirm' ? onSubmit : onContinue}
                style={({ pressed }) => [styles.btn, styles.btnPrimary, pressed && styles.pressed]}
                testID="report-issue-submit">
                <Text style={styles.btnPrimaryText}>
                  {step === 'confirm' ? 'Confirm Issue' : 'Continue'}
                </Text>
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
  confirmBlock: {
    gap: 4,
    backgroundColor: colors.white,
    borderRadius: radii.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    padding: space.md,
  },
  confirmLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  confirmValue: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
    marginBottom: space.sm,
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
  pressed: {
    opacity: 0.88,
  },
});
