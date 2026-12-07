import type { DutyStatus } from '@/constants/dutyDemo';

/** Primary screen after a successful duty check-in. */
export const WAITING_FOR_ORDERS_HREF = '/orders/new' as const;

/**
 * A confirmed live status wins. A successful check-in POST is the fallback only
 * when GET /me does not include a duty status.
 */
export function resolveDutyStatusAfterSuccessfulCheckIn(
  meDutyStatus: DutyStatus | null | undefined,
): DutyStatus {
  return meDutyStatus ?? 'checked_in';
}

/** Where checked-in partners should land from check-in / cold start. */
export function resolveCheckedInHomePath(): typeof WAITING_FOR_ORDERS_HREF {
  return WAITING_FOR_ORDERS_HREF;
}
