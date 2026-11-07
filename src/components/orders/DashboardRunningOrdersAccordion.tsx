import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import { useState, type Dispatch, type SetStateAction } from 'react';
import {
  LayoutAnimation,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  UIManager,
  useWindowDimensions,
  View,
} from 'react-native';

import {
  DELIVERY_STAGE_LABELS,
  getArrivedCustomerCtaLabel,
  getStageCtaLabel,
  getStageHeadline,
  type DeliveryStage,
  type DemoActiveDelivery,
} from '@/constants/dashboardDemo';
import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';
import {
  canRevealCustomerDeliveryDetails,
  getArrivedPickupCtaLabel,
  isPickupVerifiedPreview,
} from '@/orders/mockDeliveryServices';
import {
  deliveryActiveHref,
  deliveryFinalReviewHref,
  deliveryPickupScanHref,
  deliveryPieceReviewHref,
  deliveryProofHref,
  RUNNING_ORDERS_HREF,
} from '@/orders/runningOrderNav';

if (
  Platform.OS === 'android' &&
  UIManager.setLayoutAnimationEnabledExperimental
) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

type DashboardRunningOrdersAccordionProps = {
  orders: DemoActiveDelivery[];
};

type StageTone = {
  bg: string;
  fg: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
};

function stageTone(stage: DeliveryStage, returning: boolean): StageTone {
  if (returning) {
    return { bg: '#FCE8E6', fg: colors.danger, icon: 'backup-restore' };
  }
  switch (stage) {
    case 'accepted':
    case 'arrived_pickup':
      return { bg: '#F5E6D3', fg: '#8A5A2B', icon: 'map-marker-outline' };
    case 'picked_up':
      return { bg: '#E4EEF8', fg: '#2F5F8F', icon: 'package-variant-closed' };
    case 'en_route':
      return { bg: '#E5F3EA', fg: colors.success, icon: 'truck-delivery-outline' };
    case 'arrived_customer':
      return { bg: colors.onlineWash, fg: colors.onlineTitle, icon: 'home-map-marker' };
    case 'delivered':
      return { bg: colors.softYellow, fg: colors.primaryInk, icon: 'check-circle-outline' };
    default:
      return { bg: colors.softBackground, fg: colors.textSecondary, icon: 'circle-outline' };
  }
}

function formatDisplayIndex(index: number): string {
  return String(index + 1).padStart(2, '0');
}

function resolveStageLabel(delivery: DemoActiveDelivery): string {
  if (delivery.returnFlow) return 'Returning to store';
  if (delivery.stage === 'en_route') return 'Out for Delivery';
  return DELIVERY_STAGE_LABELS[delivery.stage] ?? getStageHeadline(delivery.stage);
}

function resolveStageAction(delivery: DemoActiveDelivery): {
  label: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  onPress: () => void;
} | null {
  const id = delivery.id;
  const goActive = () => router.push(deliveryActiveHref(id));

  if (delivery.returnFlow) {
    return { label: 'Resume return', icon: 'backup-restore', onPress: goActive };
  }

  if (delivery.stage === 'arrived_pickup' || delivery.stage === 'accepted') {
    if (!isPickupVerifiedPreview(delivery)) {
      return {
        label: getArrivedPickupCtaLabel(delivery),
        icon: 'qrcode-scan',
        onPress: () => router.push(deliveryPickupScanHref(id)),
      };
    }
    return { label: 'Confirm Pickup', icon: 'check-circle-outline', onPress: goActive };
  }

  if (delivery.stage === 'arrived_customer') {
    const cta = getArrivedCustomerCtaLabel(delivery);
    if (cta === 'Review items') {
      return {
        label: cta,
        icon: 'clipboard-list-outline',
        onPress: () => router.push(deliveryPieceReviewHref(id)),
      };
    }
    if (cta === 'Confirm Payment') {
      return { label: cta, icon: 'cash', onPress: goActive };
    }
    if (cta === 'Take Product Photos') {
      return {
        label: cta,
        icon: 'camera-outline',
        onPress: () => router.push(deliveryProofHref(id)),
      };
    }
    if (cta === 'Final Delivery Review') {
      return {
        label: cta,
        icon: 'clipboard-check-outline',
        onPress: () => router.push(deliveryFinalReviewHref(id)),
      };
    }
    return { label: 'Resume Delivery', icon: 'play', onPress: goActive };
  }

  const label = getStageCtaLabel(delivery.stage) ?? 'Resume Delivery';
  return { label, icon: 'play', onPress: goActive };
}

function toggleExpanded(
  setExpandedId: Dispatch<SetStateAction<string | null>>,
  orderId: string,
) {
  LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
  setExpandedId((prev) => (prev === orderId ? null : orderId));
}

/**
 * Cream / yellow Running Orders accordion for the Dashboard.
 * Expansion is local UI state — does not change selectedOrderId.
 */
export function DashboardRunningOrdersAccordion({
  orders,
}: DashboardRunningOrdersAccordionProps) {
  const { width } = useWindowDimensions();
  const narrow = width < 360;
  /** Side-by-side CTAs need ~160dp each after card padding — stack earlier. */
  const stackActions = width < 390;
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (orders.length === 0) return null;

  // Drop expansion if the order left the running list.
  const expandedStillRunning =
    expandedId != null && orders.some((order) => order.id === expandedId);
  const activeExpandedId = expandedStillRunning ? expandedId : null;

  return (
    <View style={styles.root} testID="dashboard-running-accordion">
      <View style={styles.headerRow}>
        <View style={styles.headerCopy}>
          <Text style={styles.headerTitle} testID="dashboard-running-accordion-header">
            Running Orders
          </Text>
          <Text style={styles.headerSubtitle}>Active deliveries in progress</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${orders.length} open running orders`}
          onPress={() => router.push(RUNNING_ORDERS_HREF)}
          style={({ pressed }) => [styles.countBadge, pressed && styles.pressed]}
          testID="dashboard-running-orders-link">
          <MaterialCommunityIcons
            name="moped"
            size={16}
            color={colors.primaryInk}
          />
          <Text style={styles.countBadgeText}>
            {orders.length} Open
          </Text>
        </Pressable>
      </View>

      <View style={styles.list}>
        {orders.map((delivery, index) => {
          const expanded = activeExpandedId === delivery.id;
          const stageLabel = resolveStageLabel(delivery);
          const tone = stageTone(delivery.stage, Boolean(delivery.returnFlow));
          const revealCustomer = canRevealCustomerDeliveryDetails(delivery);
          const stageAction = resolveStageAction(delivery);
          const displayIndex = formatDisplayIndex(index);

          return (
            <View
              key={delivery.id}
              style={styles.card}
              testID={`dashboard-running-row-${delivery.id}`}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                accessibilityLabel={`Order ${displayIndex} ${delivery.id}, ${stageLabel}`}
                onPress={() => toggleExpanded(setExpandedId, delivery.id)}
                style={({ pressed }) => [styles.cardHeader, pressed && styles.pressed]}
                testID={`dashboard-running-toggle-${delivery.id}`}>
                <View style={styles.indexBadge}>
                  <Text style={styles.indexBadgeText}>{displayIndex}</Text>
                </View>

                <View style={styles.cardHeaderCopy}>
                  <Text
                    style={styles.orderId}
                    numberOfLines={narrow ? 2 : 1}
                    ellipsizeMode="middle">
                    Order #{delivery.id}
                  </Text>
                  <View
                    style={[
                      styles.statusBadge,
                      { backgroundColor: tone.bg },
                      narrow && styles.statusBadgeNarrow,
                    ]}>
                    <MaterialCommunityIcons
                      name={tone.icon}
                      size={13}
                      color={tone.fg}
                    />
                    <Text
                      style={[styles.statusBadgeText, { color: tone.fg }]}
                      numberOfLines={1}>
                      {stageLabel}
                    </Text>
                  </View>
                </View>

                <MaterialCommunityIcons
                  name={expanded ? 'chevron-up' : 'chevron-down'}
                  size={22}
                  color={colors.textSecondary}
                />
              </Pressable>

              {expanded ? (
                <View
                  style={styles.expanded}
                  testID={`dashboard-running-expanded-${delivery.id}`}>
                  <View style={styles.metaRow}>
                    <MaterialCommunityIcons
                      name="storefront-outline"
                      size={16}
                      color={colors.textSecondary}
                    />
                    <Text style={styles.metaLine} numberOfLines={2}>
                      Pickup: {delivery.pickup}
                    </Text>
                  </View>

                  {revealCustomer ? (
                    <View style={styles.metaRow}>
                      <MaterialCommunityIcons
                        name="map-marker-outline"
                        size={16}
                        color={colors.textSecondary}
                      />
                      <Text style={styles.metaLine} numberOfLines={2}>
                        Drop · {delivery.dropoff}
                      </Text>
                    </View>
                  ) : (
                    <Text style={styles.metaMuted}>
                      Customer location unlocks after you accept
                    </Text>
                  )}

                  <View style={[styles.actions, stackActions && styles.actionsStacked]}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Order Details"
                      onPress={() => router.push(deliveryActiveHref(delivery.id))}
                      style={({ pressed }) => [
                        styles.actionBtn,
                        styles.actionSecondary,
                        stackActions && styles.actionBtnStacked,
                        pressed && styles.pressed,
                      ]}
                      testID={`dashboard-running-details-${delivery.id}`}>
                      <MaterialCommunityIcons
                        name="information-outline"
                        size={18}
                        color={colors.text}
                      />
                      <Text style={styles.actionLabel} numberOfLines={1}>
                        Order Details
                      </Text>
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Resume Delivery"
                      onPress={() => router.push(deliveryActiveHref(delivery.id))}
                      style={({ pressed }) => [
                        styles.actionBtn,
                        styles.actionPrimary,
                        stackActions && styles.actionBtnStacked,
                        pressed && styles.pressed,
                      ]}
                      testID={`dashboard-running-resume-${delivery.id}`}>
                      <MaterialCommunityIcons
                        name="play"
                        size={18}
                        color={colors.text}
                      />
                      <Text style={styles.actionLabel} numberOfLines={1}>
                        Resume Delivery
                      </Text>
                    </Pressable>
                  </View>

                  {stageAction && stageAction.label !== 'Resume Delivery' ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={stageAction.label}
                      onPress={stageAction.onPress}
                      style={({ pressed }) => [
                        styles.stageBtn,
                        pressed && styles.pressed,
                      ]}
                      testID={`dashboard-running-stage-${delivery.id}`}>
                      <MaterialCommunityIcons
                        name={stageAction.icon}
                        size={18}
                        color={colors.text}
                      />
                      <Text style={styles.stageBtnLabel} numberOfLines={1}>
                        {stageAction.label}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: space.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: space.md,
  },
  headerCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  headerTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.title.size,
    lineHeight: typeScale.title.line,
    color: colors.text,
  },
  headerSubtitle: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  countBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.softYellow,
    borderRadius: radii.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
  },
  countBadgeText: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.primaryInk,
  },
  list: {
    gap: space.md,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
    ...shadow.soft,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 44,
  },
  indexBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  indexBadgeText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.text,
  },
  cardHeaderCopy: {
    flex: 1,
    minWidth: 0,
    gap: space.sm,
  },
  orderId: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
  },
  statusBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: radii.pill,
    paddingHorizontal: space.sm,
    paddingVertical: 4,
    maxWidth: '100%',
  },
  statusBadgeNarrow: {
    maxWidth: '100%',
  },
  statusBadgeText: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    lineHeight: typeScale.micro.line,
    flexShrink: 1,
  },
  expanded: {
    gap: space.md,
    paddingTop: space.md,
    marginTop: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSubtle,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
  },
  metaLine: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.text,
  },
  metaMuted: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
    paddingLeft: 24,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: space.sm,
  },
  actionsStacked: {
    flexDirection: 'column',
  },
  actionBtn: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    minWidth: 0,
    minHeight: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    paddingVertical: space.md,
    paddingHorizontal: space.md,
  },
  actionBtnStacked: {
    flexGrow: 0,
    flexBasis: 'auto',
    alignSelf: 'stretch',
  },
  actionSecondary: {
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.ink,
  },
  actionPrimary: {
    backgroundColor: colors.primary,
  },
  actionLabel: {
    flexShrink: 1,
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
    textAlign: 'center',
  },
  stageBtn: {
    alignSelf: 'stretch',
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: colors.softBackground,
    borderWidth: 1.5,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    paddingVertical: space.md,
    paddingHorizontal: space.lg,
  },
  stageBtnLabel: {
    flexShrink: 1,
    fontFamily: fonts.semibold,
    fontSize: typeScale.label.size,
    lineHeight: typeScale.label.line,
    color: colors.text,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.88,
  },
});
