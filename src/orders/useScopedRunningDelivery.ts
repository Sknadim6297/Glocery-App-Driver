import { useCallback, useMemo } from 'react';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';

import type { DemoActiveDelivery } from '@/constants/dashboardDemo';
import { useDemoOrders } from '@/context/DemoOrdersContext';
import { resolveRouteOrderId } from '@/orders/runningOrderNav';

export type ScopedRunningDelivery = {
  /** Explicit route orderId when present (may be stale). */
  explicitOrderId: string | null;
  /** Order id used for mutations — never substitutes another order for a stale explicit id. */
  orderId: string | null;
  delivery: DemoActiveDelivery | null;
  /** True when route supplied an orderId that is not in the running collection. */
  staleExplicitId: boolean;
  selectOrder: (orderId: string) => boolean;
};

/**
 * Resolve the running delivery for Active Delivery and subflows.
 * Explicit ?orderId= wins. Stale explicit ids do not fall back to selectedOrderId.
 *
 * Selection sync runs only while the screen is focused. Stacked Active screens
 * (multi-accept) must not fight over selectedOrderId — that caused Maximum
 * update depth exceeded when accept/reject left multiple delivery routes mounted.
 */
export function useScopedRunningDelivery(): ScopedRunningDelivery {
  const params = useLocalSearchParams<{ orderId?: string | string[] }>();
  const explicitOrderId = resolveRouteOrderId(params.orderId);
  const { runningById, selectedOrderId, activeDelivery, selectOrder } = useDemoOrders();

  const isRunning =
    explicitOrderId != null && runningById[explicitOrderId] != null;

  useFocusEffect(
    useCallback(() => {
      if (!explicitOrderId || !isRunning) return;
      if (selectedOrderId === explicitOrderId) return;
      selectOrder(explicitOrderId);
    }, [explicitOrderId, isRunning, selectedOrderId, selectOrder]),
  );

  return useMemo(() => {
    if (explicitOrderId) {
      const delivery = runningById[explicitOrderId] ?? null;
      return {
        explicitOrderId,
        orderId: delivery ? explicitOrderId : null,
        delivery,
        staleExplicitId: delivery == null,
        selectOrder,
      };
    }

    return {
      explicitOrderId: null,
      orderId: selectedOrderId,
      delivery: activeDelivery,
      staleExplicitId: false,
      selectOrder,
    };
  }, [explicitOrderId, runningById, selectedOrderId, activeDelivery, selectOrder]);
}
