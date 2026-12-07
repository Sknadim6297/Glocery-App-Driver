import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';

type CheckoutConfirmationProps = {
  visible: boolean;
  checkInTime: string | null;
  blockedByActiveDelivery: boolean;
  /** Strict policy — must settle COD first. */
  blockedByCodSettlement?: boolean;
  activeDeliveryCount?: number;
  /** Soft policy — show ack for outstanding COD. */
  hasOutstandingCod?: boolean;
  pendingCodLabel?: string;
  loading?: boolean;
  error?: string | null;
  onCancel: () => void;
  onConfirm: (acknowledgePendingCod: boolean) => void;
};

export function CheckoutConfirmation({
  visible,
  checkInTime,
  blockedByActiveDelivery,
  blockedByCodSettlement = false,
  activeDeliveryCount = 0,
  hasOutstandingCod = false,
  pendingCodLabel,
  loading = false,
  error,
  onCancel,
  onConfirm,
}: CheckoutConfirmationProps) {
  const [ackCod, setAckCod] = useState(false);
  const hardBlocked = blockedByActiveDelivery || blockedByCodSettlement;
  const needsCodAck = !hardBlocked && hasOutstandingCod;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={() => {
        if (!loading) onCancel();
      }}
      onShow={() => setAckCod(false)}>
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          disabled={loading}
          onPress={onCancel}
          accessibilityRole="button"
          accessibilityLabel="Dismiss"
        />
        <View style={styles.sheet} accessibilityRole="alert" testID="checkout-confirmation">
          <Text style={styles.title}>
            {blockedByActiveDelivery
              ? 'Finish assignments first'
              : blockedByCodSettlement
                ? 'Settle COD first'
                : 'End your shift?'}
          </Text>
          <Text style={styles.body}>
            {blockedByActiveDelivery
              ? `You still have ${activeDeliveryCount || 'an'} unfinished ${activeDeliveryCount === 1 ? 'delivery' : activeDeliveryCount > 1 ? 'deliveries or returns' : 'delivery or return'}. Complete or hand over every open assignment before checking out.`
              : blockedByCodSettlement
                ? 'Pending COD cash must be settled with the store before check out under the current store policy.'
                : `Checking out ends today’s store duty${checkInTime ? ` (started at ${checkInTime})` : ''}. You will stop receiving new order offers.`}
          </Text>

          {error ? (
            <Text style={styles.error} accessibilityRole="alert" testID="checkout-error">
              {error}
            </Text>
          ) : null}

          {needsCodAck ? (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: ackCod }}
              disabled={loading}
              onPress={() => setAckCod((prev) => !prev)}
              style={styles.ackRow}
              testID="checkout-cod-ack">
              <View style={[styles.checkbox, ackCod && styles.checkboxOn]}>
                {ackCod ? <View style={styles.checkboxMark} /> : null}
              </View>
              <Text style={styles.ackLabel}>
                I still hold unsettled COD
                {pendingCodLabel ? ` (${pendingCodLabel})` : ''} and will settle with the store.
                Checkout does not clear this obligation.
              </Text>
            </Pressable>
          ) : null}

          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel check out"
              accessibilityState={{ disabled: loading }}
              disabled={loading}
              onPress={onCancel}
              style={({ pressed }) => [
                styles.btn,
                styles.btnGhost,
                loading && styles.btnDisabled,
                pressed && !loading && styles.pressed,
              ]}
              testID="checkout-cancel">
              <Text style={styles.btnGhostText}>{hardBlocked ? 'Back' : 'Stay on duty'}</Text>
            </Pressable>
            {!hardBlocked ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={loading ? 'Checking out' : 'Confirm check out'}
                accessibilityState={{ disabled: loading || (needsCodAck && !ackCod), busy: loading }}
                disabled={loading || (needsCodAck && !ackCod)}
                onPress={() => onConfirm(ackCod)}
                style={({ pressed }) => [
                  styles.btn,
                  styles.btnDanger,
                  (loading || (needsCodAck && !ackCod)) && styles.btnDisabled,
                  pressed && !loading && !(needsCodAck && !ackCod) && styles.pressed,
                ]}
                testID="checkout-confirm">
                {loading ? (
                  <View style={styles.loadingRow}>
                    <ActivityIndicator color={colors.white} size="small" />
                    <Text style={styles.btnDangerText}>Checking out</Text>
                  </View>
                ) : (
                  <Text style={styles.btnDangerText}>Check Out</Text>
                )}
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
    fontFamily: fonts.bold,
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
  error: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.danger,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  ackRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
  },
  checkbox: {
    width: 22,
    height: 22,
    marginTop: 2,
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
  ackLabel: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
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
  btnDanger: {
    backgroundColor: colors.danger,
  },
  btnDisabled: {
    opacity: 0.45,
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
