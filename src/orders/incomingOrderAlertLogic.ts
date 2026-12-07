import type { DemoOrderRequest } from '@/constants/dashboardDemo';
import { getIncomingAssignmentKey } from '@/api/auth/mapDriverAssignments';
import {
  INCOMING_ORDER_ALERT_MAX,
  POPUP_ONLY_ORDER_ID,
  POPUP_ONLY_TEST_ORDER,
} from '@/constants/incomingOrderAlert';

export type IncomingAlertOrder = DemoOrderRequest & {
  popupOnly?: boolean;
};

/** Append new assignment keys to a FIFO queue without duplicates. */
export function enqueueIncomingIds(
  queue: string[],
  incomingIds: string[],
  max = INCOMING_ORDER_ALERT_MAX,
): string[] {
  const next = [...queue];
  const seen = new Set(next);
  for (const id of incomingIds) {
    if (seen.has(id)) continue;
    if (next.length >= max) break;
    next.push(id);
    seen.add(id);
  }
  return next;
}

/**
 * Decide which shared order IDs to enqueue for automatic alerts.
 * Returns null when the host should wait (e.g. feed not activated yet).
 */
export function resolveAutomaticIncomingEnqueue(args: {
  isCheckedIn: boolean;
  isApproved: boolean;
  available: DemoOrderRequest[];
  knownIds: Set<string>;
  wasCheckedIn: boolean;
  /**
   * @deprecated Step 2B — running orders no longer suppress incoming popups.
   * Kept optional for call-site compatibility; ignored when resolving enqueue.
   */
  hasActiveDelivery?: boolean;
}): { enqueueIds: string[]; nextKnownIds: Set<string>; settleCheckedIn: boolean } | null {
  const {
    isCheckedIn,
    isApproved,
    available,
    knownIds,
    wasCheckedIn,
  } = args;

  if (!isCheckedIn || !isApproved) {
    return { enqueueIds: [], nextKnownIds: new Set(), settleCheckedIn: false };
  }

  const justCheckedIn = !wasCheckedIn;
  if (justCheckedIn && available.length === 0) {
    return null;
  }

  // Mark all visible ids as known so check-in does not re-fire later.
  const nextKnownIds = new Set(available.map(getIncomingAssignmentKey));

  const newcomers = justCheckedIn
    ? available
    : available.filter((order) => !knownIds.has(getIncomingAssignmentKey(order)));

  return {
    enqueueIds: newcomers.map(getIncomingAssignmentKey),
    nextKnownIds,
    settleCheckedIn: true,
  };
}

/**
 * Resolve the single order card for the test trigger.
 * Never inserts popup-only fixtures into shared state.
 */
export function resolveTestIncomingOrder(
  available: DemoOrderRequest[],
): IncomingAlertOrder {
  const first = available[0];
  if (first) {
    return { ...first, popupOnly: false };
  }
  return { ...POPUP_ONLY_TEST_ORDER, popupOnly: true };
}

export function isPopupOnlyOrder(order: IncomingAlertOrder | undefined | null): boolean {
  return order?.popupOnly === true || order?.id === POPUP_ONLY_ORDER_ID;
}

export function remainingOfferMs(deadlineAt: number, now = Date.now()): number {
  return Math.max(0, deadlineAt - now);
}

export function remainingOfferSeconds(deadlineAt: number, now = Date.now()): number {
  return Math.ceil(remainingOfferMs(deadlineAt, now) / 1000);
}

export function offerProgress(deadlineAt: number, totalMs: number, now = Date.now()): number {
  if (totalMs <= 0) return 0;
  return Math.min(1, Math.max(0, remainingOfferMs(deadlineAt, now) / totalMs));
}
