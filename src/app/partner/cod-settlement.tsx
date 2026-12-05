import { Feather } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { isLiveDriverAuthEnabled } from '@/api/mode';
import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { ActionButton } from '@/components/ui/ActionButton';
import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';
import { useCodLedger } from '@/context/CodLedgerContext';
import { useDemoDuty } from '@/context/DemoDutyContext';
import {
  collectionStatusLabel,
  formatCodAmount,
  settlementStatusLabel,
  type CodCollectionRecord,
} from '@/finance/codLedger';

/**
 * COD Settlement — cash handover workflow.
 * Live: POST settlements only after Success; local apply then.
 * Does not claim store cashier confirmation from the driver UI.
 */
export default function CodSettlementScreen() {
  const {
    pendingCollections,
    settlements,
    discrepancies,
    cashInHandLabel,
    totalCollectedLabel,
    pendingSettlementLabel,
    settledAmountLabel,
    openDiscrepancyLabel,
    submitHandover,
    selectedTotalLabel,
    refreshLedger,
    liveLedgerNote,
  } = useCodLedger();
  const { approvalStatus } = useDemoDuty();
  const liveReady = isLiveDriverAuthEnabled() && approvalStatus === 'approved';

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmVisible, setConfirmVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [hint, setHint] = useState<string | null>(null);

  useEffect(() => {
    if (!liveReady) return;
    void refreshLedger({ limit: 50 });
  }, [liveReady, refreshLedger]);

  const selectedTotal = useMemo(
    () => selectedTotalLabel(selectedIds),
    [selectedIds, selectedTotalLabel],
  );

  const activeHandover = settlements.find(
    (item) => item.status === 'handover_submitted' || item.status === 'cashier_confirmed',
  );

  function toggleSelect(id: string) {
    setHint(null);
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function selectAllPending() {
    setHint(null);
    setSelectedIds(pendingCollections.map((item) => item.id));
  }

  function onSubmitHandover() {
    if (selectedIds.length === 0) {
      setHint('Select at least one unsettled COD order.');
      return;
    }
    setConfirmVisible(true);
  }

  async function onConfirmHandover() {
    if (submitting) return;
    setSubmitting(true);
    try {
      const result = await submitHandover(selectedIds);
      setConfirmVisible(false);
      if (!result.ok) {
        setHint(result.message ?? 'Unable to submit handover.');
        return;
      }
      setSelectedIds([]);
      setHint(
        liveReady
          ? `Handover submitted · ${formatCodAmount(result.settlement.totalPaise)}. Server Success confirmed; awaiting store cashier confirmation.`
          : `Handover submitted · ${formatCodAmount(result.settlement.totalPaise)}. Awaiting store cashier confirmation (local state only).`,
      );
      if (liveReady) {
        void refreshLedger({ limit: 50 });
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <DriverScreenLayout title="COD Settlement">
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        testID="cod-settlement-screen">
        {hint ? (
          <View style={styles.hintBanner} testID="cod-settlement-hint">
            <Text style={styles.hintText}>{hint}</Text>
          </View>
        ) : null}
        {liveLedgerNote ? (
          <Text style={styles.ruleNote} testID="cod-ledger-live-note">
            {liveLedgerNote}
          </Text>
        ) : null}

        <View style={styles.cashHero} testID="cod-cash-hero">
          <View style={styles.cashHeroTop}>
            <View style={styles.cashHeroBadge}>
              <Feather name="dollar-sign" size={16} color={colors.ink} />
            </View>
            <View style={styles.cashHeroCopy}>
              <Text style={styles.cashHeroLabel}>Cash in hand</Text>
              <Text style={styles.cashHeroValue}>{cashInHandLabel}</Text>
            </View>
          </View>
          <Text style={styles.cashHeroHint}>Owed to store · not driver earnings</Text>
        </View>
        <View style={styles.summaryGrid}>
          <SummaryTile label="Total COD collected" value={totalCollectedLabel} />
          <SummaryTile label="Pending settlement" value={pendingSettlementLabel} />
          <SummaryTile label="Settled amount" value={settledAmountLabel} />
        </View>
        <Text style={styles.ruleNote}>
          Customer COD cash is owed to the store. Driver delivery earnings are separate and are not
          deducted from COD.
        </Text>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Pending COD orders</Text>
          {pendingCollections.length > 0 ? (
            <Pressable onPress={selectAllPending} testID="cod-select-all">
              <Text style={styles.link}>Select all</Text>
            </Pressable>
          ) : null}
        </View>
        {pendingCollections.length === 0 ? (
          <EmptyBlock text="No unsettled COD collections. Successful COD deliveries with confirmed cash appear here." />
        ) : (
          pendingCollections.map((item) => (
            <PendingOrderRow
              key={item.id}
              item={item}
              selected={selectedIds.includes(item.id)}
              onToggle={() => toggleSelect(item.id)}
            />
          ))
        )}

        <Text style={styles.sectionTitle}>Store cash handover</Text>
        <View style={styles.handoverCard}>
          {activeHandover ? (
            <Text style={styles.handoverWarn} testID="cod-active-handover">
              Handover {activeHandover.id} is {settlementStatusLabel(activeHandover.status)}. New
              submissions are blocked until this batch is resolved.
            </Text>
          ) : (
            <>
              <Text style={styles.metaLine}>
                Selected orders: {selectedIds.length} · Total: {selectedTotal}
              </Text>
              <ActionButton
                label="Confirm Handover"
                variant="primary"
                disabled={selectedIds.length === 0}
                onPress={onSubmitHandover}
                testID="cod-submit-handover"
              />
              <Text style={styles.ruleNote}>
                Submitting records a local handover request. It does not mean a store cashier has
                verified the cash.
              </Text>
            </>
          )}
        </View>

        <Text style={styles.sectionTitle}>Cash discrepancy</Text>
        {discrepancies.length === 0 ? (
          <EmptyBlock text="No open reconciliation exceptions." />
        ) : (
          discrepancies.map((item) => (
            <View key={item.id} style={styles.card} testID={`cod-disc-${item.orderId}`}>
              <Text style={styles.cardTitle}>#{item.orderId}</Text>
              <Text style={styles.metaLine}>{formatCodAmount(item.amountPaise)} · {item.status}</Text>
              <Text style={styles.metaLine}>{item.note}</Text>
              <Text style={styles.timeLine}>{item.createdAtLabel}</Text>
            </View>
          ))
        )}
        {openDiscrepancyLabel !== '₹0.00' ? (
          <Text style={styles.discTotal}>Open discrepancy total: {openDiscrepancyLabel}</Text>
        ) : null}

        <Text style={styles.sectionTitle}>Settlement history</Text>
        {settlements.length === 0 ? (
          <EmptyBlock text="No settlement batches yet." />
        ) : (
          settlements.map((item) => (
            <View key={item.id} style={styles.card} testID={`cod-settlement-${item.id}`}>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>{item.id}</Text>
                <StatusChip label={settlementStatusLabel(item.status)} />
              </View>
              <Text style={styles.metaLine}>{item.storeName}</Text>
              <Text style={styles.metaLine}>
                {formatCodAmount(item.totalPaise)} · {item.orderCount} order
                {item.orderCount === 1 ? '' : 's'}
              </Text>
              <Text style={styles.timeLine}>{item.submittedAtLabel}</Text>
            </View>
          ))
        )}
      </ScrollView>

      <Modal visible={confirmVisible} transparent animationType="fade">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet} testID="cod-handover-confirm">
            <Text style={styles.modalTitle}>Submit cash handover?</Text>
            <Text style={styles.modalBody}>
              Hand over {selectedTotal} for {selectedIds.length} order
              {selectedIds.length === 1 ? '' : 's'} to the store. This cannot be undone locally and
              does not confirm cashier verification.
            </Text>
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => setConfirmVisible(false)}
                style={[styles.btn, styles.btnGhost]}
                testID="cod-handover-cancel">
                <Text style={styles.btnGhostText}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  void onConfirmHandover();
                }}
                disabled={submitting}
                style={[styles.btn, styles.btnPrimary, submitting && styles.btnDisabled]}
                testID="cod-handover-confirm-btn">
                <Text style={styles.primaryBtnText}>{submitting ? 'Submitting…' : 'Submit'}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </DriverScreenLayout>
  );
}

function SummaryTile({
  label,
  value,
  emphasize = false,
}: {
  label: string;
  value: string;
  emphasize?: boolean;
}) {
  return (
    <View style={[styles.summaryTile, emphasize && styles.summaryTileEmph]}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text style={[styles.summaryValue, emphasize && styles.summaryValueEmph]}>{value}</Text>
    </View>
  );
}

function PendingOrderRow({
  item,
  selected,
  onToggle,
}: {
  item: CodCollectionRecord;
  selected: boolean;
  onToggle: () => void;
}) {
  return (
    <Pressable
      onPress={onToggle}
      style={[styles.card, selected && styles.cardSelected]}
      testID={`cod-pending-${item.orderId}`}>
      <View style={styles.rowBetween}>
        <Text style={styles.cardTitle}>#{item.orderId}</Text>
        <View style={[styles.check, selected && styles.checkOn]} />
      </View>
      <Text style={styles.metaLine}>{formatCodAmount(item.amountPaise)} COD · owed to store</Text>
      <Text style={styles.metaLine}>
        Driver earning {formatCodAmount(item.driverEarningPaise)} (separate)
      </Text>
      <Text style={styles.metaLine}>{item.storeName}</Text>
      <Text style={styles.metaLine}>{collectionStatusLabel(item.status)}</Text>
      <Text style={styles.timeLine}>{item.collectedAtLabel}</Text>
    </Pressable>
  );
}

function StatusChip({ label }: { label: string }) {
  return (
    <View style={styles.chip}>
      <Text style={styles.chipText}>{label}</Text>
    </View>
  );
}

function EmptyBlock({ text }: { text: string }) {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: space.lg,
    gap: space.md,
    paddingBottom: space.xxl,
    backgroundColor: colors.canvas,
  },
  hintBanner: {
    backgroundColor: colors.softYellow,
    borderRadius: radii.xs,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: space.md,
  },
  hintText: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.primaryInk,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
  },
  cashHero: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    padding: space.lg,
    gap: space.sm,
    ...shadow.soft,
  },
  cashHeroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  cashHeroBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cashHeroCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  cashHeroLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
  },
  cashHeroValue: {
    fontFamily: fonts.bold,
    fontSize: typeScale.titleSm.size,
    lineHeight: typeScale.titleSm.line,
    color: colors.ink,
  },
  cashHeroHint: {
    fontFamily: fonts.regular,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
  },
  link: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.primaryInk,
  },
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
  summaryTile: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: space.md,
    gap: 4,
  },
  summaryTileEmph: {
    backgroundColor: colors.softYellow,
  },
  summaryLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
  },
  summaryValue: {
    fontFamily: fonts.bold,
    fontSize: typeScale.body.size,
    color: colors.text,
  },
  summaryValueEmph: {
    color: colors.primaryInk,
  },
  ruleNote: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    padding: space.md,
    gap: 4,
  },
  cardSelected: {
    borderColor: colors.primaryInk,
    backgroundColor: colors.softYellow,
  },
  cardTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  metaLine: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  timeLine: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
    marginTop: 2,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  check: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  checkOn: {
    backgroundColor: colors.primary,
    borderColor: colors.primaryInk,
  },
  handoverCard: {
    backgroundColor: colors.white,
    borderRadius: radii.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    padding: space.md,
    gap: space.md,
  },
  handoverWarn: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.warning,
  },
  primaryBtn: {
    minHeight: 48,
    borderRadius: radii.xs,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.ink,
  },
  btnDisabled: {
    opacity: 0.45,
  },
  chip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.softBackground,
  },
  chipText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.micro.size,
    color: colors.text,
  },
  empty: {
    backgroundColor: colors.white,
    borderRadius: radii.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    padding: space.lg,
  },
  emptyText: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  discTotal: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.danger,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(11, 18, 32, 0.48)',
    justifyContent: 'center',
    padding: space.xl,
  },
  modalSheet: {
    backgroundColor: colors.cream,
    borderRadius: radii.lg,
    padding: space.xl,
    gap: space.md,
  },
  modalTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.heading.size,
    lineHeight: typeScale.heading.line,
    color: colors.text,
  },
  modalBody: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    color: colors.textSecondary,
  },
  modalActions: {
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
  pressed: {
    opacity: 0.88,
  },
});
