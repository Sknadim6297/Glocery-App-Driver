/**
 * Authoritative delivery-completion readiness checks (local demo).
 * UI may mirror these messages; the reducer must re-validate.
 *
 * Delivery OTP is required before completion (live verify or local bypass/demo mark).
 */

import type { DemoActiveDelivery } from '@/constants/dashboardDemo';
import { MIN_PROOF_PHOTOS } from '@/constants/dashboardDemo';
import { blocksSuccessfulDelivery } from '@/orders/failedDelivery';

/** True when this order's pickup QR / box code has been verified locally. */
export function isPickupVerifiedPreview(delivery: DemoActiveDelivery): boolean {
  return delivery.previewPickupVerified === true;
}

export type CompletionBlockerCode =
  | 'missing_order'
  | 'wrong_stage'
  | 'pickup_unverified'
  | 'piece_review_required'
  | 'payment_required'
  | 'proof_required'
  | 'delivery_otp_required'
  | 'no_accepted_items'
  | 'pricing_unresolved'
  | 'return_pending'
  | 'return_required'
  | 'busy';

export type CompletionBlocker = {
  code: CompletionBlockerCode;
  message: string;
};

export type CompletionReadiness =
  | { ok: true }
  | { ok: false; blockers: CompletionBlocker[] };

function countAcceptedItems(delivery: DemoActiveDelivery): number {
  const items = delivery.items ?? [];
  if (items.length === 0) return 0;
  return items.reduce((sum, item) => {
    const accepted = delivery.pieceReviewConfirmed
      ? item.consentedQty
      : (delivery.pieceReviewDraft?.[item.id] ?? item.qty);
    return sum + Math.max(0, Math.trunc(accepted));
  }, 0);
}

function hasValidProofPhoto(delivery: DemoActiveDelivery): boolean {
  if (delivery.previewProofUploaded === true) return true;
  if (delivery.proofPhotoConfirmed === true) {
    const count = delivery.proofPhotoDraft?.length ?? 0;
    return count >= MIN_PROOF_PHOTOS;
  }
  return false;
}

/**
 * Structural gates for opening / attempting Slide to Delivered.
 * Order: pickup → item review → payment → product photos → delivery OTP → slide.
 */
export function evaluateDeliveryCompletionReadiness(
  delivery: DemoActiveDelivery | null | undefined,
  options?: {
    busy?: boolean;
    /** Test/helper override — same meaning as completeActiveDelivery.proofPhotoVerified. */
    proofPhotoVerified?: boolean;
  },
): CompletionReadiness {
  const blockers: CompletionBlocker[] = [];

  if (!delivery) {
    return {
      ok: false,
      blockers: [{ code: 'missing_order', message: 'No active delivery for this order.' }],
    };
  }

  if (options?.busy) {
    blockers.push({
      code: 'busy',
      message: 'Another action is in progress. Wait and try again.',
    });
  }

  if (delivery.stage !== 'arrived_customer') {
    blockers.push({
      code: 'wrong_stage',
      message: 'Reach the customer before completing delivery.',
    });
  }

  if (!isPickupVerifiedPreview(delivery)) {
    blockers.push({
      code: 'pickup_unverified',
      message: 'Verify pickup (QR or 4-digit code) before completing.',
    });
  }

  if (!delivery.pieceReviewConfirmed) {
    blockers.push({
      code: 'piece_review_required',
      message: 'Confirm item review before completing.',
    });
  }

  if (!delivery.customerPaymentConfirmed) {
    blockers.push({
      code: 'payment_required',
      message: 'Confirm customer payment before product photos and delivery.',
    });
  }

  if (!options?.proofPhotoVerified && !hasValidProofPhoto(delivery)) {
    blockers.push({
      code: 'proof_required',
      message: 'Confirm at least one proof-of-delivery photo.',
    });
  }

  if (!delivery.deliveryOtpVerified) {
    blockers.push({
      code: 'delivery_otp_required',
      message: 'Verify the customer delivery OTP before completing.',
    });
  }

  if (delivery.pieceReviewConfirmed && countAcceptedItems(delivery) <= 0) {
    blockers.push({
      code: 'no_accepted_items',
      message: 'All items were rejected. Use Undelivered / Return instead.',
    });
  }

  const bill = delivery.billSnapshot;
  if (bill?.status === 'all_rejected') {
    if (!blockers.some((b) => b.code === 'no_accepted_items')) {
      blockers.push({
        code: 'no_accepted_items',
        message: 'All items were rejected. Use Undelivered / Return instead.',
      });
    }
  }

  if (
    delivery.payment === 'COD' &&
    bill?.hasRejections &&
    bill.status === 'unresolved'
  ) {
    blockers.push({
      code: 'pricing_unresolved',
      message: 'Amount pending calculation — cannot confirm an unverified COD total.',
    });
  }

  if (delivery.returnFlow) {
    blockers.push({
      code: 'return_pending',
      message: 'Finish the return-to-store workflow for this order.',
    });
  } else if (blocksSuccessfulDelivery(delivery)) {
    blockers.push({
      code: 'return_required',
      message: 'This order requires return to store and cannot be marked Delivered.',
    });
  }

  if (blockers.length > 0) return { ok: false, blockers };
  return { ok: true };
}

export function primaryCompletionBlockerMessage(
  readiness: CompletionReadiness,
): string | null {
  if (readiness.ok) return null;
  return readiness.blockers[0]?.message ?? 'Delivery cannot be completed yet.';
}
