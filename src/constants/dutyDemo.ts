/**
 * Store-duty demo constants for MayapurBazaar Driver.
 * Frontend preview only — no live geofence, QR, or admin API.
 */

export type ApprovalStatus =
  | 'unregistered'
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'suspended';

export type DutyStatus = 'checked_out' | 'checked_in';

export type DemoAssignedStore = {
  id: string;
  name: string;
  address: string;
  hubCode: string;
  shiftLabel: string;
  /** Scheduled weekly-off weekdays (0=Sun … 6=Sat). Schedule only — not fake attendance. */
  weeklyOffDays: readonly number[];
};

/** Clearly labeled demo hub for check-in preview. */
export const DEMO_ASSIGNED_STORE: DemoAssignedStore = {
  id: 'store-mayapur-hub-01',
  name: 'Mayapur Bazaar Hub',
  address: 'Main Market Complex, Mayapur',
  hubCode: 'MB-HUB-01',
  shiftLabel: 'Today · 8:00 AM – 6:00 PM',
  weeklyOffDays: [0],
};

export const APPROVAL_STATUS_LABELS: Record<ApprovalStatus, string> = {
  unregistered: 'Unregistered',
  pending_approval: 'Pending approval',
  approved: 'Approved',
  rejected: 'Rejected',
  suspended: 'Suspended',
};

export const DUTY_STATUS_LABELS: Record<DutyStatus, string> = {
  checked_out: 'Checked out',
  checked_in: 'Checked in',
};

/** Horizontal slide must reach this fraction of track width to check in. */
export const CHECK_IN_SLIDE_THRESHOLD = 0.85;
