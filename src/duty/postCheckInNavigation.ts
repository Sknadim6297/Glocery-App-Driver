import type { DutyStatus } from '@/constants/dutyDemo';

/** Primary screen after a successful duty check-in. */
export const WAITING_FOR_ORDERS_HREF = '/orders/new' as const;

/**
 * A successful POST does not replace the authoritative duty status from GET /me.
 */
export function resolveDutyStatusAfterSuccessfulCheckIn(
  meDutyStatus: DutyStatus | null | undefined,
): DutyStatus | null {
  return meDutyStatus ?? null;
}

/** Where checked-in partners should land from check-in / cold start. */
export function resolveCheckedInHomePath(): typeof WAITING_FOR_ORDERS_HREF {
  return WAITING_FOR_ORDERS_HREF;
}
