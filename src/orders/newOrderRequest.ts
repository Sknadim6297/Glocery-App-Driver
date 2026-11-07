/**
 * New Order Request — presentation helpers.
 * Intentionally excludes all order-private fields before acceptance.
 */

import { isSlideConfirmComplete, SLIDE_CONFIRM_THRESHOLD } from '@/constants/slideConfirm';
import type { Href } from 'expo-router';

export const NEW_ORDER_REQUEST_TITLE = 'New Order Request';
export const NEW_ORDER_REQUEST_SUBTITLE =
  'Swipe to accept the order and get started!';
export const NEW_ORDER_REQUEST_ACCEPT_LABEL = 'Swipe to Accept';
export const NEW_ORDER_REQUEST_REJECT_LABEL = 'Swipe to Reject';

/** Fields that must never appear on the pre-accept request surface. */
export const NEW_ORDER_REQUEST_FORBIDDEN_FIELDS = [
  'customerName',
  'customerPhone',
  'customerAddress',
  'dropoff',
  'pickupAddress',
  'storeAddress',
  'orderId',
  'collectAmount',
  'payout',
  'items',
  'itemCount',
  'itemsSummary',
  'bill',
  'COD',
  'otp',
] as const;

export type NewOrderRequestPresentation = {
  title: string;
  subtitle: string;
  acceptLabel: string;
  rejectLabel: string;
  pickupLabel: string;
  dropoffLabel: string;
};

/** Static, privacy-safe copy — never takes an order payload. */
export function buildNewOrderRequestPresentation(): NewOrderRequestPresentation {
  return {
    title: NEW_ORDER_REQUEST_TITLE,
    subtitle: NEW_ORDER_REQUEST_SUBTITLE,
    acceptLabel: NEW_ORDER_REQUEST_ACCEPT_LABEL,
    rejectLabel: NEW_ORDER_REQUEST_REJECT_LABEL,
    pickupLabel: 'Pickup',
    dropoffLabel: 'Drop-off',
  };
}

export function isNewOrderRequestSwipeComplete(progress: number): boolean {
  return isSlideConfirmComplete(progress, SLIDE_CONFIRM_THRESHOLD);
}

export function newOrderRequestHref(orderId: string): Href {
  return {
    pathname: '/orders/request',
    params: { orderId },
  };
}

/** Waiting / New Orders hub after reject when there is no previous screen. */
export const NEW_ORDER_REQUEST_FALLBACK_HREF = '/orders/new' as const;
