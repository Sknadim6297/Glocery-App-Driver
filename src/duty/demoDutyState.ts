import {
  CHECK_IN_SLIDE_THRESHOLD,
  DEMO_ASSIGNED_STORE,
  type ApprovalStatus,
  type DemoAssignedStore,
  type DutyStatus,
} from '@/constants/dutyDemo';

export type DemoDutySnapshot = {
  approvalStatus: ApprovalStatus;
  dutyStatus: DutyStatus;
  assignedStore: DemoAssignedStore;
  checkInTime: string | null;
  checkOutTime: string | null;
  /** Prevents duplicate check-in / check-out commits */
  dutyBusy: boolean;
};

export type CheckInResult =
  | { ok: true; next: DemoDutySnapshot }
  | {
      ok: false;
      reason: 'not_approved' | 'already_checked_in' | 'busy' | 'incomplete_slide';
      next: DemoDutySnapshot;
    };

export type CheckOutResult =
  | { ok: true; next: DemoDutySnapshot }
  | {
      ok: false;
      reason: 'not_checked_in' | 'busy' | 'active_delivery';
      next: DemoDutySnapshot;
    };

export function createInitialDemoDuty(): DemoDutySnapshot {
  return {
    approvalStatus: 'unregistered',
    dutyStatus: 'checked_out',
    assignedStore: { ...DEMO_ASSIGNED_STORE },
    checkInTime: null,
    checkOutTime: null,
    dutyBusy: false,
  };
}

export function canCheckIn(approvalStatus: ApprovalStatus): boolean {
  return approvalStatus === 'approved';
}

export function isOperationalAccessAllowed(input: {
  signedIn: boolean;
  approvalStatus: ApprovalStatus;
  dutyStatus: DutyStatus;
}): boolean {
  return (
    input.signedIn &&
    input.approvalStatus === 'approved' &&
    input.dutyStatus === 'checked_in'
  );
}

/** Pure slide completion rule — tap alone never passes. */
export function isSlideComplete(progress: number, threshold = CHECK_IN_SLIDE_THRESHOLD): boolean {
  if (!Number.isFinite(progress)) return false;
  return progress >= threshold;
}

export function submitDemoRegistration(state: DemoDutySnapshot): DemoDutySnapshot {
  return {
    ...state,
    approvalStatus: 'pending_approval',
    dutyStatus: 'checked_out',
    checkInTime: null,
    checkOutTime: null,
    dutyBusy: false,
  };
}

/** Explicitly labeled preview admin action — never implied by registration. */
export function simulateAdminApproval(state: DemoDutySnapshot): DemoDutySnapshot {
  if (state.approvalStatus === 'unregistered') {
    return state;
  }
  return {
    ...state,
    approvalStatus: 'approved',
    dutyStatus: 'checked_out',
    checkInTime: null,
    checkOutTime: null,
    dutyBusy: false,
  };
}

export function simulateAdminRejection(state: DemoDutySnapshot): DemoDutySnapshot {
  if (state.approvalStatus === 'unregistered') {
    return state;
  }
  return {
    ...state,
    approvalStatus: 'rejected',
    dutyStatus: 'checked_out',
    checkInTime: null,
    checkOutTime: null,
    dutyBusy: false,
  };
}

export function simulateAdminSuspension(state: DemoDutySnapshot): DemoDutySnapshot {
  if (state.approvalStatus !== 'approved' && state.approvalStatus !== 'pending_approval') {
    return state;
  }
  return {
    ...state,
    approvalStatus: 'suspended',
    dutyStatus: 'checked_out',
    checkInTime: null,
    checkOutTime: null,
    dutyBusy: false,
  };
}

export function checkInDemoDuty(
  state: DemoDutySnapshot,
  options: { slideProgress: number; timeLabel: string },
): CheckInResult {
  if (!canCheckIn(state.approvalStatus)) {
    return { ok: false, reason: 'not_approved', next: state };
  }
  if (state.dutyStatus === 'checked_in') {
    return { ok: false, reason: 'already_checked_in', next: state };
  }
  if (state.dutyBusy) {
    return { ok: false, reason: 'busy', next: state };
  }
  if (!isSlideComplete(options.slideProgress)) {
    return { ok: false, reason: 'incomplete_slide', next: state };
  }

  const next: DemoDutySnapshot = {
    ...state,
    dutyStatus: 'checked_in',
    checkInTime: options.timeLabel,
    checkOutTime: null,
    dutyBusy: true,
  };
  return { ok: true, next };
}

export function checkOutDemoDuty(
  state: DemoDutySnapshot,
  options: { hasActiveDelivery: boolean; timeLabel: string },
): CheckOutResult {
  if (state.dutyStatus !== 'checked_in') {
    return { ok: false, reason: 'not_checked_in', next: state };
  }
  if (state.dutyBusy) {
    return { ok: false, reason: 'busy', next: state };
  }
  if (options.hasActiveDelivery) {
    return { ok: false, reason: 'active_delivery', next: state };
  }

  const next: DemoDutySnapshot = {
    ...state,
    dutyStatus: 'checked_out',
    checkOutTime: options.timeLabel,
    dutyBusy: true,
  };
  return { ok: true, next };
}

export function clearDutyBusy(state: DemoDutySnapshot): DemoDutySnapshot {
  if (!state.dutyBusy) return state;
  return { ...state, dutyBusy: false };
}

/** Logout / session end — never silently keep a verified shift. */
export function resetDutyOnSignOut(state: DemoDutySnapshot): DemoDutySnapshot {
  return {
    ...state,
    dutyStatus: 'checked_out',
    checkInTime: null,
    checkOutTime: null,
    dutyBusy: false,
  };
}

export function formatDutyDuration(checkInTime: string | null, nowLabel?: string): string {
  if (!checkInTime) return '—';
  if (nowLabel) return `Since ${checkInTime}`;
  return `Since ${checkInTime}`;
}
