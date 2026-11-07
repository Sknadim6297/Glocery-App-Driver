/**
 * Customer call reason selection — local demo workflow only.
 * Recording a reason + opening the dialer does NOT claim the call was answered.
 */

import type { CustomerCallReason, DemoActiveDelivery } from '@/constants/dashboardDemo';
import { canRevealCustomerDeliveryDetails } from '@/orders/mockDeliveryServices';

export const CUSTOMER_CALL_REASONS: readonly CustomerCallReason[] = [
  'unable_to_find_location',
  'customer_not_responding',
  'security_not_allowing_entry',
  'delivery_confirmation',
  'other',
] as const;

export const CUSTOMER_CALL_LABELS: Record<CustomerCallReason, string> = {
  unable_to_find_location: 'Unable to find customer / delivery location',
  customer_not_responding: 'Customer not responding / not reachable',
  security_not_allowing_entry: 'Security / gate not allowing entry',
  delivery_confirmation: 'Confirm delivery details with customer',
  other: 'Other reason for this order call',
};

export function customerCallReasonLabel(reason: CustomerCallReason): string {
  return CUSTOMER_CALL_LABELS[reason];
}

export function isCustomerCallReason(value: string): value is CustomerCallReason {
  return (CUSTOMER_CALL_REASONS as readonly string[]).includes(value);
}

export function validateCustomerCallNotes(
  reason: CustomerCallReason,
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

/** Call Customer is available after Accept unlocks customer delivery details. */
export function canOfferCustomerCall(delivery: DemoActiveDelivery): boolean {
  return canRevealCustomerDeliveryDetails(delivery);
}
