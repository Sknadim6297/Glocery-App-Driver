/**
 * New Order Request — presentation helpers.
 * Pre-accept modal shows no customer PII, order id, products, prices or payment.
 *
 * Design craft adapted from Unslop by Damir Sokolovsky (CC BY 4.0).
 */

import { isSlideConfirmComplete, SLIDE_CONFIRM_THRESHOLD } from '@/constants/slideConfirm';
import type { Href } from 'expo-router';

export const NEW_ORDER_REQUEST_TITLE = 'New Order Request';
export const NEW_ORDER_REQUEST_SUBTITLE =
  'A new delivery was assigned to you. Accept to view full order details.';
export const NEW_ORDER_REQUEST_ACCEPT_LABEL = 'Accept';
export const NEW_ORDER_REQUEST_REJECT_LABEL = 'Reject';

/** Fields that must never appear on the pre-accept request surface. */
export const NEW_ORDER_REQUEST_FORBIDDEN_FIELDS = [
  'customerName',
  'customerPhone',
  'customerAddress',
  'pickupAddress',
  'storeAddress',
  'collectAmount',
  'payout',
  'items',
  'bill',
  'otp',
  'orderId',
  'quantity',
  'price',
  'payment',
] as const;

export type NewOrderRequestSummary = {
  orderId?: string | null;
  assignmentStatus?: string | null;
  pickupStore?: string | null;
  deliveryArea?: string | null;
  itemCount?: number | null;
  paymentMethod?: string | null;
};

export type NewOrderRequestPresentation = {
  title: string;
  subtitle: string;
  acceptLabel: string;
  rejectLabel: string;
};

/** Compact modal copy — intentionally omits assignment summary fields. */
export function buildNewOrderRequestPresentation(
  _summary?: NewOrderRequestSummary | null,
): NewOrderRequestPresentation {
  return {
    title: NEW_ORDER_REQUEST_TITLE,
    subtitle: NEW_ORDER_REQUEST_SUBTITLE,
    acceptLabel: NEW_ORDER_REQUEST_ACCEPT_LABEL,
    rejectLabel: NEW_ORDER_REQUEST_REJECT_LABEL,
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

export { SLIDE_CONFIRM_THRESHOLD };
