/**
 * DEVELOPMENT-ONLY delivery simulations for frontend workflow (F0).
 *
 * These helpers are NOT production security:
 * - QR checks are local string matches — not signed server verification
 * - Proof "upload" is an in-memory flag — not private cloud storage
 *
 * Real APIs must replace this layer without redesigning screens.
 */

import {
  DEMO_ASSIGNED_ORDER_DETAILS,
  getAssignedOrderDetails,
  type DemoOrderLineItem,
} from '@/constants/assignedOrderDemo';
import {
  MAX_PROOF_PHOTOS,
  MIN_PROOF_PHOTOS,
  type DemoActiveDelivery,
  type DemoProofPhoto,
} from '@/constants/dashboardDemo';
import { isLiveApiDataMode } from '@/api/mode';
import {
  evaluateDeliveryCompletionReadiness,
  isPickupVerifiedPreview,
} from '@/orders/deliveryCompletion';

export { MAX_PROOF_PHOTOS, MIN_PROOF_PHOTOS, isPickupVerifiedPreview };

export const MOCK_DELIVERY_DEV_ONLY = true as const;

export type PickupVerifyMethod = 'qr' | 'box_code';

export type SimulatedQrVerifyResult =
  | {
      ok: true;
      method: PickupVerifyMethod;
      /** DEVELOPMENT-ONLY */
      simulation: 'qr_preview';
    }
  | {
      ok: false;
      reason:
        | 'missing_delivery'
        | 'wrong_order'
        | 'unknown_payload'
        | 'incomplete_code'
        | 'already_verified'
        | 'not_at_pickup';
      simulation: 'qr_preview';
    };

export type SimulatedProofResult =
  | { ok: true; simulation: 'proof_preview' }
  | {
      ok: false;
      reason: 'missing_delivery' | 'wrong_order' | 'already_uploaded' | 'not_en_route';
      simulation: 'proof_preview';
    };

export function resolveOrderItems(
  orderId: string,
  liveApiMode = isLiveApiDataMode(),
): DemoOrderLineItem[] {
  return liveApiMode ? [] : getAssignedOrderDetails(orderId)?.items ?? [];
}

export function resolvePickupBoxNumber(
  orderId: string,
  liveApiMode = isLiveApiDataMode(),
): string | undefined {
  return liveApiMode ? undefined : getAssignedOrderDetails(orderId)?.pickupBoxNumber;
}

export function resolvePickupTableLabel(
  orderId: string,
  liveApiMode = isLiveApiDataMode(),
): string | undefined {
  return liveApiMode ? undefined : getAssignedOrderDetails(orderId)?.pickupTableLabel;
}

export function resolvePickupQrPayload(
  orderId: string,
  liveApiMode = isLiveApiDataMode(),
): string | undefined {
  return liveApiMode ? undefined : getAssignedOrderDetails(orderId)?.pickupQrPayload;
}

export function resolveDeliveryPickupBoxNumber(
  delivery: DemoActiveDelivery,
  liveApiMode = isLiveApiDataMode(),
): string {
  return delivery.pickupBoxNumber ??
    (liveApiMode ? '' : resolvePickupBoxNumber(delivery.id, liveApiMode) ?? '');
}

export function resolveDeliveryPickupTableLabel(
  delivery: DemoActiveDelivery,
  liveApiMode = isLiveApiDataMode(),
): string {
  return delivery.pickupTableLabel ??
    (liveApiMode
      ? 'Unavailable'
      : resolvePickupTableLabel(delivery.id, liveApiMode) ?? 'Pickup table');
}

export function resolveDeliveryPickupQrPayload(
  delivery: DemoActiveDelivery,
  liveApiMode = isLiveApiDataMode(),
): string {
  return delivery.pickupQrPayload ??
    (liveApiMode ? '' : resolvePickupQrPayload(delivery.id, liveApiMode) ?? '');
}

/** Ordered line items for the active delivery (cloned fixtures on accept). */
export function listActiveOrderItems(
  delivery: DemoActiveDelivery,
  liveApiMode = isLiveApiDataMode(),
): DemoOrderLineItem[] {
  if (delivery.items?.length) return delivery.items;
  if (liveApiMode) return [];
  return resolveOrderItems(delivery.id, liveApiMode).map((item) => ({ ...item }));
}

/** First packed item, used as the compact Running Orders preview. */
export function previewRunningOrderItem(delivery: DemoActiveDelivery): DemoOrderLineItem | null {
  return listActiveOrderItems(delivery)[0] ?? null;
}

/**
 * Display a product image when the fixture provides a usable local or remote URI.
 * Empty, missing, and non-URI strings stay placeholders — never invent a URL at runtime.
 */
export function resolveProductImageUri(imageUrl: string | undefined | null): string | null {
  if (typeof imageUrl !== 'string') return null;
  const trimmed = imageUrl.trim();
  if (!trimmed) return null;
  if (/^(https?:\/\/|file:\/\/|content:\/\/)/i.test(trimmed)) return trimmed;
  return null;
}

/** Unit price label only when the line already carries fixture pricing. */
export function resolveLineUnitPriceLabel(item: DemoOrderLineItem): string | null {
  const label = item.unitPriceLabel?.trim();
  return label ? label : null;
}

/**
 * Customer order amount when the order already has one.
 * COD uses collectAmount. Driver payout is earnings and is not a customer bill.
 * Prepaid fixtures currently have no customer total.
 */
export function resolveCustomerOrderAmountLabel(delivery: DemoActiveDelivery): string | null {
  if (delivery.payment !== 'COD') return null;
  const amount = delivery.collectAmount?.trim();
  return amount ? amount : null;
}

/** Store note from the assigned fixture, when one was written. */
export function resolvePickupNote(
  orderId: string,
  liveApiMode = isLiveApiDataMode(),
): string | null {
  if (liveApiMode) return null;
  const notes = getAssignedOrderDetails(orderId)?.notes?.trim();
  return notes ? notes : null;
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

/** User-facing copy for local pickup verification failures (not server errors). */
export function qrVerifyFailureMessage(
  reason: Exclude<SimulatedQrVerifyResult, { ok: true }>['reason'] | 'busy',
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
  if (!delivery.previewProofUploaded && !delivery.proofPhotoConfirmed) {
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
  return Boolean(delivery.proofPhotoConfirmed || delivery.previewProofUploaded);
}

/**
 * Simulate pickup verification for one order.
 * Accepts either:
 * - Order-specific QR payload (camera scan), or
 * - Exactly 4 numeric digits matching that order's assigned pickup/box code.
 * Local preview match only — not backend / production-secure auth.
 * Production must validate code, order association, and usage/expiry server-side.
 */
export function simulatePickupVerify(input: {
  delivery: DemoActiveDelivery | null;
  orderId: string;
  /** Raw camera QR payload or manual 4-digit pickup code. */
  code: string;
}): SimulatedQrVerifyResult {
  const delivery = input.delivery;
  if (!delivery) {
    return { ok: false, reason: 'missing_delivery', simulation: 'qr_preview' };
  }
  if (delivery.id !== input.orderId) {
    return { ok: false, reason: 'wrong_order', simulation: 'qr_preview' };
  }
  if (delivery.stage !== 'arrived_pickup' && delivery.stage !== 'accepted') {
    return { ok: false, reason: 'not_at_pickup', simulation: 'qr_preview' };
  }
  if (delivery.previewPickupVerified) {
    return { ok: false, reason: 'already_verified', simulation: 'qr_preview' };
  }

  const raw = input.code.trim();
  if (!raw) {
    return { ok: false, reason: 'unknown_payload', simulation: 'qr_preview' };
  }

  const expectedQr = resolveDeliveryPickupQrPayload(delivery);
  if (expectedQr && raw === expectedQr) {
    return { ok: true, method: 'qr', simulation: 'qr_preview' };
  }

  if (findForeignPickupQr(delivery.id, raw)) {
    return { ok: false, reason: 'wrong_order', simulation: 'qr_preview' };
  }

  // Manual entry path: only an exact 4-digit string (spaces allowed) is a box-code candidate.
  // Never truncate longer digit strings into a false match.
  const compactDigits = raw.replace(/\s/g, '');
  if (/^\d+$/.test(compactDigits)) {
    if (compactDigits.length < 4) {
      return { ok: false, reason: 'incomplete_code', simulation: 'qr_preview' };
    }
    if (compactDigits.length === 4) {
      const expectedBox = resolveDeliveryPickupBoxNumber(delivery);
      if (expectedBox && compactDigits === expectedBox) {
        return { ok: true, method: 'box_code', simulation: 'qr_preview' };
      }
      if (findForeignPickupBox(delivery.id, compactDigits)) {
        return { ok: false, reason: 'wrong_order', simulation: 'qr_preview' };
      }
      return { ok: false, reason: 'unknown_payload', simulation: 'qr_preview' };
    }
  }

  return { ok: false, reason: 'unknown_payload', simulation: 'qr_preview' };
}

function findForeignPickupQr(currentOrderId: string, raw: string): boolean {
  for (const details of Object.values(DEMO_ASSIGNED_ORDER_DETAILS)) {
    if (details.orderId === currentOrderId) continue;
    if (details.pickupQrPayload === raw) return true;
  }
  return false;
}

function findForeignPickupBox(currentOrderId: string, digits: string): boolean {
  for (const details of Object.values(DEMO_ASSIGNED_ORDER_DETAILS)) {
    if (details.orderId === currentOrderId) continue;
    if (details.pickupBoxNumber === digits) return true;
  }
  return false;
}

/** @deprecated Use simulatePickupVerify — kept for older call sites during rename. */
export function simulateQrBagVerify(input: {
  delivery: DemoActiveDelivery | null;
  orderId: string;
  qrPayload: string;
}): SimulatedQrVerifyResult {
  return simulatePickupVerify({
    delivery: input.delivery,
    orderId: input.orderId,
    code: input.qrPayload,
  });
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

/**
 * Simulate capturing / uploading a proof-of-delivery photo (F0 test helper).
 * Real capture uses addProofPhoto + confirmProofPhotos with camera URIs.
 */
export function simulateProofPhotoCapture(input: {
  delivery: DemoActiveDelivery | null;
  orderId: string;
}): SimulatedProofResult {
  const delivery = input.delivery;
  if (!delivery) {
    return { ok: false, reason: 'missing_delivery', simulation: 'proof_preview' };
  }
  if (delivery.id !== input.orderId) {
    return { ok: false, reason: 'wrong_order', simulation: 'proof_preview' };
  }
  // F0 helper historically gated on en_route; live workflow allows arrived_customer
  // only after piece review + payment confirmation.
  const stageOk =
    delivery.stage === 'en_route' ||
    (delivery.stage === 'arrived_customer' &&
      delivery.pieceReviewConfirmed === true &&
      delivery.customerPaymentConfirmed === true);
  if (!stageOk) {
    return { ok: false, reason: 'not_en_route', simulation: 'proof_preview' };
  }
  if (delivery.previewProofUploaded || delivery.proofPhotoConfirmed) {
    return { ok: false, reason: 'already_uploaded', simulation: 'proof_preview' };
  }
  return { ok: true, simulation: 'proof_preview' };
}

