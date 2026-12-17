import type { VerifyBagResult } from '@/orders/demoOrderState';
import type { DemoOrderLineItem } from '@/constants/assignedOrderDemo';
import {
  MAX_PROOF_PHOTOS,
  MIN_PROOF_PHOTOS,
  type DemoActiveDelivery,
  type DemoProofPhoto,
} from '@/constants/dashboardDemo';
import {
  evaluateDeliveryCompletionReadiness,
  isPickupVerifiedPreview,
} from '@/orders/deliveryCompletion';

export { MAX_PROOF_PHOTOS, MIN_PROOF_PHOTOS, isPickupVerifiedPreview };

export type PickupVerifyMethod = 'qr' | 'box_code';

export function resolveDeliveryPickupBoxNumber(delivery: DemoActiveDelivery): string {
  return delivery.pickupBoxNumber ?? '';
}

export function resolveDeliveryPickupTableLabel(delivery: DemoActiveDelivery): string {
  return delivery.pickupTableLabel ?? 'Unavailable';
}

export function listActiveOrderItems(delivery: DemoActiveDelivery): DemoOrderLineItem[] {
  return delivery.items ?? [];
}

/** First packed item, used as the compact Running Orders preview. */
export function previewRunningOrderItem(delivery: DemoActiveDelivery): DemoOrderLineItem | null {
  return listActiveOrderItems(delivery)[0] ?? null;
}

/**
 * Display a product image when the order provides a usable local or remote URI.
 * Empty, missing, and non-URI strings stay placeholders — never invent a URL at runtime.
 */
export function resolveProductImageUri(imageUrl: string | undefined | null): string | null {
  if (typeof imageUrl !== 'string') return null;
  const trimmed = imageUrl.trim();
  if (!trimmed) return null;
  if (/^(https?:\/\/|file:\/\/|content:\/\/)/i.test(trimmed)) return trimmed;
  return null;
}

/** Unit price label only when the line already carries backend pricing. */
export function resolveLineUnitPriceLabel(item: DemoOrderLineItem): string | null {
  const label = item.unitPriceLabel?.trim();
  return label ? label : null;
}

/**
 * Customer order amount when the order already has one.
 * COD uses collectAmount. Driver payout is earnings and is not a customer bill.
 * Prepaid totals are displayed separately.
 */
export function resolveCustomerOrderAmountLabel(delivery: DemoActiveDelivery): string | null {
  if (delivery.payment !== 'COD') return null;
  const amount = delivery.collectAmount?.trim();
  return amount ? amount : null;
}

/** Draft qty for an item — confirmed consentedQty, then draft, then ordered qty. */
export function resolvePieceReviewQty(
  delivery: DemoActiveDelivery,
  item: DemoOrderLineItem,
): number {
  const draft = delivery.pieceReviewDraft?.[item.id];
  if (typeof draft === 'number') return draft;
  if (delivery.pieceReviewConfirmed) return item.consentedQty;
  return item.qty;
}

export function sumPieceReviewDelivered(
  delivery: DemoActiveDelivery,
  items = listActiveOrderItems(delivery),
): number {
  return items.reduce((sum, item) => sum + resolvePieceReviewQty(delivery, item), 0);
}

export function sumOrderedPieces(items: DemoOrderLineItem[]): number {
  return items.reduce((sum, item) => sum + item.qty, 0);
}

export function clampPieceQty(orderedQty: number, nextQty: number): number {
  if (!Number.isFinite(nextQty)) return 0;
  return Math.max(0, Math.min(orderedQty, Math.trunc(nextQty)));
}

/**
 * True for any accepted / running delivery.
 * Pre-accept offer surfaces never receive a DemoActiveDelivery — they stay private.
 */
function isAcceptedRunningDelivery(delivery: DemoActiveDelivery): boolean {
  return (
    delivery.stage === 'accepted' ||
    delivery.stage === 'arrived_pickup' ||
    delivery.stage === 'picked_up' ||
    delivery.stage === 'en_route' ||
    delivery.stage === 'arrived_customer' ||
    delivery.stage === 'delivered'
  );
}

/** Customer Directions unlock after the order is accepted (running delivery). */
export function canOpenCustomerDirections(delivery: DemoActiveDelivery): boolean {
  return isAcceptedRunningDelivery(delivery);
}

/**
 * Customer address / phone / directions unlock after Accept.
 * New Order Request and offer cards must never receive a running delivery payload.
 */
export function canRevealCustomerDeliveryDetails(delivery: DemoActiveDelivery): boolean {
  return isAcceptedRunningDelivery(delivery);
}

/**
 * Offer / incoming cards — never show street-level customer dropoff before accept.
 * Distance / ETA convey range without a precise address.
 */
export function formatOfferDropoffPreview(order: {
  distance?: string;
  eta?: string;
}): string {
  const area = order.distance?.trim();
  if (area) {
    return /^area\s*·/i.test(area) ? area : `Area · ${area}`;
  }
  const status = order.eta?.trim();
  if (status && !/^status:/i.test(status)) {
    return /^area\s*·/i.test(status) ? status : `Area · ${status}`;
  }
  return 'Delivery area after you accept';
}

export function canConfirmPickupPreview(delivery: DemoActiveDelivery): boolean {
  return (
    (delivery.stage === 'arrived_pickup' || delivery.stage === 'accepted') &&
    isPickupVerifiedPreview(delivery)
  );
}

/** Normalize manual pickup code input — digits only, max 4. */
export function normalizePickupBoxCodeInput(value: string): string {
  return value.replace(/\D/g, '').slice(0, 4);
}

export function isCompletePickupBoxCode(value: string): boolean {
  return /^\d{4}$/.test(value);
}

/** Sticky CTA at pickup: verify first, then confirm. */
export function getArrivedPickupCtaLabel(
  delivery: DemoActiveDelivery,
): 'Scan Pickup QR' | 'Confirm Pickup' {
  return isPickupVerifiedPreview(delivery) ? 'Confirm Pickup' : 'Scan Pickup QR';
}

type VerifyBagFailure = Extract<VerifyBagResult, { ok: false }>['reason'];

/** User-facing copy for pickup verification failures. */
export function qrVerifyFailureMessage(
  reason: VerifyBagFailure | 'incomplete_code',
): string {
  switch (reason) {
    case 'already_verified':
      return 'Pickup already verified for this order.';
    case 'unknown_payload':
      return 'Code does not match this order’s pickup QR or 4-digit pickup code.';
    case 'incomplete_code':
      return 'Enter all 4 digits of the pickup code.';
    case 'wrong_order':
      return 'Code belongs to a different order.';
    case 'not_at_pickup':
      return 'Verify pickup from the active store pickup step.';
    case 'missing_delivery':
      return 'No active delivery to verify.';
    case 'busy':
      return 'Please wait and try again.';
    default:
      return 'Could not verify pickup.';
  }
}

export function canCompleteDeliveryPreview(delivery: DemoActiveDelivery): {
  ok: true;
} | {
  ok: false;
  missing: ('pickup' | 'piece' | 'payment' | 'proof' | 'stage')[];
} {
  const missing: ('pickup' | 'piece' | 'payment' | 'proof' | 'stage')[] = [];
  if (delivery.stage !== 'arrived_customer') missing.push('stage');
  if (!isPickupVerifiedPreview(delivery)) missing.push('pickup');
  if (!delivery.pieceReviewConfirmed) missing.push('piece');
  if (!delivery.customerPaymentConfirmed) missing.push('payment');
  if (!delivery.proofPhotoConfirmed) {
    missing.push('proof');
  }
  if (missing.length > 0) return { ok: false, missing };
  return { ok: true };
}

/** True when structural completion gates pass (payment + photos already confirmed). */
export function canOpenCompleteDelivery(delivery: DemoActiveDelivery): boolean {
  return evaluateDeliveryCompletionReadiness(delivery).ok;
}

/**
 * Final Delivery Review opens only after payment + photo proof for this order.
 * Does not itself mark Delivered — Slide to Delivered still revalidates readiness.
 */
export function canOpenFinalDeliveryReview(delivery: DemoActiveDelivery): boolean {
  if (delivery.stage !== 'arrived_customer') return false;
  if (!delivery.customerPaymentConfirmed) return false;
  return Boolean(delivery.proofPhotoConfirmed);
}

/** @deprecated Use isPickupVerifiedPreview. */
export function areAllBagsVerifiedPreview(delivery: DemoActiveDelivery): boolean {
  return isPickupVerifiedPreview(delivery);
}

/** Photos currently shown on the Proof of Delivery screen (draft first). */
export function listProofPhotos(delivery: DemoActiveDelivery): DemoProofPhoto[] {
  return delivery.proofPhotoDraft ?? [];
}

export function canOpenProofOfDelivery(delivery: DemoActiveDelivery): boolean {
  return (
    delivery.stage === 'arrived_customer' &&
    delivery.pieceReviewConfirmed === true &&
    delivery.customerPaymentConfirmed === true
  );
}

export function canConfirmProofPhotos(delivery: DemoActiveDelivery): boolean {
  const count = listProofPhotos(delivery).length;
  return (
    canOpenProofOfDelivery(delivery) &&
    count >= MIN_PROOF_PHOTOS &&
    count <= MAX_PROOF_PHOTOS
  );
}

