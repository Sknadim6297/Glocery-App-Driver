/**
 * Piece-review item rejection reasons — local demo workflow only.
 */

import type { ItemRejectionReason } from '@/constants/dashboardDemo';

export const ITEM_REJECTION_REASONS: readonly ItemRejectionReason[] = [
  'customer_refused',
  'damaged_item',
  'wrong_item',
  'missing_item',
  'quality_issue',
  'other',
] as const;

export const ITEM_REJECTION_LABELS: Record<ItemRejectionReason, string> = {
  customer_refused: 'Customer refused',
  damaged_item: 'Damaged item',
  wrong_item: 'Wrong item',
  missing_item: 'Missing item',
  quality_issue: 'Quality issue',
  other: 'Other',
};

export function itemRejectionReasonLabel(reason: ItemRejectionReason): string {
  return ITEM_REJECTION_LABELS[reason];
}

export function isItemRejectionReason(value: string): value is ItemRejectionReason {
  return (ITEM_REJECTION_REASONS as readonly string[]).includes(value);
}

export function validateItemRejectionNotes(
  reason: ItemRejectionReason,
  notes: string,
): { ok: true } | { ok: false; message: string } {
  const trimmed = notes.trim();
  if (reason === 'other' && trimmed.length < 8) {
    return {
      ok: false,
      message: 'Add a short explanation (at least 8 characters) for Other.',
    };
  }
  if (trimmed.length > 400) {
    return { ok: false, message: 'Explanation must be 400 characters or fewer.' };
  }
  return { ok: true };
}

export function rejectedQuantity(orderedQuantity: number, acceptedQuantity: number): number {
  const ordered = Math.max(0, Math.trunc(orderedQuantity));
  const accepted = Math.max(0, Math.min(ordered, Math.trunc(acceptedQuantity)));
  return ordered - accepted;
}
