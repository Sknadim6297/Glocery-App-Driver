/**
 * COD cash ledger — frontend local state only.
 *
 * Keeps customer COD collection separate from driver delivery earnings.
 * Not production settlement; no server cashier verification.
 *
 * --- Future backend contract ---
 * - Server records COD collection only after verified delivery + OTP + cash confirm
 * - Store cashier confirmation via store app / QR / sealed bag ID
 * - Settlement batches with idempotency keys and audit logs
 * - Discrepancy / reconciliation workflows owned by finance ops
 * - Checkout policy enforced server-side for unsettled cash
 */

import { formatPaise, isValidPositivePaise, parseInrToPaise, sumPaise, type Paise } from '@/finance/money';

export type CodCollectionStatus =
  | 'collected'
  | 'pending_settlement'
  | 'handover_submitted'
  | 'cashier_confirmed'
  | 'settled';

export type CodSettlementStatus = 'handover_submitted' | 'cashier_confirmed' | 'settled';

export type CodDiscrepancyStatus = 'open' | 'pending_reconciliation';

export type CodCollectionRecord = {
  id: string;
  orderId: string;
  storeId: string;
  storeName: string;
  /** Customer COD cash collected — owed to the store. */
  amountPaise: Paise;
  /** Driver delivery earning for the same order — never mixed into COD totals. */
  driverEarningPaise: Paise;
  collectedAt: number;
  collectedAtLabel: string;
  status: CodCollectionStatus;
  settlementId: string | null;
};

export type CodSettlementRecord = {
  id: string;
  storeId: string;
  storeName: string;
  collectionIds: string[];
  orderIds: string[];
  totalPaise: Paise;
  orderCount: number;
  submittedAt: number;
  submittedAtLabel: string;
  status: CodSettlementStatus;
  confirmedAt?: number;
  confirmedAtLabel?: string;
  settledAt?: number;
  settledAtLabel?: string;
};

export type CodDiscrepancyRecord = {
  id: string;
  orderId: string;
  storeId: string;
  storeName: string;
  amountPaise: Paise;
  reason: 'cash_before_failed_delivery' | 'amount_mismatch';
  note: string;
  createdAt: number;
  createdAtLabel: string;
  status: CodDiscrepancyStatus;
};

export type CodLedgerSnapshot = {
  collections: CodCollectionRecord[];
  settlements: CodSettlementRecord[];
  discrepancies: CodDiscrepancyRecord[];
  /**
   * Store-duty policy: when true, checkout requires all COD pending amounts settled.
   * When false, checkout may proceed with explicit acknowledgment of pending cash.
   */
  requireSettledCodBeforeCheckout: boolean;
};

export type RecordCollectionInput = {
  orderId: string;
  storeId: string;
  storeName: string;
  collectAmountLabel: string;
  driverEarningLabel?: string;
  collectedAtLabel: string;
  now?: number;
};

export type RecordDiscrepancyInput = {
  orderId: string;
  storeId: string;
  storeName: string;
  amountLabel: string;
  reason: CodDiscrepancyRecord['reason'];
  note: string;
  createdAtLabel: string;
  now?: number;
};

export function createInitialCodLedger(
  requireSettledCodBeforeCheckout = false,
): CodLedgerSnapshot {
  return {
    collections: [],
    settlements: [],
    discrepancies: [],
    requireSettledCodBeforeCheckout,
  };
}

export function collectionIdForOrder(orderId: string): string {
  return `codcol_${orderId}`;
}

export function discrepancyIdForOrder(orderId: string, reason: string): string {
  return `coddisc_${orderId}_${reason}`;
}

export function getPendingCollections(state: CodLedgerSnapshot): CodCollectionRecord[] {
  return state.collections.filter(
    (item) => item.status === 'collected' || item.status === 'pending_settlement',
  );
}

export function getCashInHandPaise(state: CodLedgerSnapshot): Paise {
  return sumPaise(
    state.collections
      .filter(
        (item) =>
          item.status === 'collected' ||
          item.status === 'pending_settlement' ||
          item.status === 'handover_submitted' ||
          item.status === 'cashier_confirmed',
      )
      .map((item) => item.amountPaise),
  );
}

export function getTotalCodCollectedPaise(state: CodLedgerSnapshot): Paise {
  return sumPaise(state.collections.map((item) => item.amountPaise));
}

export function getPendingSettlementPaise(state: CodLedgerSnapshot): Paise {
  return sumPaise(getPendingCollections(state).map((item) => item.amountPaise));
}

export function getSettledAmountPaise(state: CodLedgerSnapshot): Paise {
  return sumPaise(
    state.collections.filter((item) => item.status === 'settled').map((item) => item.amountPaise),
  );
}

export function getHandoverSubmittedPaise(state: CodLedgerSnapshot): Paise {
  return sumPaise(
    state.collections
      .filter((item) => item.status === 'handover_submitted')
      .map((item) => item.amountPaise),
  );
}

export function getCashierConfirmedPaise(state: CodLedgerSnapshot): Paise {
  return sumPaise(
    state.collections
      .filter((item) => item.status === 'cashier_confirmed')
      .map((item) => item.amountPaise),
  );
}

/** Today's COD collection from ledger timestamps (local calendar day). */
export function getTodaysCodCollectedPaise(state: CodLedgerSnapshot, now = Date.now()): Paise {
  const start = startOfLocalDay(now);
  const end = start + 24 * 60 * 60 * 1000;
  return sumPaise(
    state.collections
      .filter((item) => item.collectedAt >= start && item.collectedAt < end)
      .map((item) => item.amountPaise),
  );
}

function startOfLocalDay(now: number): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function getOpenDiscrepancyPaise(state: CodLedgerSnapshot): Paise {
  return sumPaise(
    state.discrepancies
      .filter((item) => item.status !== undefined)
      .map((item) => item.amountPaise),
  );
}

/** Outstanding cash still with the driver (not yet settled with the store). */
export function hasOutstandingCodCash(state: CodLedgerSnapshot): boolean {
  return state.collections.some(
    (c) =>
      c.status === 'collected' ||
      c.status === 'pending_settlement' ||
      c.status === 'handover_submitted' ||
      c.status === 'cashier_confirmed',
  );
}

export function hasUnresolvedCodObligation(state: CodLedgerSnapshot): boolean {
  return hasOutstandingCodCash(state);
}

export type RecordCollectionResult =
  | { ok: true; next: CodLedgerSnapshot; record: CodCollectionRecord }
  | {
      ok: false;
      reason: 'not_cod_amount' | 'duplicate' | 'invalid_amount';
      next: CodLedgerSnapshot;
    };

export function recordCodCollection(
  state: CodLedgerSnapshot,
  input: RecordCollectionInput,
): RecordCollectionResult {
  const amountPaise = parseInrToPaise(input.collectAmountLabel);
  if (!isValidPositivePaise(amountPaise)) {
    return { ok: false, reason: 'invalid_amount', next: state };
  }
  const id = collectionIdForOrder(input.orderId);
  if (state.collections.some((item) => item.id === id || item.orderId === input.orderId)) {
    return { ok: false, reason: 'duplicate', next: state };
  }

  const driverEarningPaise = parseInrToPaise(input.driverEarningLabel) ?? 0;
  const now = input.now ?? Date.now();
  const record: CodCollectionRecord = {
    id,
    orderId: input.orderId,
    storeId: input.storeId,
    storeName: input.storeName,
    amountPaise,
    driverEarningPaise: Math.max(0, driverEarningPaise),
    collectedAt: now,
    collectedAtLabel: input.collectedAtLabel,
    status: 'pending_settlement',
    settlementId: null,
  };

  return {
    ok: true,
    record,
    next: {
      ...state,
      collections: [record, ...state.collections],
    },
  };
}

export type RecordDiscrepancyResult =
  | { ok: true; next: CodLedgerSnapshot; record: CodDiscrepancyRecord }
  | { ok: false; reason: 'invalid_amount' | 'duplicate'; next: CodLedgerSnapshot };

export function recordCodDiscrepancy(
  state: CodLedgerSnapshot,
  input: RecordDiscrepancyInput,
): RecordDiscrepancyResult {
  const amountPaise = parseInrToPaise(input.amountLabel);
  if (!isValidPositivePaise(amountPaise)) {
    return { ok: false, reason: 'invalid_amount', next: state };
  }
  const id = discrepancyIdForOrder(input.orderId, input.reason);
  if (state.discrepancies.some((item) => item.id === id)) {
    return { ok: false, reason: 'duplicate', next: state };
  }
  const now = input.now ?? Date.now();
  const record: CodDiscrepancyRecord = {
    id,
    orderId: input.orderId,
    storeId: input.storeId,
    storeName: input.storeName,
    amountPaise,
    reason: input.reason,
    note: input.note.trim(),
    createdAt: now,
    createdAtLabel: input.createdAtLabel,
    status: 'pending_reconciliation',
  };
  return {
    ok: true,
    record,
    next: { ...state, discrepancies: [record, ...state.discrepancies] },
  };
}

export type SubmitHandoverResult =
  | { ok: true; next: CodLedgerSnapshot; settlement: CodSettlementRecord }
  | {
      ok: false;
      reason:
        | 'empty_selection'
        | 'invalid_selection'
        | 'mixed_stores'
        | 'already_settling'
        | 'duplicate_active';
      next: CodLedgerSnapshot;
      message?: string;
    };

export function submitCodHandover(
  state: CodLedgerSnapshot,
  input: {
    collectionIds: string[];
    submittedAtLabel: string;
    now?: number;
  },
): SubmitHandoverResult {
  if (input.collectionIds.length === 0) {
    return { ok: false, reason: 'empty_selection', next: state };
  }

  const selected: CodCollectionRecord[] = [];
  for (const id of input.collectionIds) {
    const row = state.collections.find((item) => item.id === id);
    if (!row || (row.status !== 'collected' && row.status !== 'pending_settlement')) {
      return { ok: false, reason: 'invalid_selection', next: state };
    }
    selected.push(row);
  }

  const storeId = selected[0]!.storeId;
  if (selected.some((item) => item.storeId !== storeId)) {
    return {
      ok: false,
      reason: 'mixed_stores',
      next: state,
      message: 'Select orders from one store only.',
    };
  }

  if (
    state.settlements.some(
      (s) => s.status === 'handover_submitted' || s.status === 'cashier_confirmed',
    )
  ) {
    return {
      ok: false,
      reason: 'already_settling',
      next: state,
      message: 'A handover is already awaiting cashier confirmation.',
    };
  }

  const now = input.now ?? Date.now();
  const settlementId = `codset_${now}_${selected[0]!.orderId}`;
  if (state.settlements.some((s) => s.id === settlementId)) {
    return { ok: false, reason: 'duplicate_active', next: state };
  }

  const totalPaise = sumPaise(selected.map((item) => item.amountPaise));
  const settlement: CodSettlementRecord = {
    id: settlementId,
    storeId,
    storeName: selected[0]!.storeName,
    collectionIds: selected.map((item) => item.id),
    orderIds: selected.map((item) => item.orderId),
    totalPaise,
    orderCount: selected.length,
    submittedAt: now,
    submittedAtLabel: input.submittedAtLabel,
    status: 'handover_submitted',
  };

  const selectedSet = new Set(input.collectionIds);
  const collections = state.collections.map((item) =>
    selectedSet.has(item.id)
      ? { ...item, status: 'handover_submitted' as const, settlementId }
      : item,
  );

  return {
    ok: true,
    settlement,
    next: {
      ...state,
      collections,
      settlements: [settlement, ...state.settlements],
    },
  };
}

/**
 * Internal / test-only cashier confirmation — not a driver production action.
 * Advances handover_submitted → cashier_confirmed.
 */
export function confirmCashierSettlement(
  state: CodLedgerSnapshot,
  input: { settlementId: string; confirmedAtLabel: string; now?: number },
):
  | { ok: true; next: CodLedgerSnapshot; settlement: CodSettlementRecord }
  | { ok: false; reason: 'missing' | 'wrong_status'; next: CodLedgerSnapshot } {
  const settlement = state.settlements.find((item) => item.id === input.settlementId);
  if (!settlement) return { ok: false, reason: 'missing', next: state };
  if (settlement.status !== 'handover_submitted') {
    return { ok: false, reason: 'wrong_status', next: state };
  }
  const now = input.now ?? Date.now();
  const updated: CodSettlementRecord = {
    ...settlement,
    status: 'cashier_confirmed',
    confirmedAt: now,
    confirmedAtLabel: input.confirmedAtLabel,
  };
  const idSet = new Set(settlement.collectionIds);
  return {
    ok: true,
    settlement: updated,
    next: {
      ...state,
      settlements: state.settlements.map((item) =>
        item.id === settlement.id ? updated : item,
      ),
      collections: state.collections.map((item) =>
        idSet.has(item.id) ? { ...item, status: 'cashier_confirmed' as const } : item,
      ),
    },
  };
}

/** Finalize local settlement after cashier confirmation. */
export function finalizeCodSettlement(
  state: CodLedgerSnapshot,
  input: { settlementId: string; settledAtLabel: string; now?: number },
):
  | { ok: true; next: CodLedgerSnapshot; settlement: CodSettlementRecord }
  | { ok: false; reason: 'missing' | 'wrong_status'; next: CodLedgerSnapshot } {
  const settlement = state.settlements.find((item) => item.id === input.settlementId);
  if (!settlement) return { ok: false, reason: 'missing', next: state };
  if (settlement.status !== 'cashier_confirmed') {
    return { ok: false, reason: 'wrong_status', next: state };
  }
  const now = input.now ?? Date.now();
  const updated: CodSettlementRecord = {
    ...settlement,
    status: 'settled',
    settledAt: now,
    settledAtLabel: input.settledAtLabel,
  };
  const idSet = new Set(settlement.collectionIds);
  return {
    ok: true,
    settlement: updated,
    next: {
      ...state,
      settlements: state.settlements.map((item) =>
        item.id === settlement.id ? updated : item,
      ),
      collections: state.collections.map((item) =>
        idSet.has(item.id) ? { ...item, status: 'settled' as const } : item,
      ),
    },
  };
}

export function selectedCollectionsTotalPaise(
  state: CodLedgerSnapshot,
  collectionIds: string[],
): Paise {
  const idSet = new Set(collectionIds);
  return sumPaise(
    state.collections.filter((item) => idSet.has(item.id)).map((item) => item.amountPaise),
  );
}

export function formatCodAmount(paise: Paise): string {
  return formatPaise(paise);
}

export function collectionStatusLabel(status: CodCollectionStatus): string {
  switch (status) {
    case 'collected':
      return 'Collected';
    case 'pending_settlement':
      return 'Pending Settlement';
    case 'handover_submitted':
      return 'Handover Submitted';
    case 'cashier_confirmed':
      return 'Cashier Confirmed';
    case 'settled':
      return 'Settled';
  }
}

export function settlementStatusLabel(status: CodSettlementStatus): string {
  switch (status) {
    case 'handover_submitted':
      return 'Handover Submitted';
    case 'cashier_confirmed':
      return 'Cashier Confirmed';
    case 'settled':
      return 'Settled';
  }
}

/**
 * Checkout gate for unresolved COD.
 * Active delivery / return blocking remains in duty state separately.
 */
export function evaluateCodCheckoutGate(
  state: CodLedgerSnapshot,
  options: { acknowledgePendingCod?: boolean },
):
  | { ok: true }
  | {
      ok: false;
      reason: 'cod_settlement_required' | 'cod_ack_required';
      message: string;
    } {
  if (!hasOutstandingCodCash(state)) return { ok: true };

  if (state.requireSettledCodBeforeCheckout) {
    return {
      ok: false,
      reason: 'cod_settlement_required',
      message: 'Settle pending COD cash with the store before checking out.',
    };
  }

  if (!options.acknowledgePendingCod) {
    return {
      ok: false,
      reason: 'cod_ack_required',
      message:
        'You still hold unsettled COD cash. Acknowledge the pending obligation to check out.',
    };
  }

  return { ok: true };
}
