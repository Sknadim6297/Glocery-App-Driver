import type { Href } from 'expo-router';

/** Normalize expo-router search param into a single order id string. */
export function resolveRouteOrderId(
  param: string | string[] | undefined | null,
): string | null {
  if (param == null) return null;
  const raw = Array.isArray(param) ? param[0] : param;
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  return trimmed.length > 0 ? trimmed : null;
}

export function deliveryActiveHref(orderId: string): Href {
  return {
    pathname: '/delivery/active',
    params: { orderId },
  };
}

export function deliveryPickupScanHref(orderId: string): Href {
  return {
    pathname: '/delivery/pickup-scan',
    params: { orderId },
  };
}

export function deliveryPieceReviewHref(orderId: string): Href {
  return {
    pathname: '/delivery/piece-review',
    params: { orderId },
  };
}

export function deliveryProofHref(orderId: string): Href {
  return {
    pathname: '/delivery/proof-of-delivery',
    params: { orderId },
  };
}

export function deliveryFinalReviewHref(orderId: string): Href {
  return {
    pathname: '/delivery/final-review',
    params: { orderId },
  };
}

export function deliveryPaymentHref(orderId: string): Href {
  return {
    pathname: '/delivery/payment',
    params: { orderId },
  };
}

export function deliveryScanPayHref(orderId: string): Href {
  return {
    pathname: '/delivery/scan-pay',
    params: { orderId },
  };
}

export function deliveryPaymentReceiptHref(orderId: string): Href {
  return {
    pathname: '/delivery/payment-receipt',
    params: { orderId },
  };
}

export const RUNNING_ORDERS_HREF = '/orders/running' as const;
