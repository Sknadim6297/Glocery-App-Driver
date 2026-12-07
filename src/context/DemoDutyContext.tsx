import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type Context,
  type ReactNode,
} from 'react';

import { isDriverOnboardingBypassEnabled } from '@/api/mode';
import { addSessionTeardownListener } from '@/api/session/sessionTeardown';
import type { ApprovalStatus, DemoAssignedStore, DutyStatus } from '@/constants/dutyDemo';
import {
  checkInDemoDuty,
  checkOutDemoDuty,
  clearDutyBusy,
  applyLiveDutyCheckedOut,
  createInitialDemoDuty,
  resetDutyOnSignOut,
  simulateAdminApproval,
  simulateAdminRejection,
  simulateAdminSuspension,
  submitDemoRegistration,
  type CheckInResult,
  type CheckOutResult,
  type DemoDutySnapshot,
} from '@/duty/demoDutyState';
import type { ShiftRecord } from '@/duty/shiftAttendance';

type DemoDutyContextValue = {
  approvalStatus: ApprovalStatus;
  dutyStatus: DutyStatus;
  assignedStore: DemoAssignedStore;
  checkInTime: string | null;
  checkOutTime: string | null;
  checkInAt: string | null;
  checkOutAt: string | null;
  shiftHistory: ShiftRecord[];
  dutyBusy: boolean;
  isCheckedIn: boolean;
  isApproved: boolean;
  /**
   * Demo-only local transition to pending_approval.
   * Live auth must call applyLiveProfileStatuses from GET /me instead.
   */
  submitRegistration: () => DemoDutySnapshot;
  /**
   * Apply confirmed mapped statuses from GET /me.
   * Backend values always win — never preserve a local pending over draft/unregistered.
   */
  applyLiveProfileStatuses: (input: {
    approvalStatus: ApprovalStatus | null;
    dutyStatus: DutyStatus | null;
  }) => void;
  simulateAdminApprovalPreview: () => void;
  simulateAdminRejectionPreview: () => void;
  simulateAdminSuspensionPreview: () => void;
  checkIn: (slideProgress: number, timeLabel?: string) => CheckInResult;
  /**
   * Mark on-duty after a confirmed live POST /duty/check-in Success.
   * Idempotent — safe when /me already shows checked_in; never reverts to checked_out.
   */
  markLiveCheckedIn: (timeLabel?: string) => void;
  markLiveCheckedOut: () => void;
  checkOut: (
    hasActiveDelivery: boolean,
    timeLabel?: string,
    options?: {
      hasOutstandingCod?: boolean;
      requireSettledCodBeforeCheckout?: boolean;
      acknowledgePendingCod?: boolean;
      recordLocalTimes?: boolean;
    },
  ) => CheckOutResult;
  releaseDutyBusy: () => void;
  resetDutySession: () => void;
};

/** Keep one Context identity across Fast Refresh so providers/consumers do not desync. */
const DUTY_CONTEXT_KEY = '__MayapurBazaarDriver_DemoDutyContext';
const dutyGlobalStore = globalThis as typeof globalThis & {
  [DUTY_CONTEXT_KEY]?: Context<DemoDutyContextValue | null>;
};
const DemoDutyContext =
  dutyGlobalStore[DUTY_CONTEXT_KEY] ?? createContext<DemoDutyContextValue | null>(null);
dutyGlobalStore[DUTY_CONTEXT_KEY] = DemoDutyContext;

function formatNowLabel(): string {
  try {
    return new Date().toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return 'Just now';
  }
}

export function DemoDutyProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DemoDutySnapshot>(() => createInitialDemoDuty());

  const submitRegistration = useCallback((): DemoDutySnapshot => {
    let next = createInitialDemoDuty();
    setState((prev) => {
      next = submitDemoRegistration(prev);
      return next;
    });
    return next;
  }, []);

  const applyLiveProfileStatuses = useCallback(
    (input: {
      approvalStatus: ApprovalStatus | null;
      dutyStatus: DutyStatus | null;
    }) => {
      setState((prev) => ({
        ...prev,
        approvalStatus: input.approvalStatus ?? prev.approvalStatus,
        dutyStatus: input.dutyStatus ?? prev.dutyStatus,
      }));
    },
    [],
  );

  const simulateAdminApprovalPreview = useCallback(() => {
    setState((prev) => simulateAdminApproval(prev));
  }, []);

  const simulateAdminRejectionPreview = useCallback(() => {
    setState((prev) => simulateAdminRejection(prev));
  }, []);

  const simulateAdminSuspensionPreview = useCallback(() => {
    setState((prev) => simulateAdminSuspension(prev));
  }, []);

  const checkIn = useCallback((slideProgress: number, timeLabel?: string): CheckInResult => {
    let result: CheckInResult = {
      ok: false,
      reason: 'not_approved',
      next: createInitialDemoDuty(),
    };
    const checkedInAt = new Date().toISOString();
    const allowUnapprovedUi = isDriverOnboardingBypassEnabled();
    setState((prev) => {
      result = checkInDemoDuty(prev, {
        slideProgress,
        timeLabel: timeLabel ?? formatNowLabel(),
        checkedInAt,
        allowUnapprovedUi,
      });
      return result.next;
    });
    return result;
  }, []);

  const markLiveCheckedIn = useCallback(() => {
    setState((prev) => ({
      ...prev,
      dutyStatus: 'checked_in',
      checkInTime: null,
      checkOutTime: null,
      checkInAt: null,
      checkOutAt: null,
      dutyBusy: false,
    }));
  }, []);

  const markLiveCheckedOut = useCallback(() => {
    setState((prev) => applyLiveDutyCheckedOut(prev));
  }, []);

  const checkOut = useCallback(
    (
      hasActiveDelivery: boolean,
      timeLabel?: string,
      options?: {
        hasOutstandingCod?: boolean;
        requireSettledCodBeforeCheckout?: boolean;
        acknowledgePendingCod?: boolean;
        recordLocalTimes?: boolean;
      },
    ): CheckOutResult => {
      let result: CheckOutResult = {
        ok: false,
        reason: 'not_checked_in',
        next: createInitialDemoDuty(),
      };
      const recordLocalTimes = options?.recordLocalTimes !== false;
      const checkedOutAt = recordLocalTimes ? new Date().toISOString() : undefined;
      setState((prev) => {
        result = checkOutDemoDuty(prev, {
          hasActiveDelivery,
          timeLabel: recordLocalTimes ? timeLabel ?? formatNowLabel() : '',
          checkedOutAt,
          hasOutstandingCod: options?.hasOutstandingCod,
          requireSettledCodBeforeCheckout: options?.requireSettledCodBeforeCheckout,
          acknowledgePendingCod: options?.acknowledgePendingCod,
          recordLocalTimes,
        });
        return result.next;
      });
      return result;
    },
    [],
  );

  const releaseDutyBusy = useCallback(() => {
    setState((prev) => clearDutyBusy(prev));
  }, []);

  const resetDutySession = useCallback(() => {
    setState((prev) => resetDutyOnSignOut(prev));
  }, []);

  useEffect(() => addSessionTeardownListener(() => {
    setState((prev) => resetDutyOnSignOut(prev));
  }), []);

  const value = useMemo<DemoDutyContextValue>(
    () => ({
      approvalStatus: state.approvalStatus,
      dutyStatus: state.dutyStatus,
      assignedStore: state.assignedStore,
      checkInTime: state.checkInTime,
      checkOutTime: state.checkOutTime,
      checkInAt: state.checkInAt,
      checkOutAt: state.checkOutAt,
      shiftHistory: state.shiftHistory,
      dutyBusy: state.dutyBusy,
      isCheckedIn: state.dutyStatus === 'checked_in',
      isApproved: state.approvalStatus === 'approved',
      submitRegistration,
      applyLiveProfileStatuses,
      simulateAdminApprovalPreview,
      simulateAdminRejectionPreview,
      simulateAdminSuspensionPreview,
      checkIn,
      markLiveCheckedIn,
      markLiveCheckedOut,
      checkOut,
      releaseDutyBusy,
      resetDutySession,
    }),
    [
      state,
      submitRegistration,
      applyLiveProfileStatuses,
      simulateAdminApprovalPreview,
      simulateAdminRejectionPreview,
      simulateAdminSuspensionPreview,
      checkIn,
      markLiveCheckedIn,
      markLiveCheckedOut,
      checkOut,
      releaseDutyBusy,
      resetDutySession,
    ],
  );

  return <DemoDutyContext.Provider value={value}>{children}</DemoDutyContext.Provider>;
}

export function useDemoDuty() {
  const ctx = useContext(DemoDutyContext);
  if (!ctx) {
    throw new Error('useDemoDuty must be used within DemoDutyProvider');
  }
  return ctx;
}
