import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import {
  REQUIRE_SETTLED_COD_BEFORE_CHECKOUT,
  SEED_COD_LEDGER_FOR_TESTING,
} from '@/constants/financePolicy';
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
} from '@/finance/codLedger';
import { createSeedCodLedger } from '@/finance/codLedgerSeed';

function createBootCodLedger(): CodLedgerSnapshot {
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
  recordCollection: (input: RecordCollectionInput) => ReturnType<typeof recordCodCollection>;
  recordDiscrepancy: (input: RecordDiscrepancyInput) => ReturnType<typeof recordCodDiscrepancy>;
  submitHandover: (
    collectionIds: string[],
    timeLabel?: string,
  ) => ReturnType<typeof submitCodHandover>;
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

  const submitHandover = useCallback((collectionIds: string[], timeLabel?: string) => {
    let result: ReturnType<typeof submitCodHandover> = {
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
  }, []);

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
      recordCollection,
      recordDiscrepancy,
      submitHandover,
      confirmCashier,
      finalizeSettlement,
      selectedTotalLabel,
      evaluateCheckout,
    }),
    [
      state,
      recordCollection,
      recordDiscrepancy,
      submitHandover,
      confirmCashier,
      finalizeSettlement,
      selectedTotalLabel,
      evaluateCheckout,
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
