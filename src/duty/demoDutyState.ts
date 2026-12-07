import {
  CHECK_IN_SLIDE_THRESHOLD,
  DEMO_ASSIGNED_STORE,
  type ApprovalStatus,
  type DemoAssignedStore,
  type DutyStatus,
} from '@/constants/dutyDemo';
import {
  appendCompletedShift,
  type ShiftRecord,
} from '@/duty/shiftAttendance';

export type DemoDutySnapshot = {
  approvalStatus: ApprovalStatus;
  dutyStatus: DutyStatus;
  assignedStore: DemoAssignedStore;
  /** Display label for UI (device-local time string). */
  checkInTime: string | null;
  checkOutTime: string | null;
  /** ISO timestamp for duration / attendance math. */
  checkInAt: string | null;
  checkOutAt: string | null;
  /** Completed shifts only — never invented. */
  shiftHistory: ShiftRecord[];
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
      reason:
        | 'not_checked_in'
        | 'busy'
        | 'active_delivery'
        | 'cod_settlement_required'
        | 'cod_ack_required';
      next: DemoDutySnapshot;
      message?: string;
    };

export function createInitialDemoDuty(): DemoDutySnapshot {
  return {
    approvalStatus: 'unregistered',
    dutyStatus: 'checked_out',
    assignedStore: { ...DEMO_ASSIGNED_STORE },
    checkInTime: null,
    checkOutTime: null,
    checkInAt: null,
    checkOutAt: null,
    shiftHistory: [],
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
    checkInAt: null,
    checkOutAt: null,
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
    checkInAt: null,
    checkOutAt: null,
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
    checkInAt: null,
    checkOutAt: null,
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
    checkInAt: null,
    checkOutAt: null,
    dutyBusy: false,
  };
}

export function checkInDemoDuty(
  state: DemoDutySnapshot,
  options: {
    slideProgress: number;
    timeLabel: string;
    checkedInAt?: string;
    /** Dev onboarding bypass — local UI duty only; does not claim backend approval. */
    allowUnapprovedUi?: boolean;
  },
): CheckInResult {
  if (!options.allowUnapprovedUi && !canCheckIn(state.approvalStatus)) {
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
    checkInAt: options.checkedInAt ?? new Date().toISOString(),
    checkOutAt: null,
    dutyBusy: true,
  };
  return { ok: true, next };
}

export function checkOutDemoDuty(
  state: DemoDutySnapshot,
  options: {
    hasActiveDelivery: boolean;
    timeLabel: string;
    checkedOutAt?: string;
    /** Outstanding COD cash still with the driver. */
    hasOutstandingCod?: boolean;
    /** Strict store policy — settle COD before checkout. */
    requireSettledCodBeforeCheckout?: boolean;
    /** Soft policy acknowledgment that pending COD remains. */
    acknowledgePendingCod?: boolean;
    /** Live checkout has no verified server timestamp; omit local attendance fields. */
    recordLocalTimes?: boolean;
  },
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
  if (options.hasOutstandingCod) {
    if (options.requireSettledCodBeforeCheckout) {
      return {
        ok: false,
        reason: 'cod_settlement_required',
        next: state,
        message: 'Settle pending COD cash with the store before checking out.',
      };
    }
    if (!options.acknowledgePendingCod) {
      return {
        ok: false,
        reason: 'cod_ack_required',
        next: state,
        message:
          'You still hold unsettled COD cash. Acknowledge the pending obligation to check out.',
      };
    }
  }

  const recordLocalTimes = options.recordLocalTimes !== false;
  const checkOutAt = recordLocalTimes
    ? options.checkedOutAt ?? new Date().toISOString()
    : null;
  const checkInAt = recordLocalTimes ? state.checkInAt : null;
  let shiftHistory = state.shiftHistory;

  if (checkInAt && checkOutAt) {
    shiftHistory = appendCompletedShift(state.shiftHistory, {
      storeId: state.assignedStore.id,
      storeName: state.assignedStore.name,
      checkInAt,
      checkOutAt,
    });
  }

  const next: DemoDutySnapshot = {
    ...state,
    dutyStatus: 'checked_out',
    checkOutTime: recordLocalTimes ? options.timeLabel : null,
    checkOutAt,
    shiftHistory,
    dutyBusy: true,
  };
  return { ok: true, next };
}

export function clearDutyBusy(state: DemoDutySnapshot): DemoDutySnapshot {
  if (!state.dutyBusy) return state;
  return { ...state, dutyBusy: false };
}

export function applyLiveDutyCheckedOut(state: DemoDutySnapshot): DemoDutySnapshot {
  return {
    ...state,
    dutyStatus: 'checked_out',
    checkInTime: null,
    checkOutTime: null,
    checkInAt: null,
    checkOutAt: null,
    dutyBusy: false,
  };
}

/**
 * Logout / session end — full local duty wipe so the next login cannot see
 * the previous driver's approval, store, or shift history.
 */
export function resetDutyOnSignOut(_state: DemoDutySnapshot): DemoDutySnapshot {
  return createInitialDemoDuty();
}

export function formatDutyDuration(checkInTime: string | null, nowLabel?: string): string {
  if (!checkInTime) return '—';
  if (nowLabel) return `Since ${checkInTime}`;
  return `Since ${checkInTime}`;
}
