/**
 * Map live finance/COD envelopes into UI shapes.
 * Only maps fields present — never invents balances or transactions.
 */

import type {
  CodCollectionRecord,
  CodCollectionStatus,
  CodDiscrepancyRecord,
  CodLedgerSnapshot,
  CodSettlementRecord,
  CodSettlementStatus,
} from '@/finance/codLedger';
import type { EarningsPeriodParam } from '@/api/auth/financeClient';
import type { EarningsSummary } from '@/finance/earnings';
import type { FinanceTransaction, FinanceTransactionCategory, FinanceTransactionStatus } from '@/finance/transactions';
import { formatPaise, type Paise } from '@/finance/money';

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function readString(source: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  }
  return null;
}

function readNumber(source: Record<string, unknown>, keys: string[]): number | null {
  for (const key of keys) {
    const value = source[key];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
    if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) {
      return Number(value);
    }
  }
  return null;
}

function extractArray(root: Record<string, unknown>, keys: string[]): unknown[] {
  for (const key of keys) {
    const value = root[key];
    if (Array.isArray(value)) return value;
    const nested = asRecord(value);
    if (nested) {
      for (const inner of keys) {
        if (Array.isArray(nested[inner])) return nested[inner] as unknown[];
      }
    }
  }
  return [];
}

function readPaise(source: Record<string, unknown>, keys: string[]): Paise | null {
  const n = readNumber(source, keys);
  if (n == null || !Number.isFinite(n)) return null;
  return Math.trunc(n) as Paise;
}

/** Apply server earnings summary fields onto a local summary for one period only. */
export function applyLiveEarningsSummary(
  base: EarningsSummary,
  body: unknown,
  period: EarningsPeriodParam,
): EarningsSummary {
  const root = asRecord(body);
  if (!root) return base;
  const summary =
    asRecord(root.summary) ??
    asRecord(root.Summary) ??
    asRecord(root.data) ??
    root;
  const earningsPaise = readPaise(summary, [
    'earningsPaise',
    'EarningsPaise',
    'earnings',
    'Earnings',
  ]);
  const deliveredCount = readNumber(summary, [
    'deliveredCount',
    'DeliveredCount',
    'completedDeliveryCount',
    'CompletedDeliveryCount',
  ]);
  const next = { ...base };
  if (earningsPaise != null) {
    if (period === 'today') {
      next.todayPaise = earningsPaise;
      next.todayLabel = formatPaise(earningsPaise);
    } else if (period === 'week') {
      next.weekPaise = earningsPaise;
      next.weekLabel = formatPaise(earningsPaise);
    } else {
      next.monthPaise = earningsPaise;
      next.monthLabel = formatPaise(earningsPaise);
    }
  }
  if (deliveredCount != null) {
    next.completedDeliveryCount = Math.max(0, Math.trunc(deliveredCount));
  }
  return next;
}

function mapCollectionStatus(raw: string | null): CodCollectionStatus | null {
  if (!raw) return null;
  const t = raw.toLowerCase();
  if (t.includes('settled') && !t.includes('pending')) return 'settled';
  if (t.includes('cashier')) return 'cashier_confirmed';
  if (t.includes('handover')) return 'handover_submitted';
  if (t.includes('pending')) return 'pending_settlement';
  if (t.includes('collect')) return 'collected';
  return null;
}

function mapSettlementStatus(raw: string | null): CodSettlementStatus | null {
  if (!raw) return null;
  const t = raw.toLowerCase();
  if (t.includes('settled')) return 'settled';
  if (t.includes('cashier')) return 'cashier_confirmed';
  if (t.includes('handover') || t.includes('submit')) return 'handover_submitted';
  return null;
}

function mapCollection(raw: unknown, now: number): CodCollectionRecord | null {
  const row = asRecord(raw);
  if (!row) return null;
  const id = readString(row, ['id', 'Id', 'collectionId', 'CollectionId']);
  const orderId = readString(row, ['orderId', 'OrderId', 'order_id']);
  const storeId = readString(row, ['storeId', 'StoreId']);
  const amountPaise = readPaise(row, ['amountPaise', 'AmountPaise', 'collectAmountPaise']);
  if (!id || !orderId || !storeId || amountPaise == null) return null;
  const status =
    mapCollectionStatus(readString(row, ['status', 'Status'])) ?? 'pending_settlement';
  const collectedAt =
    Date.parse(readString(row, ['collectedAt', 'CollectedAt']) ?? '') || now;
  return {
    id,
    orderId,
    storeId,
    storeName: readString(row, ['storeName', 'StoreName']) ?? storeId,
    amountPaise,
    driverEarningPaise: readPaise(row, ['driverEarningPaise', 'DriverEarningPaise']) ?? 0,
    collectedAt,
    collectedAtLabel:
      readString(row, ['collectedAtLabel', 'CollectedAtLabel']) ??
      new Date(collectedAt).toLocaleString('en-IN'),
    status,
    settlementId: readString(row, ['settlementId', 'SettlementId']),
  };
}

function mapSettlement(raw: unknown, now: number): CodSettlementRecord | null {
  const row = asRecord(raw);
  if (!row) return null;
  const id = readString(row, ['id', 'Id', 'settlementId', 'SettlementId']);
  const storeId = readString(row, ['storeId', 'StoreId']);
  const totalPaise = readPaise(row, ['totalPaise', 'TotalPaise', 'amountPaise']);
  if (!id || !storeId || totalPaise == null) return null;
  const collectionIdsRaw = row.collectionIds ?? row.CollectionIds;
  const collectionIds = Array.isArray(collectionIdsRaw)
    ? collectionIdsRaw.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    : [];
  const orderIdsRaw = row.orderIds ?? row.OrderIds;
  const orderIds = Array.isArray(orderIdsRaw)
    ? orderIdsRaw.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    : [];
  const submittedAt =
    Date.parse(readString(row, ['submittedAt', 'SubmittedAt']) ?? '') || now;
  return {
    id,
    storeId,
    storeName: readString(row, ['storeName', 'StoreName']) ?? storeId,
    collectionIds,
    orderIds,
    totalPaise,
    orderCount: readNumber(row, ['orderCount', 'OrderCount']) ?? collectionIds.length,
    submittedAt,
    submittedAtLabel:
      readString(row, ['submittedAtLabel', 'SubmittedAtLabel']) ??
      new Date(submittedAt).toLocaleString('en-IN'),
    status: mapSettlementStatus(readString(row, ['status', 'Status'])) ?? 'handover_submitted',
  };
}

function mapDiscrepancy(raw: unknown, now: number): CodDiscrepancyRecord | null {
  const row = asRecord(raw);
  if (!row) return null;
  const id = readString(row, ['id', 'Id', 'discrepancyId', 'DiscrepancyId']);
  const orderId = readString(row, ['orderId', 'OrderId']);
  const storeId = readString(row, ['storeId', 'StoreId']);
  const amountPaise = readPaise(row, ['amountPaise', 'AmountPaise']);
  if (!id || !orderId || !storeId || amountPaise == null) return null;
  const createdAt = Date.parse(readString(row, ['createdAt', 'CreatedAt']) ?? '') || now;
  return {
    id,
    orderId,
    storeId,
    storeName: readString(row, ['storeName', 'StoreName']) ?? storeId,
    amountPaise,
    reason: 'amount_mismatch',
    note: readString(row, ['note', 'Note', 'reason', 'Reason']) ?? '',
    createdAt,
    createdAtLabel:
      readString(row, ['createdAtLabel', 'CreatedAtLabel']) ??
      new Date(createdAt).toLocaleString('en-IN'),
    status: 'pending_reconciliation',
  };
}

/**
 * Merge mapped ledger arrays into a snapshot.
 * Missing arrays leave previous values (never invent empty zeros unless server sent []).
 */
export function mergeLiveCodLedger(
  prev: CodLedgerSnapshot,
  body: unknown,
  now = Date.now(),
): CodLedgerSnapshot {
  const root = asRecord(body);
  if (!root) return prev;
  const data = asRecord(root.ledger) ?? asRecord(root.Ledger) ?? asRecord(root.data) ?? root;

  const next: CodLedgerSnapshot = { ...prev };
  if (
    'collections' in data ||
    'Collections' in data ||
    (asRecord(data.ledger) && ('collections' in (asRecord(data.ledger) as object) || 'Collections' in (asRecord(data.ledger) as object)))
  ) {
    const list = extractArray(data, ['collections', 'Collections']);
    next.collections = list
      .map((row) => mapCollection(row, now))
      .filter((row): row is CodCollectionRecord => row != null);
  }
  if ('settlements' in data || 'Settlements' in data) {
    const list = extractArray(data, ['settlements', 'Settlements']);
    next.settlements = list
      .map((row) => mapSettlement(row, now))
      .filter((row): row is CodSettlementRecord => row != null);
  }
  if ('discrepancies' in data || 'Discrepancies' in data) {
    const list = extractArray(data, ['discrepancies', 'Discrepancies']);
    next.discrepancies = list
      .map((row) => mapDiscrepancy(row, now))
      .filter((row): row is CodDiscrepancyRecord => row != null);
  }
  return next;
}

function mapTxnCategory(raw: string | null): FinanceTransactionCategory | null {
  if (!raw) return null;
  const t = raw.toLowerCase();
  if (t.includes('earn') || t.includes('payout')) return 'delivery_earning';
  if (t.includes('handover')) return 'cod_handover';
  if (t.includes('settle')) return 'settlement';
  if (t.includes('discrep')) return 'discrepancy';
  if (t.includes('cod') || t.includes('collect')) return 'cod_collection';
  return null;
}

function mapTxnStatus(raw: string | null): FinanceTransactionStatus | null {
  if (!raw) return null;
  const t = raw.toLowerCase();
  if (t.includes('credit')) return 'credited';
  if (t.includes('cashier')) return 'cashier_confirmed';
  if (t.includes('handover') || t.includes('submit')) return 'handover_submitted';
  if (t.includes('settled')) return 'settled';
  if (t.includes('reconcil')) return 'pending_reconciliation';
  if (t.includes('pending')) return 'pending_settlement';
  if (t.includes('open')) return 'open';
  return null;
}

/** Map finance transactions list — skips rows missing id/amount. */
export function mapFinanceTransactions(body: unknown, now = Date.now()): FinanceTransaction[] {
  const root = asRecord(body);
  if (!root) return [];
  const list = extractArray(root, [
    'transactions',
    'Transactions',
    'items',
    'Items',
    'results',
    'Results',
    'data',
    'Data',
  ]);
  const out: FinanceTransaction[] = [];
  for (const raw of list) {
    const row = asRecord(raw);
    if (!row) continue;
    const id = readString(row, ['id', 'Id', 'transactionId', 'TransactionId']);
    const amountPaise = readPaise(row, ['amountPaise', 'AmountPaise', 'amount', 'Amount']);
    if (!id || amountPaise == null) continue;
    const category =
      mapTxnCategory(readString(row, ['category', 'Category', 'type', 'Type'])) ??
      'cod_collection';
    const status =
      mapTxnStatus(readString(row, ['status', 'Status'])) ?? 'pending_settlement';
    const occurredAt =
      Date.parse(readString(row, ['occurredAt', 'OccurredAt', 'createdAt', 'CreatedAt']) ?? '') ||
      now;
    const isDriverEarning = category === 'delivery_earning';
    out.push({
      id,
      category,
      status,
      amountPaise,
      amountLabel: formatPaise(amountPaise),
      isDriverEarning,
      occurredAt,
      occurredAtLabel:
        readString(row, ['occurredAtLabel', 'OccurredAtLabel']) ??
        new Date(occurredAt).toLocaleString('en-IN'),
      title: readString(row, ['title', 'Title']) ?? category,
      description: readString(row, ['description', 'Description']) ?? '',
      orderId: readString(row, ['orderId', 'OrderId']) ?? undefined,
      settlementId: readString(row, ['settlementId', 'SettlementId']) ?? undefined,
      storeName: readString(row, ['storeName', 'StoreName']) ?? undefined,
    });
  }
  return out;
}

/** Read next cursor from list envelopes when present. */
export function readNextCursor(body: unknown): string | null {
  const root = asRecord(body);
  if (!root) return null;
  return (
    readString(root, ['nextCursor', 'NextCursor', 'cursor', 'Cursor']) ??
    readString(asRecord(root.data) ?? {}, ['nextCursor', 'NextCursor', 'cursor', 'Cursor'])
  );
}
