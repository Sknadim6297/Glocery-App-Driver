import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { ActionButton } from '@/components/ui/ActionButton';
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
        <View style={styles.card}>
          <Text style={styles.heading}>Local app state</Text>
          <Text style={styles.description}>{statusLine}</Text>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>Duty</Text>
            <Text style={styles.metaValue}>
              {dutyStatus === 'checked_in' ? 'Checked in' : 'Checked out'}
            </Text>
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>History</Text>
            <Text style={styles.metaValue}>{history.length} entries</Text>
          </View>
          <Text style={styles.note}>
            This status reflects local app state only. No remote sync is claimed.
          </Text>
        </View>

        <View style={styles.internalBox}>
          <Text style={styles.devBadge}>Preview tools</Text>
          <Text style={styles.internalTitle}>Internal COD cashier simulation</Text>
          <Text style={styles.note}>
            Not a driver production action. Advances a submitted local handover to Settled for
            workflow testing only.
          </Text>
          <ActionButton
            label="Simulate cashier confirm"
            onPress={onSimulateCashier}
            testID="sync-simulate-cashier"
          />
          {note ? <Text style={styles.metaValue}>{note}</Text> : null}
        </View>
      </View>
    </DriverScreenLayout>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    paddingHorizontal: space.lg,
    paddingTop: space.lg,
    gap: space.md,
    backgroundColor: colors.cream,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: space.lg,
    gap: space.sm,
  },
  heading: {
    fontFamily: fonts.bold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.text,
  },
  description: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: space.md,
    paddingTop: space.xs,
  },
  metaLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  metaValue: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.text,
    flexShrink: 1,
    textAlign: 'right',
  },
  note: {
    marginTop: space.xs,
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  internalBox: {
    padding: space.lg,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    gap: space.sm,
  },
  devBadge: {
    alignSelf: 'flex-start',
    fontFamily: fonts.semibold,
    fontSize: typeScale.micro.size,
    color: colors.primaryInk,
    backgroundColor: colors.softYellow,
    overflow: 'hidden',
    paddingHorizontal: space.sm,
    paddingVertical: 4,
    borderRadius: radii.xs,
  },
  internalTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
});
