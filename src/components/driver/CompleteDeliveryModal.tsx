import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import type { DemoPaymentType } from '@/constants/dashboardDemo';
import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';

type CompleteDeliveryModalProps = {
  visible: boolean;
  orderId: string;
  dropoff: string;
  payment: DemoPaymentType;
  collectAmount?: string;
  /** Bump to reset COD checkbox when reopening. */
  resetKey?: number;
  onCancel: () => void;
  onConfirm: (cashCollectedConfirmed: boolean) => void;
};

function CompleteDeliveryForm({
  orderId,
  dropoff,
  payment,
  collectAmount,
  onCancel,
  onConfirm,
}: Omit<CompleteDeliveryModalProps, 'visible' | 'resetKey'>) {
  const [cashCollected, setCashCollected] = useState(false);
  const isCod = payment === 'COD';
  const codReady = !isCod || (Boolean(collectAmount) && cashCollected);
  const codBlocked = isCod && !collectAmount;

  return (
    <View style={styles.sheet} accessibilityRole="alert" testID="complete-delivery-confirmation">
      <Text style={styles.title}>Complete delivery?</Text>
      <Text style={styles.body}>Confirm handoff for order #{orderId}.</Text>

      <View style={styles.detailBlock}>
        <Text style={styles.detailLabel}>Delivery address</Text>
        <Text style={styles.detailValue}>{dropoff}</Text>
      </View>
      <View style={styles.detailBlock}>
        <Text style={styles.detailLabel}>Payment</Text>
        <Text style={styles.detailValue}>
          {isCod ? `COD${collectAmount ? ` · Collect ${collectAmount}` : ''}` : 'Prepaid'}
        </Text>
      </View>

      {codBlocked ? (
        <Text style={styles.warn} testID="complete-cod-missing">
          COD collection amount is missing. This delivery cannot be completed.
        </Text>
      ) : null}

      {isCod && collectAmount ? (
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: cashCollected }}
          accessibilityLabel="Cash collected"
          onPress={() => setCashCollected((prev) => !prev)}
          style={styles.checkRow}
          testID="complete-cash-collected">
          <View style={[styles.checkbox, cashCollected && styles.checkboxOn]}>
            {cashCollected ? <View style={styles.checkboxMark} /> : null}
          </View>
          <Text style={styles.checkLabel}>Cash collected · {collectAmount}</Text>
        </Pressable>
      ) : null}

      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancel complete delivery"
          onPress={onCancel}
          style={({ pressed }) => [styles.btn, styles.btnGhost, pressed && styles.pressed]}
          testID="complete-cancel">
          <Text style={styles.btnGhostText}>Cancel</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Confirm complete delivery"
          disabled={!codReady || codBlocked}
          onPress={() => onConfirm(cashCollected)}
          style={({ pressed }) => [
            styles.btn,
            styles.btnPrimary,
            (!codReady || codBlocked) && styles.btnDisabled,
            pressed && codReady && !codBlocked && styles.pressed,
          ]}
          testID="complete-confirm">
          <Text style={styles.btnPrimaryText}>Complete</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function CompleteDeliveryModal({
  visible,
  orderId,
  dropoff,
  payment,
  collectAmount,
  resetKey = 0,
  onCancel,
  onConfirm,
}: CompleteDeliveryModalProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} accessibilityLabel="Dismiss" />
        {visible ? (
          <CompleteDeliveryForm
            key={resetKey}
            orderId={orderId}
            dropoff={dropoff}
            payment={payment}
            collectAmount={collectAmount}
            onCancel={onCancel}
            onConfirm={onConfirm}
          />
        ) : null}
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
  detailBlock: {
    gap: 2,
  },
  detailLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  detailValue: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
  },
  warn: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.danger,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 44,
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
  btnPrimary: {
    backgroundColor: colors.primary,
  },
  btnDisabled: {
    opacity: 0.45,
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
