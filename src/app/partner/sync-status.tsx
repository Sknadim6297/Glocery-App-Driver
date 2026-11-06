import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { colors, fonts, radii, space, typeScale } from '@/constants/theme';
import { useCodLedger } from '@/context/CodLedgerContext';
import { useDemoDuty } from '@/context/DemoDutyContext';
import { useDemoOrders } from '@/context/DemoOrdersContext';

/**
 * Local sync status — no external server connection claimed.
 * Includes an internal cashier-confirm helper for local COD testing only.
 */
export default function SyncStatusScreen() {
  const { isCheckedIn, dutyStatus } = useDemoDuty();
  const { available, activeDelivery, history } = useDemoOrders();
  const { settlements, confirmCashier, finalizeSettlement } = useCodLedger();
  const [note, setNote] = useState<string | null>(null);

  const statusLine = useMemo(() => {
    if (!isCheckedIn) return 'Checked out · order feed paused';
    if (activeDelivery) return `Checked in · active delivery #${activeDelivery.id}`;
    return `Checked in · ${available.length} open offer${available.length === 1 ? '' : 's'}`;
  }, [isCheckedIn, activeDelivery, available.length]);

  const pendingCashier = settlements.find((item) => item.status === 'handover_submitted');
  const pendingFinalize = settlements.find((item) => item.status === 'cashier_confirmed');

  function onSimulateCashier() {
    const target = pendingCashier ?? pendingFinalize;
    if (!target) {
      setNote('No local handover awaiting cashier simulation.');
      return;
    }
    if (target.status === 'handover_submitted') {
      const confirmed = confirmCashier(target.id);
      if (!confirmed.ok) {
        setNote('Unable to simulate cashier confirmation.');
        return;
      }
      const settled = finalizeSettlement(target.id);
      if (!settled.ok) {
        setNote('Cashier confirmed locally; finalize step failed.');
        return;
      }
      setNote(`Internal test: settlement ${target.id} marked Settled (local only).`);
      return;
    }
    const settled = finalizeSettlement(target.id);
    setNote(
      settled.ok
        ? `Internal test: settlement ${target.id} marked Settled (local only).`
        : 'Unable to finalize local settlement.',
    );
  }

  return (
    <DriverScreenLayout title="Sync Status">
      <View style={styles.wrap} testID="sync-status-screen">
        <Text style={styles.heading}>Sync Status</Text>
        <Text style={styles.description}>{statusLine}</Text>
        <Text style={styles.meta}>
          Duty: {dutyStatus === 'checked_in' ? 'Checked in' : 'Checked out'}
        </Text>
        <Text style={styles.meta}>History entries: {history.length}</Text>
        <Text style={styles.note}>
          This status reflects local app state only. No remote sync is claimed.
        </Text>

        <View style={styles.internalBox}>
          <Text style={styles.internalTitle}>Internal COD cashier simulation</Text>
          <Text style={styles.note}>
            Not a driver production action. Advances a submitted local handover to Settled for
            workflow testing only.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={onSimulateCashier}
            style={({ pressed }) => [styles.internalBtn, pressed && styles.pressed]}
            testID="sync-simulate-cashier">
            <Text style={styles.internalBtnText}>Simulate cashier confirm</Text>
          </Pressable>
          {note ? <Text style={styles.meta}>{note}</Text> : null}
        </View>
      </View>
    </DriverScreenLayout>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    paddingHorizontal: space.lg,
    paddingTop: space.xl,
    gap: space.sm,
    backgroundColor: colors.white,
  },
  heading: {
    fontFamily: fonts.extrabold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: '#1C1C1C',
  },
  description: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
  },
  meta: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: '#1C1C1C',
  },
  note: {
    marginTop: space.sm,
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  internalBox: {
    marginTop: space.lg,
    padding: space.md,
    borderRadius: radii.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.softBackground,
    gap: space.sm,
  },
  internalTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  internalBtn: {
    minHeight: 44,
    borderRadius: radii.xs,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  internalBtnText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.ink,
  },
  pressed: {
    opacity: 0.88,
  },
});
