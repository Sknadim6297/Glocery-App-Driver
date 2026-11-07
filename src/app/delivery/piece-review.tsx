import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Redirect, router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PieceReviewConfirmModal } from '@/components/driver/PieceReviewConfirmModal';
import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { ProductThumb } from '@/components/orders/ProductThumb';
import { ActionButton } from '@/components/ui/ActionButton';
import type { DemoOrderLineItem } from '@/constants/assignedOrderDemo';
import type { ItemRejectionReason } from '@/constants/dashboardDemo';
import { colors, control, fonts, radii, shadow, space, typeScale } from '@/constants/theme';
import { useDemoOrders } from '@/context/DemoOrdersContext';
import { useDriverDrawer } from '@/context/DriverDrawerContext';
import { formatPaise } from '@/finance/money';
import { calculateOrderBill, resolveCollectDisplayLabel } from '@/orders/billPricing';
import {
  ITEM_REJECTION_LABELS,
  ITEM_REJECTION_REASONS,
  rejectedQuantity,
} from '@/orders/itemRejection';
import {
  clampPieceQty,
  listActiveOrderItems,
  resolveLineUnitPriceLabel,
  resolvePieceReviewQty,
  sumOrderedPieces,
  sumPieceReviewDelivered,
} from '@/orders/mockDeliveryServices';
import { deliveryActiveHref } from '@/orders/runningOrderNav';
import { useScopedRunningDelivery } from '@/orders/useScopedRunningDelivery';

function goBackToActive(orderId?: string | null) {
  if (router.canGoBack()) router.back();
  else if (orderId) router.replace(deliveryActiveHref(orderId));
  else router.replace('/delivery/active');
}

/**
 * Piece Review — accepted qty (0…ordered), rejection reasons, safe bill preview.
 * Confirmation writes consentedQty; delivery stays at arrived_customer.
 */
export default function PieceReviewScreen() {
  const insets = useSafeAreaInsets();
  const { isOpen, closeDrawer } = useDriverDrawer();
  const {
    busyOrderId,
    transitionLock,
    setPieceReviewQty,
    setPieceRejection,
    confirmPieceReview,
    releaseBusy,
  } = useDemoOrders();
  const {
    delivery: activeDelivery,
    orderId,
    explicitOrderId,
    staleExplicitId,
  } = useScopedRunningDelivery();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [hint, setHint] = useState<string | null>(null);

  const canReviewHere =
    activeDelivery != null && activeDelivery.stage === 'arrived_customer';
  const locked = transitionLock || busyOrderId != null;

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (isOpen) {
        closeDrawer();
        return true;
      }
      if (confirmOpen) {
        setConfirmOpen(false);
        return true;
      }
      goBackToActive(orderId);
      return true;
    });
    return () => sub.remove();
  }, [isOpen, closeDrawer, confirmOpen, orderId]);

  const items = useMemo(
    () => (activeDelivery ? listActiveOrderItems(activeDelivery) : []),
    [activeDelivery],
  );

  const deliveredTotal = activeDelivery
    ? sumPieceReviewDelivered(activeDelivery, items)
    : 0;
  const orderedTotal = sumOrderedPieces(items);

  const billPreview = useMemo(() => {
    if (!activeDelivery) return null;
    return calculateOrderBill({
      lines: items.map((item) => ({
        id: item.id,
        orderedQuantity: item.qty,
        acceptedQuantity: resolvePieceReviewQty(activeDelivery, item),
        unitPricePaise: item.unitPricePaise,
      })),
      extras: activeDelivery.pricingExtras,
      payment: activeDelivery.payment,
      originalCollectAmount: activeDelivery.collectAmount,
    });
  }, [activeDelivery, items]);

  const collectDisplay = resolveCollectDisplayLabel(
    billPreview ?? undefined,
    activeDelivery?.collectAmount,
  );

  const onAdjust = useCallback(
    (item: DemoOrderLineItem, delta: number) => {
      if (!activeDelivery || locked) return;
      const current = resolvePieceReviewQty(activeDelivery, item);
      const nextQty = clampPieceQty(item.qty, current + delta);
      if (nextQty === current) return;
      const result = setPieceReviewQty(activeDelivery.id, item.id, nextQty);
      if (!result.ok) {
        setHint('Could not update that quantity.');
        return;
      }
      releaseBusy();
      setHint(null);
    },
    [activeDelivery, locked, setPieceReviewQty, releaseBusy],
  );

  const onSelectReason = useCallback(
    (item: DemoOrderLineItem, reason: ItemRejectionReason) => {
      if (!activeDelivery || locked) return;
      const existing = activeDelivery.pieceRejectionDraft?.[item.id];
      const result = setPieceRejection(activeDelivery.id, item.id, {
        reason,
        notes: reason === 'other' ? existing?.notes ?? '' : '',
      });
      if (!result.ok) {
        setHint(result.message ?? 'Could not save rejection reason.');
        return;
      }
      releaseBusy();
      setHint(null);
    },
    [activeDelivery, locked, setPieceRejection, releaseBusy],
  );

  const onChangeOtherNotes = useCallback(
    (item: DemoOrderLineItem, notes: string) => {
      if (!activeDelivery || locked) return;
      const result = setPieceRejection(activeDelivery.id, item.id, {
        reason: 'other',
        notes,
      });
      if (!result.ok && result.reason !== 'rejection_notes_required') {
        setHint(result.message ?? 'Could not save explanation.');
        return;
      }
      releaseBusy();
      if (result.ok) setHint(null);
    },
    [activeDelivery, locked, setPieceRejection, releaseBusy],
  );

  const onContinue = useCallback(() => {
    if (!activeDelivery || locked || items.length === 0) return;
    for (const item of items) {
      const accepted = resolvePieceReviewQty(activeDelivery, item);
      const rejected = rejectedQuantity(item.qty, accepted);
      if (rejected > 0) {
        const entry = activeDelivery.pieceRejectionDraft?.[item.id];
        if (!entry) {
          setHint(`Select a rejection reason for ${item.name}.`);
          return;
        }
      }
    }
    setConfirmOpen(true);
  }, [activeDelivery, locked, items]);

  const onConfirm = useCallback(() => {
    if (!activeDelivery || locked) return;
    const result = confirmPieceReview(activeDelivery.id);
    setConfirmOpen(false);
    if (!result.ok) {
      setHint(
        result.message ??
          (result.reason === 'rejection_reason_required'
            ? 'Select a rejection reason for each rejected item.'
            : 'Could not confirm quantities. Check each item and try again.'),
      );
      return;
    }
    releaseBusy();
    const snapshot = result.next.runningById[activeDelivery.id]?.billSnapshot;
    if (snapshot?.status === 'all_rejected') {
      setHint('All items rejected. Use Undelivered / Return — successful delivery is blocked.');
    }
    goBackToActive(activeDelivery.id);
  }, [activeDelivery, locked, confirmPieceReview, releaseBusy]);

  if (staleExplicitId || !activeDelivery) {
    const staleHref = explicitOrderId ?? orderId;
    return <Redirect href={staleHref ? deliveryActiveHref(staleHref) : '/delivery/active'} />;
  }
  if (!canReviewHere) {
    return <Redirect href={deliveryActiveHref(activeDelivery.id)} />;
  }

  const footerPad = Math.max(insets.bottom, space.md) + space.sm;

  return (
    <DriverScreenLayout
      title="Piece Review"
      subtitle={`Order #${activeDelivery.id}`}
      headerRight={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to active delivery"
          onPress={() => goBackToActive(activeDelivery.id)}
          style={({ pressed }) => [styles.headerBack, pressed && styles.pressed]}
          testID="piece-review-header-back">
          <MaterialCommunityIcons name="arrow-left" size={22} color={colors.ink} />
        </Pressable>
      }>
      <View style={styles.root} testID="piece-review-screen">
        <ScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled">
          <View style={styles.summary}>
            <Text style={styles.summaryBody}>
              Set accepted quantity for each item (0 to ordered). Rejected quantity is calculated
              automatically. Original ordered quantities stay on the order for history.
            </Text>
          </View>

          {hint ? (
            <View style={styles.hintBanner} testID="piece-review-hint">
              <Text style={styles.hintText}>{hint}</Text>
            </View>
          ) : null}

          <View style={styles.list} testID="piece-review-list">
            {items.map((item) => {
              const accepted = resolvePieceReviewQty(activeDelivery, item);
              const rejected = rejectedQuantity(item.qty, accepted);
              const unit = item.unit?.trim() || 'pc';
              const priceLabel =
                resolveLineUnitPriceLabel(item) ??
                (typeof item.unitPricePaise === 'number'
                  ? formatPaise(item.unitPricePaise)
                  : null);
              const rejection = activeDelivery.pieceRejectionDraft?.[item.id];
              return (
                <View key={item.id} style={styles.row} testID={`piece-row-${item.id}`}>
                  <ProductThumb
                    imageUrl={item.imageUrl}
                    size={56}
                    label={item.name}
                    testID={`piece-thumb-${item.id}`}
                  />
                  <View style={styles.rowBody}>
                    <Text style={styles.itemName} numberOfLines={2}>
                      {item.name}
                    </Text>
                    <Text style={styles.orderedMeta}>
                      Ordered {item.qty} {unit}
                      {priceLabel ? ` · ${priceLabel}` : ' · Price pending'}
                    </Text>
                    <View style={styles.qtyMetaRow}>
                      <Text style={styles.qtyMeta} testID={`piece-rejected-${item.id}`}>
                        Rejected {rejected} {unit}
                      </Text>
                    </View>
                    <View style={styles.stepperRow}>
                      <Text style={styles.deliveredLabel}>Accepted</Text>
                      <View style={styles.stepper}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Decrease ${item.name}`}
                          disabled={locked || accepted <= 0}
                          onPress={() => onAdjust(item, -1)}
                          style={({ pressed }) => [
                            styles.stepBtn,
                            (locked || accepted <= 0) && styles.stepBtnDisabled,
                            pressed && accepted > 0 && !locked && styles.pressed,
                          ]}
                          testID={`piece-dec-${item.id}`}>
                          <MaterialCommunityIcons name="minus" size={18} color={colors.ink} />
                        </Pressable>
                        <Text style={styles.qtyValue} testID={`piece-qty-${item.id}`}>
                          {accepted}
                        </Text>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Increase ${item.name}`}
                          disabled={locked || accepted >= item.qty}
                          onPress={() => onAdjust(item, 1)}
                          style={({ pressed }) => [
                            styles.stepBtn,
                            (locked || accepted >= item.qty) && styles.stepBtnDisabled,
                            pressed && accepted < item.qty && !locked && styles.pressed,
                          ]}
                          testID={`piece-inc-${item.id}`}>
                          <MaterialCommunityIcons name="plus" size={18} color={colors.ink} />
                        </Pressable>
                      </View>
                    </View>

                    {rejected > 0 ? (
                      <View style={styles.reasonBlock} testID={`piece-rejection-${item.id}`}>
                        <Text style={styles.reasonTitle}>Rejection reason</Text>
                        {ITEM_REJECTION_REASONS.map((reason) => {
                          const selected = rejection?.reason === reason;
                          return (
                            <Pressable
                              key={reason}
                              accessibilityRole="radio"
                              accessibilityState={{ selected, disabled: locked }}
                              disabled={locked}
                              onPress={() => onSelectReason(item, reason)}
                              style={[styles.reasonRow, selected && styles.reasonRowOn]}
                              testID={`piece-reason-${item.id}-${reason}`}>
                              <View style={[styles.radio, selected && styles.radioOn]} />
                              <Text style={styles.reasonText}>{ITEM_REJECTION_LABELS[reason]}</Text>
                            </Pressable>
                          );
                        })}
                        {rejection?.reason === 'other' ? (
                          <TextInput
                            value={rejection.notes}
                            editable={!locked}
                            onChangeText={(text) => onChangeOtherNotes(item, text)}
                            placeholder="Brief explanation (required)"
                            placeholderTextColor={colors.textSecondary}
                            multiline
                            style={styles.notesInput}
                            testID={`piece-reason-notes-${item.id}`}
                          />
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>

          <View style={styles.billPanel} testID="piece-review-bill">
            <Text style={styles.billTitle}>Customer bill</Text>
            {activeDelivery.payment === 'COD' && activeDelivery.collectAmount ? (
              <Text style={styles.billRow}>
                Original COD collect: {activeDelivery.collectAmount}
              </Text>
            ) : (
              <Text style={styles.billRow}>Payment: Prepaid — no cash collection</Text>
            )}
            {billPreview?.status === 'all_rejected' ? (
              <Text style={styles.billWarn} testID="piece-review-all-rejected">
                All items rejected. Successful delivery is blocked — use Undelivered / Return.
              </Text>
            ) : collectDisplay.pending ? (
              <Text style={styles.billPending} testID="piece-review-amount-pending">
                Amount pending calculation
              </Text>
            ) : (
              <Text style={styles.billValue} testID="piece-review-payable">
                {collectDisplay.label}
              </Text>
            )}
            {billPreview?.hasRejections && billPreview.status === 'unresolved' ? (
              <Text style={styles.billHint}>
                Item prices or fee/tax rules are incomplete — adjusted payable is not verified.
              </Text>
            ) : null}
            {activeDelivery.payout ? (
              <Text style={styles.billEarnings}>
                Driver earnings stay separate: {activeDelivery.payout}
              </Text>
            ) : null}
          </View>
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: footerPad }]} testID="piece-review-footer">
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Pieces accepted</Text>
            <Text style={styles.totalValue} testID="piece-review-total">
              {deliveredTotal} / {orderedTotal}
            </Text>
          </View>
          <ActionButton
            label="Continue"
            variant="primary"
            disabled={locked || items.length === 0}
            onPress={onContinue}
            accessibilityLabel="Continue to confirm piece review"
            testID="piece-review-continue"
          />
        </View>
      </View>

      <PieceReviewConfirmModal
        visible={confirmOpen}
        orderId={activeDelivery.id}
        deliveredPieces={deliveredTotal}
        orderedPieces={orderedTotal}
        busy={locked}
        onGoBack={() => setConfirmOpen(false)}
        onConfirm={onConfirm}
      />
    </DriverScreenLayout>
  );
}

const styles = StyleSheet.create({
  headerBack: {
    width: control.icon,
    height: control.icon,
    borderRadius: radii.xs,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.softBackground,
  },
  root: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  scroll: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    paddingBottom: space.xxl,
    gap: space.md,
  },
  summary: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: space.lg,
  },
  summaryBody: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
  },
  hintBanner: {
    backgroundColor: colors.softYellow,
    borderRadius: radii.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  hintText: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.primaryInk,
  },
  list: {
    gap: space.sm,
  },
  row: {
    flexDirection: 'row',
    gap: space.md,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: space.md,
    ...shadow.card,
  },
  rowBody: {
    flex: 1,
    gap: space.xs,
  },
  itemName: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.text,
  },
  orderedMeta: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  qtyMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  qtyMeta: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  stepperRow: {
    marginTop: space.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
  },
  deliveredLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  stepBtn: {
    width: control.chip,
    height: control.chip,
    borderRadius: radii.xs,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnDisabled: {
    opacity: 0.4,
    backgroundColor: colors.softBackground,
  },
  qtyValue: {
    minWidth: 28,
    textAlign: 'center',
    fontFamily: fonts.bold,
    fontSize: typeScale.title.size,
    lineHeight: typeScale.title.line,
    color: colors.text,
  },
  reasonBlock: {
    marginTop: space.sm,
    gap: space.sm,
  },
  reasonTitle: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 40,
    borderRadius: radii.xs,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
    paddingHorizontal: space.sm,
  },
  reasonRowOn: {
    borderColor: colors.primaryInk,
    backgroundColor: colors.softYellow,
  },
  radio: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  radioOn: {
    borderColor: colors.primaryInk,
    backgroundColor: colors.primary,
  },
  reasonText: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.text,
  },
  notesInput: {
    minHeight: 64,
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
  billPanel: {
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    padding: space.lg,
    gap: space.sm,
  },
  billTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.text,
  },
  billRow: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  billPending: {
    fontFamily: fonts.bold,
    fontSize: typeScale.body.size,
    color: colors.primaryInk,
  },
  billValue: {
    fontFamily: fonts.bold,
    fontSize: typeScale.title.size,
    color: colors.text,
  },
  billWarn: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.body.size,
    color: colors.danger,
  },
  billHint: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  billEarnings: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    backgroundColor: colors.surface,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    gap: space.md,
  },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  totalLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.textSecondary,
  },
  totalValue: {
    fontFamily: fonts.bold,
    fontSize: typeScale.title.size,
    lineHeight: typeScale.title.line,
    color: colors.text,
  },
  pressed: {
    opacity: 0.88,
  },
});
