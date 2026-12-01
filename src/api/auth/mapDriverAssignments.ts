/**
 * Map GET /api/driver/v1/orders/assignments bodies into UI offer rows.
 * Only maps fields present on the payload — never invents amounts or phones.
 */

import type { DemoOrderRequest, DemoPaymentType } from '@/constants/dashboardDemo';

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

function extractAssignmentList(body: unknown): unknown[] {
  const root = asRecord(body);
  if (!root) return Array.isArray(body) ? body : [];
  for (const key of [
    'assignments',
    'Assignments',
    'orders',
    'Orders',
    'data',
    'Data',
    'items',
    'Items',
    'results',
    'Results',
  ]) {
    const value = root[key];
    if (Array.isArray(value)) return value;
    const nested = asRecord(value);
    if (nested) {
      for (const inner of ['assignments', 'Assignments', 'orders', 'Orders', 'items', 'Items']) {
        if (Array.isArray(nested[inner])) return nested[inner] as unknown[];
      }
    }
  }
  return [];
}

function mapPayment(raw: string | null): DemoPaymentType {
  if (!raw) return 'Prepaid';
  const token = raw.toLowerCase();
  if (token.includes('cod') || token.includes('cash')) return 'COD';
  return 'Prepaid';
}

function formatMoney(amount: number | null): string | undefined {
  if (amount == null) return undefined;
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `₹${amount}`;
  }
}

function mapOneAssignment(raw: unknown, now: number): DemoOrderRequest | null {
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

  const pickup =
    readString(row, ['pickup', 'Pickup', 'storeName', 'StoreName', 'hubName', 'HubName']) ??
    'Assigned store';
  const pickupAddress =
    readString(row, [
      'pickupAddress',
      'PickupAddress',
      'storeAddress',
      'StoreAddress',
      'pickupLine1',
    ]) ?? '';
  const dropoff =
    readString(row, [
      'dropoff',
      'Dropoff',
      'deliveryAddress',
      'DeliveryAddress',
      'customerAddress',
      'CustomerAddress',
      'address',
      'Address',
    ]) ?? 'Delivery address pending';
  const payment = mapPayment(
    readString(row, ['payment', 'Payment', 'paymentMode', 'PaymentMode', 'paymentMethod', 'PaymentMethod']),
  );
  const itemCount =
    readNumber(row, ['itemCount', 'ItemCount', 'itemsCount', 'ItemsCount']) ??
    (Array.isArray(row.items) || Array.isArray(row.Items) || Array.isArray(row.CartItems)
      ? ((row.items ?? row.Items ?? row.CartItems) as unknown[]).length
      : 0);
  const itemsSummary =
    readString(row, ['itemsSummary', 'ItemsSummary', 'itemSummary', 'ItemSummary']) ??
    (itemCount > 0 ? `${itemCount} item(s)` : 'Items from live assignment');
  const collectAmount = formatMoney(
    readNumber(row, [
      'collectAmount',
      'CollectAmount',
      'totalAmount',
      'TotalAmount',
      'grandTotal',
      'GrandTotal',
      'orderAmount',
      'OrderAmount',
    ]),
  );
  const customerName = readString(row, [
    'customerName',
    'CustomerName',
    'receiverName',
    'ReceiverName',
  ]);
  const customerPhone = readString(row, [
    'customerPhone',
    'CustomerPhone',
    'receiverPhone',
    'ReceiverPhone',
    'mobile',
    'Mobile',
  ]);
  const orderStatus = readString(row, ['status', 'Status', 'orderStatus', 'OrderStatus']);

  return {
    id,
    pickup,
    pickupAddress,
    dropoff,
    payment,
    itemCount,
    itemsSummary,
    status: 'Assigned',
    customerName: customerName ?? undefined,
    customerPhone: customerPhone ?? undefined,
    collectAmount,
    storeAssigned: true,
    assignedAt: now,
    // Preserve raw status text in summary when present for cross-app checks.
    eta: orderStatus ? `Status: ${orderStatus}` : undefined,
  };
}

/** Returns only rows with a real order id from the live payload. */
export function mapDriverAssignmentsToOffers(
  body: unknown,
  now = Date.now(),
): DemoOrderRequest[] {
  const list = extractAssignmentList(body);
  const out: DemoOrderRequest[] = [];
  const seen = new Set<string>();
  for (const row of list) {
    const mapped = mapOneAssignment(row, now);
    if (!mapped || seen.has(mapped.id)) continue;
    seen.add(mapped.id);
    out.push(mapped);
  }
  return out;
}
