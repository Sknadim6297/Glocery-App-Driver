/**
 * Finance transaction history built from existing delivery history + COD ledger.
 * Does not invent payouts, bank transfers, or fabricated references.
 */

import type { DemoHistoryEntry } from '@/constants/dashboardDemo';
import type {
  CodCollectionRecord,
  CodDiscrepancyRecord,
  CodLedgerSnapshot,
  CodSettlementRecord,
} from '@/finance/codLedger';
import { collectionStatusLabel, settlementStatusLabel } from '@/finance/codLedger';
import { formatPaise, type Paise } from '@/finance/money';
import { earningPaiseForEntry, getCreditedEarningEntries } from '@/finance/earnings';

export type FinanceTransactionCategory =
  | 'delivery_earning'
  | 'cod_collection'
  | 'cod_handover'
  | 'settlement'
  | 'discrepancy';

export type FinanceTransactionStatus =
  | 'credited'
  | 'pending_settlement'
  | 'handover_submitted'
  | 'cashier_confirmed'
  | 'settled'
  | 'open'
  | 'pending_reconciliation';

export type FinanceTransaction = {
  id: string;
  category: FinanceTransactionCategory;
  status: FinanceTransactionStatus;
  amountPaise: Paise;
  amountLabel: string;
  /** True when amount is driver income (not store COD cash). */
  isDriverEarning: boolean;
  occurredAt: number;
  occurredAtLabel: string;
  title: string;
  description: string;
  orderId?: string;
  settlementId?: string;
  storeName?: string;
};

export type TransactionCategoryFilter =
  | 'all'
  | 'earnings'
  | 'cod'
  | 'settlements'
  | 'discrepancies';
export type TransactionStatusFilter = 'all' | FinanceTransactionStatus;
export type TransactionDateFilter = 'all' | 'today' | 'week' | 'month';

export type TransactionFilters = {
  category: TransactionCategoryFilter;
  status: TransactionStatusFilter;
  date: TransactionDateFilter;
};

export const EMPTY_TRANSACTION_FILTERS: TransactionFilters = {
  category: 'all',
  status: 'all',
  date: 'all',
};

function startOfLocalDay(now: number): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function startOfLocalWeek(now: number): number {
  const d = new Date(startOfLocalDay(now));
  const day = d.getDay();
  const diff = day === 0 ? 6 : day - 1;
  d.setDate(d.getDate() - diff);
  return d.getTime();
}

function startOfLocalMonth(now: number): number {
  const d = new Date(now);
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function formatOccurredLabel(ms: number, fallback: string): string {
  if (!Number.isFinite(ms) || ms <= 0) return fallback;
  try {
    return new Date(ms).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return fallback;
  }
}

function earningFromHistory(entry: DemoHistoryEntry): FinanceTransaction {
  const amountPaise = earningPaiseForEntry(entry);
  const occurredAt = entry.completedAt ?? 0;
  return {
    id: `earn_${entry.id}`,
    category: 'delivery_earning',
    status: 'credited',
    amountPaise,
    amountLabel: formatPaise(amountPaise),
    isDriverEarning: true,
    occurredAt,
    occurredAtLabel: formatOccurredLabel(occurredAt, entry.time),
    title: 'Delivery earning',
    description: `Payout for completed order #${entry.id}`,
    orderId: entry.id,
  };
}

function fromCollection(item: CodCollectionRecord): FinanceTransaction {
  return {
    id: item.id,
    category: 'cod_collection',
    status: item.status === 'collected' ? 'pending_settlement' : item.status,
    amountPaise: item.amountPaise,
    amountLabel: formatPaise(item.amountPaise),
    isDriverEarning: false,
    occurredAt: item.collectedAt,
    occurredAtLabel: formatOccurredLabel(item.collectedAt, item.collectedAtLabel),
    title: 'COD collection',
    description: `Customer cash collected for #${item.orderId} · ${collectionStatusLabel(item.status)}`,
    orderId: item.orderId,
    settlementId: item.settlementId ?? undefined,
    storeName: item.storeName,
  };
}

function fromSettlement(item: CodSettlementRecord): FinanceTransaction {
  const isSettled = item.status === 'settled';
  const category: FinanceTransactionCategory =
    item.status === 'handover_submitted' ? 'cod_handover' : 'settlement';
  const when =
    item.settledAt ?? item.confirmedAt ?? item.submittedAt;
  const whenLabel =
    item.settledAtLabel ?? item.confirmedAtLabel ?? item.submittedAtLabel;
  return {
    id: item.id,
    category,
    status: item.status,
    amountPaise: item.totalPaise,
    amountLabel: formatPaise(item.totalPaise),
    isDriverEarning: false,
    occurredAt: when,
    occurredAtLabel: formatOccurredLabel(when, whenLabel),
    title: isSettled ? 'COD settlement' : 'COD handover',
    description: `${item.orderCount} order(s) · ${item.storeName} · ${settlementStatusLabel(item.status)}`,
    settlementId: item.id,
    storeName: item.storeName,
  };
}

function fromDiscrepancy(item: CodDiscrepancyRecord): FinanceTransaction {
  return {
    id: item.id,
    category: 'discrepancy',
    status: item.status === 'open' ? 'open' : 'pending_reconciliation',
    amountPaise: item.amountPaise,
    amountLabel: formatPaise(item.amountPaise),
    isDriverEarning: false,
    occurredAt: item.createdAt,
    occurredAtLabel: formatOccurredLabel(item.createdAt, item.createdAtLabel),
    title: 'Cash discrepancy',
    description: item.note || `Reconciliation for #${item.orderId}`,
    orderId: item.orderId,
    storeName: item.storeName,
  };
}

/**
 * Build idempotent transaction list from actual recorded events only.
 * One row per earning order, collection, settlement batch, and discrepancy.
 */
export function buildFinanceTransactions(input: {
  history: readonly DemoHistoryEntry[];
  ledger: CodLedgerSnapshot;
}): FinanceTransaction[] {
  const earnings = getCreditedEarningEntries(input.history).map(earningFromHistory);
  const collections = input.ledger.collections.map(fromCollection);
  const settlements = input.ledger.settlements.map(fromSettlement);
  const discrepancies = input.ledger.discrepancies.map(fromDiscrepancy);

  const byId = new Map<string, FinanceTransaction>();
  for (const row of [...earnings, ...collections, ...settlements, ...discrepancies]) {
    if (!byId.has(row.id)) byId.set(row.id, row);
  }

  return Array.from(byId.values()).sort((a, b) => {
    if (b.occurredAt !== a.occurredAt) return b.occurredAt - a.occurredAt;
    return a.id.localeCompare(b.id);
  });
}

export function categoryLabel(category: FinanceTransactionCategory): string {
  switch (category) {
    case 'delivery_earning':
      return 'Delivery Earning';
    case 'cod_collection':
      return 'COD Collection';
    case 'cod_handover':
      return 'COD Handover';
    case 'settlement':
      return 'Settlement';
    case 'discrepancy':
      return 'Discrepancy';
  }
}

export function statusLabel(status: FinanceTransactionStatus): string {
  switch (status) {
    case 'credited':
      return 'Credited';
    case 'pending_settlement':
      return 'Pending Settlement';
    case 'handover_submitted':
      return 'Handover Submitted';
    case 'cashier_confirmed':
      return 'Cashier Confirmed';
    case 'settled':
      return 'Settled';
    case 'open':
      return 'Open';
    case 'pending_reconciliation':
      return 'Pending Reconciliation';
  }
}

function matchesCategory(
  row: FinanceTransaction,
  filter: TransactionCategoryFilter,
): boolean {
  if (filter === 'all') return true;
  if (filter === 'earnings') return row.category === 'delivery_earning';
  if (filter === 'cod') {
    return row.category === 'cod_collection' || row.category === 'cod_handover';
  }
  if (filter === 'settlements') {
    return row.category === 'settlement' || row.category === 'cod_handover';
  }
  return row.category === 'discrepancy';
}

function matchesDate(
  row: FinanceTransaction,
  filter: TransactionDateFilter,
  now: number,
): boolean {
  if (filter === 'all') return true;
  if (row.occurredAt <= 0) return false;
  if (filter === 'today') return row.occurredAt >= startOfLocalDay(now);
  if (filter === 'week') return row.occurredAt >= startOfLocalWeek(now);
  return row.occurredAt >= startOfLocalMonth(now);
}

export function filterFinanceTransactions(
  rows: readonly FinanceTransaction[],
  filters: TransactionFilters,
  now = Date.now(),
): FinanceTransaction[] {
  return rows.filter(
    (row) =>
      matchesCategory(row, filters.category) &&
      (filters.status === 'all' || row.status === filters.status) &&
      matchesDate(row, filters.date, now),
  );
}

export function hasActiveTransactionFilters(filters: TransactionFilters): boolean {
  return (
    filters.category !== 'all' || filters.status !== 'all' || filters.date !== 'all'
  );
}
