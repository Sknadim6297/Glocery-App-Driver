import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type Context,
  type ReactNode,
} from 'react';

import type { ApprovalStatus, DemoAssignedStore, DutyStatus } from '@/constants/dutyDemo';
import {
  checkInDemoDuty,
  checkOutDemoDuty,
  clearDutyBusy,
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
  submitRegistration: () => void;
  simulateAdminApprovalPreview: () => void;
  simulateAdminRejectionPreview: () => void;
  simulateAdminSuspensionPreview: () => void;
  checkIn: (slideProgress: number, timeLabel?: string) => CheckInResult;
  checkOut: (
    hasActiveDelivery: boolean,
    timeLabel?: string,
    options?: {
      hasOutstandingCod?: boolean;
      requireSettledCodBeforeCheckout?: boolean;
      acknowledgePendingCod?: boolean;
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

  const submitRegistration = useCallback(() => {
    setState((prev) => submitDemoRegistration(prev));
  }, []);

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
    setState((prev) => {
      result = checkInDemoDuty(prev, {
        slideProgress,
        timeLabel: timeLabel ?? formatNowLabel(),
        checkedInAt,
      });
      return result.next;
    });
    return result;
  }, []);

  const checkOut = useCallback(
    (
      hasActiveDelivery: boolean,
      timeLabel?: string,
      options?: {
        hasOutstandingCod?: boolean;
        requireSettledCodBeforeCheckout?: boolean;
        acknowledgePendingCod?: boolean;
      },
    ): CheckOutResult => {
      let result: CheckOutResult = {
        ok: false,
        reason: 'not_checked_in',
        next: createInitialDemoDuty(),
      };
      const checkedOutAt = new Date().toISOString();
      setState((prev) => {
        result = checkOutDemoDuty(prev, {
          hasActiveDelivery,
          timeLabel: timeLabel ?? formatNowLabel(),
          checkedOutAt,
          hasOutstandingCod: options?.hasOutstandingCod,
          requireSettledCodBeforeCheckout: options?.requireSettledCodBeforeCheckout,
          acknowledgePendingCod: options?.acknowledgePendingCod,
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
      simulateAdminApprovalPreview,
      simulateAdminRejectionPreview,
      simulateAdminSuspensionPreview,
      checkIn,
      checkOut,
      releaseDutyBusy,
      resetDutySession,
    }),
    [
      state,
      submitRegistration,
      simulateAdminApprovalPreview,
      simulateAdminRejectionPreview,
      simulateAdminSuspensionPreview,
      checkIn,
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
