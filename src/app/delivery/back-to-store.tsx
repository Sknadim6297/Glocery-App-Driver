import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DriverScreenLayout } from '@/components/driver/DriverScreenLayout';
import { SlideToConfirm } from '@/components/ui/SlideToConfirm';
import { colors, fonts, radii, shadow, space, typeScale } from '@/constants/theme';
import { useDemoDuty } from '@/context/DemoDutyContext';
import {
  resolveRouteOrderId,
  RUNNING_ORDERS_HREF,
} from '@/orders/runningOrderNav';

function paramText(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0]?.trim() ?? '';
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Last step after a successful delivery — return to hub / store.
 * Frontend-only Flipkart-style wrap-up: store directions + local insight note + slide.
 */
export default function BackToStoreScreen() {
  const insets = useSafeAreaInsets();
  const { assignedStore } = useDemoDuty();
  const params = useLocalSearchParams<{
    orderId?: string | string[];
    dropoff?: string | string[];
    customerName?: string | string[];
    deliveredAt?: string | string[];
    remaining?: string | string[];
  }>();

  const orderId = resolveRouteOrderId(params.orderId) ?? '—';
  const dropoff = paramText(params.dropoff) || 'Delivery address';
  const customerName = paramText(params.customerName);
  const deliveredAt = paramText(params.deliveredAt) || 'Just now';
  const remainingRunning = Number.parseInt(paramText(params.remaining) || '0', 10) || 0;
  const isLastOrder = remainingRunning <= 0;

  const [lastOrderMarked, setLastOrderMarked] = useState(isLastOrder);
  const [insightShared, setInsightShared] = useState(false);
  const [hint, setHint] = useState<string | null>(null);

  const storeAddress = useMemo(
    () => assignedStore.address || assignedStore.name,
    [assignedStore.address, assignedStore.name],
  );

  const insightLine = useMemo(() => {
    const place = dropoff.length > 42 ? `${dropoff.slice(0, 42)}…` : dropoff;
    return `Delivered at : ${deliveredAt}  ${place}`;
  }, [deliveredAt, dropoff]);

  const onOpenStoreDirections = useCallback(async () => {
    const query = encodeURIComponent(`${assignedStore.name}, ${storeAddress}`);
    const url = `https://www.google.com/maps/search/?api=1&query=${query}`;
    try {
      const canOpen = await Linking.canOpenURL(url);
      if (!canOpen) {
        setHint('Could not open maps on this device.');
        return;
      }
      await Linking.openURL(url);
      setHint(null);
    } catch {
      setHint('Could not open maps on this device.');
    }
  }, [assignedStore.name, storeAddress]);

  const onShareInsight = useCallback(() => {
    setInsightShared(true);
    setHint('Insight noted on this device. Customers will not see it.');
  }, []);

  const onBackToStore = useCallback((): boolean => {
    if (remainingRunning > 0 && !lastOrderMarked) {
      router.replace(RUNNING_ORDERS_HREF);
      return true;
    }
    router.replace('/orders/new');
    return true;
  }, [lastOrderMarked, remainingRunning]);

  return (
    <DriverScreenLayout title="Back to Store">
      <View style={styles.shell} testID="back-to-store-screen">
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: Math.max(insets.bottom, space.sm) + 120 },
          ]}>
          <View style={styles.card}>
            <View style={styles.topRow}>
              <Text style={styles.orderRef}>Order #{orderId}</Text>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: lastOrderMarked }}
                accessibilityLabel="Last order"
                onPress={() => setLastOrderMarked((prev) => !prev)}
                style={styles.lastOrderRow}
                testID="back-to-store-last-order">
                <View style={[styles.checkbox, lastOrderMarked && styles.checkboxOn]}>
                  {lastOrderMarked ? <View style={styles.checkboxMark} /> : null}
                </View>
                <Text style={styles.lastOrderLabel}>Last Order</Text>
              </Pressable>
            </View>

            <View style={styles.divider} />

            <View style={styles.storeRow}>
              <View style={styles.storeCopy}>
                <Text style={styles.storeLabel}>Store</Text>
                <Text style={styles.storeName} numberOfLines={1}>
                  {assignedStore.name}
                </Text>
                <Text style={styles.storeAddress} numberOfLines={4} testID="back-to-store-address">
                  {storeAddress}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Directions to store"
                onPress={() => void onOpenStoreDirections()}
                style={({ pressed }) => [styles.navBtn, pressed && styles.pressed]}
                testID="back-to-store-directions">
                <MaterialCommunityIcons name="navigation-variant" size={22} color={colors.ink} />
              </Pressable>
            </View>

            <View style={styles.divider} />

            {customerName ? (
              <Text style={styles.customerLine} numberOfLines={1}>
                Delivered to {customerName}
              </Text>
            ) : null}

            {remainingRunning > 0 ? (
              <Text style={styles.remainingNote} testID="back-to-store-remaining">
                {remainingRunning} other running order{remainingRunning === 1 ? '' : 's'} still
                active.
              </Text>
            ) : null}

            <View style={styles.insightsBox} testID="back-to-store-insights">
              <View style={styles.insightsHeader}>
                <MaterialCommunityIcons
                  name="account-tie-voice"
                  size={22}
                  color={colors.onlineTitle}
                />
                <View style={styles.insightsCopy}>
                  <Text style={styles.insightsTitle}>Customer Insights</Text>
                  <Text style={styles.insightsSub}>
                    Customers won’t see what you share here.
                  </Text>
                </View>
              </View>

              <View style={styles.insightAction}>
                <Text style={styles.insightLine} numberOfLines={2}>
                  {insightLine}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Share delivery details"
                  onPress={onShareInsight}
                  style={({ pressed }) => [
                    styles.shareBtn,
                    insightShared && styles.shareBtnDone,
                    pressed && styles.pressed,
                  ]}
                  testID="back-to-store-share">
                  <Text style={styles.shareBtnText}>
                    {insightShared ? 'Noted' : 'Share Details'}
                  </Text>
                  {!insightShared ? (
                    <MaterialCommunityIcons name="chevron-right" size={16} color={colors.white} />
                  ) : null}
                </Pressable>
              </View>
            </View>

            {hint ? (
              <Text style={styles.hint} testID="back-to-store-hint">
                {hint}
              </Text>
            ) : null}
          </View>
        </ScrollView>

        <View
          style={[styles.stickyBar, { paddingBottom: Math.max(insets.bottom, space.md) }]}
          testID="back-to-store-sticky">
          <SlideToConfirm
            key={`back-to-store:${orderId}`}
            label="BACK TO STORE"
            resetKey={`back-to-store:${orderId}`}
            onConfirm={onBackToStore}
            statusMessage={
              remainingRunning > 0 && !lastOrderMarked
                ? 'Slide to open Running Orders'
                : 'Slide to return to hub / waiting for orders'
            }
            testID="back-to-store-slide"
          />
        </View>
      </View>
    </DriverScreenLayout>
  );
}

const styles = StyleSheet.create({
  shell: {
    flex: 1,
  },
  content: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: radii.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSubtle,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    paddingBottom: space.lg,
    gap: space.md,
    ...shadow.soft,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
  },
  orderRef: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  lastOrderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 3,
    borderWidth: 1.5,
    borderColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.white,
  },
  checkboxOn: {
    backgroundColor: colors.danger,
  },
  checkboxMark: {
    width: 8,
    height: 5,
    borderLeftWidth: 1.5,
    borderBottomWidth: 1.5,
    borderColor: colors.white,
    transform: [{ rotate: '-45deg' }, { translateY: -1 }],
  },
  lastOrderLabel: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption.size,
    color: colors.danger,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.borderSubtle,
  },
  storeRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
  },
  storeCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  storeLabel: {
    fontFamily: fonts.medium,
    fontSize: typeScale.micro.size,
    color: colors.textSecondary,
  },
  storeName: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.ink,
  },
  storeAddress: {
    fontFamily: fonts.regular,
    fontSize: typeScale.body.size,
    lineHeight: typeScale.body.line,
    color: colors.ink,
  },
  navBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.primaryDark,
  },
  customerLine: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.textSecondary,
  },
  remainingNote: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.primaryInk,
  },
  insightsBox: {
    backgroundColor: colors.onlineWash,
    borderRadius: radii.sm,
    padding: space.md,
    gap: space.md,
  },
  insightsHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
  },
  insightsCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  insightsTitle: {
    fontFamily: fonts.bold,
    fontSize: typeScale.label.size,
    color: colors.ink,
  },
  insightsSub: {
    fontFamily: fonts.regular,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.textSecondary,
  },
  insightAction: {
    backgroundColor: colors.white,
    borderRadius: radii.xs,
    padding: space.md,
    gap: space.sm,
  },
  insightLine: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    lineHeight: typeScale.caption.line,
    color: colors.ink,
  },
  shareBtn: {
    alignSelf: 'flex-start',
    minHeight: 34,
    borderRadius: radii.xs,
    backgroundColor: colors.onlineTitle,
    paddingHorizontal: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  shareBtnDone: {
    backgroundColor: colors.ink,
  },
  shareBtnText: {
    fontFamily: fonts.bold,
    fontSize: typeScale.caption.size,
    color: colors.white,
  },
  hint: {
    fontFamily: fonts.medium,
    fontSize: typeScale.caption.size,
    color: colors.onlineTitle,
  },
  stickyBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    backgroundColor: colors.white,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    ...shadow.soft,
  },
  pressed: {
    opacity: 0.88,
  },
});
