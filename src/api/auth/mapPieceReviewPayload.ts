/**
 * Build PROPOSED piece-review request items from local draft state.
 * Does not invent item ids, quantities, or rejection reasons.
 */

import type { DriverPieceReviewItemPayload } from '@/api/auth/ordersClient';
import type { DemoActiveDelivery } from '@/constants/dashboardDemo';
import { isItemRejectionReason, rejectedQuantity, validateItemRejectionNotes } from '@/orders/itemRejection';

export type PieceReviewPayloadBuildResult =
  | { ok: true; items: DriverPieceReviewItemPayload[] }
  | {
      ok: false;
      reason:
        | 'missing_items'
        | 'incomplete_draft'
        | 'rejection_reason_required'
        | 'rejection_notes_required';
      message?: string;
    };

/** Map confirmed draft fields into the Postman/OpenAPI candidate items array. */
export function buildPieceReviewItemsPayload(
  delivery: DemoActiveDelivery,
): PieceReviewPayloadBuildResult {
  const items = delivery.items ?? [];
  if (items.length === 0) {
    return { ok: false, reason: 'missing_items', message: 'No order items available to review.' };
  }

  const draft = delivery.pieceReviewDraft ?? {};
  const rejections = delivery.pieceRejectionDraft ?? {};
  const payload: DriverPieceReviewItemPayload[] = [];

  for (const item of items) {
    const consentedQty = draft[item.id];
    if (
      typeof consentedQty !== 'number' ||
      consentedQty < 0 ||
      consentedQty > item.qty ||
      !Number.isInteger(consentedQty)
    ) {
      return { ok: false, reason: 'incomplete_draft' };
    }

    const row: DriverPieceReviewItemPayload = {
      id: item.id,
      consentedQty,
    };

    const rejected = rejectedQuantity(item.qty, consentedQty);
    if (rejected > 0) {
      const entry = rejections[item.id];
      if (!entry || !isItemRejectionReason(entry.reason)) {
        return {
          ok: false,
          reason: 'rejection_reason_required',
          message: `Select a rejection reason for ${item.name}.`,
        };
      }
      const notesCheck = validateItemRejectionNotes(entry.reason, entry.notes ?? '');
      if (!notesCheck.ok) {
        return {
          ok: false,
          reason: 'rejection_notes_required',
          message: notesCheck.message,
        };
      }
      row.rejection = {
        reason: entry.reason,
        notes: (entry.notes ?? '').trim(),
      };
    }

    payload.push(row);
  }

  return { ok: true, items: payload };
}
