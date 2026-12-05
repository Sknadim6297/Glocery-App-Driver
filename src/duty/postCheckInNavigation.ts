import type { DutyStatus } from '@/constants/dutyDemo';

/** Primary screen after a successful duty check-in. */
export const WAITING_FOR_ORDERS_HREF = '/orders/new' as const;

/**
 * After POST /duty/check-in Success, never let a lagging GET /me `checked_out`
 * wipe the local on-duty state. Prefer explicit checked_in from /me when present.
 */
export function resolveDutyStatusAfterSuccessfulCheckIn(
  meDutyStatus: DutyStatus | null | undefined,
): DutyStatus {
  if (meDutyStatus === 'checked_in') return 'checked_in';
  return 'checked_in';
}

/** Where checked-in partners should land from check-in / cold start. */
export function resolveCheckedInHomePath(): typeof WAITING_FOR_ORDERS_HREF {
  return WAITING_FOR_ORDERS_HREF;
}
