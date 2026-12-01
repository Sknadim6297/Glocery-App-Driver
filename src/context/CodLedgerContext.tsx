import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { createCodSettlement, fetchCodLedger } from '@/api/auth/financeClient';
import { mergeLiveCodLedger, readNextCursor } from '@/api/auth/mapFinancePayloads';
import { createOrderIdempotencyKey } from '@/api/auth/ordersClient';
import { captureContractShape } from '@/api/auth/saveContractShape';
import { isLiveDriverAuthEnabled } from '@/api/mode';
import { addSessionTeardownListener } from '@/api/session/sessionTeardown';
import {
  REQUIRE_SETTLED_COD_BEFORE_CHECKOUT,
  SEED_COD_LEDGER_FOR_TESTING,
} from '@/constants/financePolicy';
import { useDemoDuty } from '@/context/DemoDutyContext';
import {
  confirmCashierSettlement,
  createInitialCodLedger,
  evaluateCodCheckoutGate,
  finalizeCodSettlement,
  formatCodAmount,
  getCashInHandPaise,
  getCashierConfirmedPaise,
  getHandoverSubmittedPaise,
  getOpenDiscrepancyPaise,
  getPendingCollections,
  getPendingSettlementPaise,
  getSettledAmountPaise,
  getTodaysCodCollectedPaise,
  getTotalCodCollectedPaise,
  hasOutstandingCodCash,
  recordCodCollection,
  recordCodDiscrepancy,
  selectedCollectionsTotalPaise,
  submitCodHandover,
  type CodCollectionRecord,
  type CodDiscrepancyRecord,
  type CodLedgerSnapshot,
  type CodSettlementRecord,
  type RecordCollectionInput,
  type RecordDiscrepancyInput,
  type SubmitHandoverResult,
} from '@/finance/codLedger';
import { createSeedCodLedger } from '@/finance/codLedgerSeed';

function createBootCodLedger(): CodLedgerSnapshot {
  // Live/auth-test must not present seeded COD as server balances.
  if (isLiveDriverAuthEnabled()) {
    return createInitialCodLedger(REQUIRE_SETTLED_COD_BEFORE_CHECKOUT);
  }
  if (SEED_COD_LEDGER_FOR_TESTING) {
    return createSeedCodLedger(REQUIRE_SETTLED_COD_BEFORE_CHECKOUT);
  }
  return createInitialCodLedger(REQUIRE_SETTLED_COD_BEFORE_CHECKOUT);
}

type CodLedgerContextValue = {
  collections: CodCollectionRecord[];
  settlements: CodSettlementRecord[];
  discrepancies: CodDiscrepancyRecord[];
  pendingCollections: CodCollectionRecord[];
  cashInHandLabel: string;
  totalCollectedLabel: string;
  pendingSettlementLabel: string;
  settledAmountLabel: string;
  openDiscrepancyLabel: string;
  todaysCodCollectedLabel: string;
  handoverSubmittedLabel: string;
  cashierConfirmedLabel: string;
  hasOutstandingCod: boolean;
  requireSettledCodBeforeCheckout: boolean;
  ledger: CodLedgerSnapshot;
  liveLedgerNote: string | null;
  recordCollection: (input: RecordCollectionInput) => ReturnType<typeof recordCodCollection>;
  recordDiscrepancy: (input: RecordDiscrepancyInput) => ReturnType<typeof recordCodDiscrepancy>;
  submitHandover: (
    collectionIds: string[],
    timeLabel?: string,
  ) => SubmitHandoverResult | Promise<SubmitHandoverResult>;
  /**
   * Internal/test-only cashier confirmation — not exposed as a production driver action
   * on the COD Settlement screen.
   */
  confirmCashier: (
    settlementId: string,
    timeLabel?: string,
  ) => ReturnType<typeof confirmCashierSettlement>;
  finalizeSettlement: (
    settlementId: string,
    timeLabel?: string,
  ) => ReturnType<typeof finalizeCodSettlement>;
  selectedTotalLabel: (collectionIds: string[]) => string;
  evaluateCheckout: (acknowledgePendingCod?: boolean) => ReturnType<
    typeof evaluateCodCheckoutGate
  >;
  refreshLedger: (query?: { limit?: number; cursor?: string }) => Promise<string | null>;
};

const CodLedgerContext = createContext<CodLedgerContextValue | null>(null);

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

export function CodLedgerProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<CodLedgerSnapshot>(() => createBootCodLedger());
  const [liveLedgerNote, setLiveLedgerNote] = useState<string | null>(null);
  const stateRef = useRef(state);
  const mutationInFlightRef = useRef(false);
  const { approvalStatus } = useDemoDuty();
  const liveAuth = isLiveDriverAuthEnabled();

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(
    () =>
      addSessionTeardownListener(() => {
        mutationInFlightRef.current = false;
        setLiveLedgerNote(null);
        // Never re-seed prior driver COD on logout — empty ledger only.
        setState(createInitialCodLedger(REQUIRE_SETTLED_COD_BEFORE_CHECKOUT));
      }),
    [],
  );

  const recordCollection = useCallback((input: RecordCollectionInput) => {
    let result: ReturnType<typeof recordCodCollection> = {
      ok: false,
      reason: 'invalid_amount',
      next: createInitialCodLedger(),
    };
    setState((prev) => {
      result = recordCodCollection(prev, input);
      return result.next;
    });
    return result;
  }, []);

  const recordDiscrepancy = useCallback((input: RecordDiscrepancyInput) => {
    let result: ReturnType<typeof recordCodDiscrepancy> = {
      ok: false,
      reason: 'invalid_amount',
      next: createInitialCodLedger(),
    };
    setState((prev) => {
      result = recordCodDiscrepancy(prev, input);
      return result.next;
    });
    return result;
  }, []);

  const applyLocalSubmitHandover = useCallback(
    (collectionIds: string[], timeLabel?: string): SubmitHandoverResult => {
      let result: SubmitHandoverResult = {
        ok: false,
        reason: 'empty_selection',
        next: createInitialCodLedger(),
      };
      setState((prev) => {
        result = submitCodHandover(prev, {
          collectionIds,
          submittedAtLabel: timeLabel ?? formatNowLabel(),
        });
        return result.next;
      });
      return result;
    },
    [],
  );

  const submitHandover = useCallback(
    async (collectionIds: string[], timeLabel?: string): Promise<SubmitHandoverResult> => {
      const snapshot = stateRef.current;
      if (mutationInFlightRef.current) {
        return {
          ok: false,
          reason: 'already_settling',
          next: snapshot,
          message: 'A settlement request is already in progress.',
        };
      }

      const callLive = liveAuth && approvalStatus === 'approved';
      if (!callLive) {
        return applyLocalSubmitHandover(collectionIds, timeLabel);
      }

      const preflight = submitCodHandover(snapshot, {
        collectionIds,
        submittedAtLabel: timeLabel ?? formatNowLabel(),
      });
      if (!preflight.ok) {
        return preflight;
      }

      const storeId = preflight.settlement.storeId;
      mutationInFlightRef.current = true;
      try {
        const live = await createCodSettlement({
          storeId,
          collectionIds,
          idempotencyKey: createOrderIdempotencyKey(`codset-${storeId}`),
        });
        captureContractShape({
          endpoint: 'POST /api/driver/v1/cod/settlements',
          httpStatus: live.status,
          success: live.ok,
          body: live.body,
          notes: ['live COD settlement create'],
        });
        if (!live.ok) {
          return {
            ok: false,
            reason: 'already_settling',
            next: stateRef.current,
            message: live.message ?? 'Settlement was rejected by the server.',
          };
        }
        return applyLocalSubmitHandover(collectionIds, timeLabel);
      } finally {
        mutationInFlightRef.current = false;
      }
    },
    [applyLocalSubmitHandover, approvalStatus, liveAuth],
  );

  const confirmCashier = useCallback((settlementId: string, timeLabel?: string) => {
    let result: ReturnType<typeof confirmCashierSettlement> = {
      ok: false,
      reason: 'missing',
      next: createInitialCodLedger(),
    };
    setState((prev) => {
      result = confirmCashierSettlement(prev, {
        settlementId,
        confirmedAtLabel: timeLabel ?? formatNowLabel(),
      });
      return result.next;
    });
    return result;
  }, []);

  const finalizeSettlement = useCallback((settlementId: string, timeLabel?: string) => {
    let result: ReturnType<typeof finalizeCodSettlement> = {
      ok: false,
      reason: 'missing',
      next: createInitialCodLedger(),
    };
    setState((prev) => {
      result = finalizeCodSettlement(prev, {
        settlementId,
        settledAtLabel: timeLabel ?? formatNowLabel(),
      });
      return result.next;
    });
    return result;
  }, []);

  const selectedTotalLabel = useCallback(
    (collectionIds: string[]) => formatCodAmount(selectedCollectionsTotalPaise(state, collectionIds)),
    [state],
  );

  const evaluateCheckout = useCallback(
    (acknowledgePendingCod = false) =>
      evaluateCodCheckoutGate(state, { acknowledgePendingCod }),
    [state],
  );

  const refreshLedger = useCallback(
    async (query?: { limit?: number; cursor?: string }): Promise<string | null> => {
      if (!(liveAuth && approvalStatus === 'approved')) {
        setLiveLedgerNote(null);
        return null;
      }
      const result = await fetchCodLedger(query);
      captureContractShape({
        endpoint: 'GET /api/driver/v1/cod/ledger',
        httpStatus: result.status,
        success: result.ok,
        body: result.body,
        notes: [
          'live COD ledger',
          query?.limit != null ? `limit=${query.limit}` : 'limit=omit',
          query?.cursor ? `cursor=${query.cursor}` : 'cursor=omit',
        ],
      });
      if (!result.ok) {
        setLiveLedgerNote(
          `COD ledger unavailable (${result.message ?? result.errorCode ?? result.status}).`,
        );
        return null;
      }
      setState((prev) => mergeLiveCodLedger(prev, result.body));
      setLiveLedgerNote('Live COD ledger loaded (mapped server fields only).');
      return readNextCursor(result.body);
    },
    [approvalStatus, liveAuth],
  );

  const value = useMemo<CodLedgerContextValue>(
    () => ({
      collections: state.collections,
      settlements: state.settlements,
      discrepancies: state.discrepancies,
      pendingCollections: getPendingCollections(state),
      cashInHandLabel: formatCodAmount(getCashInHandPaise(state)),
      totalCollectedLabel: formatCodAmount(getTotalCodCollectedPaise(state)),
      pendingSettlementLabel: formatCodAmount(getPendingSettlementPaise(state)),
      settledAmountLabel: formatCodAmount(getSettledAmountPaise(state)),
      openDiscrepancyLabel: formatCodAmount(getOpenDiscrepancyPaise(state)),
      todaysCodCollectedLabel: formatCodAmount(getTodaysCodCollectedPaise(state)),
      handoverSubmittedLabel: formatCodAmount(getHandoverSubmittedPaise(state)),
      cashierConfirmedLabel: formatCodAmount(getCashierConfirmedPaise(state)),
      hasOutstandingCod: hasOutstandingCodCash(state),
      requireSettledCodBeforeCheckout: state.requireSettledCodBeforeCheckout,
      ledger: state,
      liveLedgerNote,
      recordCollection,
      recordDiscrepancy,
      submitHandover,
      confirmCashier,
      finalizeSettlement,
      selectedTotalLabel,
      evaluateCheckout,
      refreshLedger,
    }),
    [
      state,
      liveLedgerNote,
      recordCollection,
      recordDiscrepancy,
      submitHandover,
      confirmCashier,
      finalizeSettlement,
      selectedTotalLabel,
      evaluateCheckout,
      refreshLedger,
    ],
  );

  return <CodLedgerContext.Provider value={value}>{children}</CodLedgerContext.Provider>;
}

export function useCodLedger() {
  const ctx = useContext(CodLedgerContext);
  if (!ctx) {
    throw new Error('useCodLedger must be used within CodLedgerProvider');
  }
  return ctx;
}
