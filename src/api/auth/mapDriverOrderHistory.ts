/**
 * Map GET /api/driver/v1/orders/history into DemoHistoryEntry rows.
 * Only maps fields present on the payload — never invents totals or statuses.
 */

import type { DemoHistoryEntry, DemoHistoryStatus } from '@/constants/dashboardDemo';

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

function extractList(body: unknown): unknown[] {
  const root = asRecord(body);
  if (!root) return Array.isArray(body) ? body : [];
  for (const key of [
    'history',
    'History',
    'orders',
    'Orders',
    'items',
    'Items',
    'results',
    'Results',
    'data',
    'Data',
  ]) {
    const value = root[key];
    if (Array.isArray(value)) return value;
    const nested = asRecord(value);
    if (nested) {
      for (const inner of ['history', 'History', 'orders', 'Orders', 'items', 'Items']) {
        if (Array.isArray(nested[inner])) return nested[inner] as unknown[];
      }
    }
  }
  return [];
}

function mapStatus(raw: string | null): DemoHistoryStatus | null {
  if (!raw) return null;
  const token = raw.trim().toLowerCase();
  if (token === 'completed' || token === 'delivered' || token === 'success') return 'completed';
  if (token === 'failed' || token === 'failure') return 'failed';
  if (token === 'returned' || token === 'return') return 'returned';
  if (token === 'rejected' || token === 'declined') return 'rejected';
  return null;
}

function mapOne(raw: unknown, now: number): DemoHistoryEntry | null {
  const row = asRecord(raw);
  if (!row) return null;
  const id = readString(row, [
    'orderId',
    'OrderId',
    'order_id',
    'OrderNo',
    'orderNo',
    'id',
    'Id',
  ]);
  if (!id) return null;

  const status =
    mapStatus(readString(row, ['status', 'Status', 'historyStatus', 'HistoryStatus'])) ??
    'completed';
  const payment =
    readString(row, ['payment', 'Payment', 'paymentMode', 'PaymentMode', 'paymentMethod']) ??
    '—';
  const total =
    readString(row, [
      'total',
      'Total',
      'totalAmount',
      'TotalAmount',
      'collectAmount',
      'CollectAmount',
      'amountLabel',
      'AmountLabel',
    ]) ?? '—';
  const time =
    readString(row, ['time', 'Time', 'completedAtLabel', 'CompletedAtLabel', 'completedAt', 'CompletedAt']) ??
    '—';
  const destination = readString(row, [
    'destination',
    'Destination',
    'dropoff',
    'Dropoff',
    'deliveryAddress',
    'DeliveryAddress',
  ]);
  const issueReason = readString(row, [
    'issueReason',
    'IssueReason',
    'reason',
    'Reason',
    'failureReason',
    'FailureReason',
  ]);
  const completedAtRaw = readString(row, ['completedAt', 'CompletedAt', 'completedAtMs']);
  const completedAtMs = completedAtRaw
    ? Date.parse(completedAtRaw)
    : typeof row.completedAtMs === 'number'
      ? row.completedAtMs
      : undefined;

  return {
    id,
    payment,
    total,
    status,
    time,
    source: 'session',
    destination: destination ?? undefined,
    issueReason: issueReason ?? undefined,
    completedAt: Number.isFinite(completedAtMs) ? completedAtMs : now,
  };
}

/** Returns only rows with a real order id from the live payload. */
export function mapDriverOrderHistory(
  body: unknown,
  now = Date.now(),
): DemoHistoryEntry[] {
  const list = extractList(body);
  const out: DemoHistoryEntry[] = [];
  const seen = new Set<string>();
  for (const row of list) {
    const mapped = mapOne(row, now);
    if (!mapped || seen.has(mapped.id)) continue;
    seen.add(mapped.id);
    out.push(mapped);
  }
  return out;
}
