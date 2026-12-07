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

function mapPayment(raw: string | null): DemoPaymentType | undefined {
  if (!raw) return undefined;
  const token = raw.toLowerCase();
  if (token.includes('cod') || token.includes('cash')) return 'COD';
  if (token.includes('prepaid') || token.includes('online') || token === 'paid') {
    return 'Prepaid';
  }
  return undefined;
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

const OFFERABLE_ASSIGNMENT_STATUSES = new Set(['available', 'pending', 'assigned', 'offered']);
const TERMINAL_ASSIGNMENT_STATUSES = new Set([
  'accepted',
  'rejected',
  'declined',
  'cancelled',
  'canceled',
  'completed',
  'expired',
  'withdrawn',
]);

function normalizeAssignmentStatus(value: string): string {
  return value.trim().toLowerCase().replace(/[\s-]+/g, '_');
}

export function getDriverAssignmentIdentity(
  offer: Pick<DemoOrderRequest, 'assignmentId' | 'assignmentVersion'>,
): string | null {
  if (offer.assignmentId) return `assignment:${offer.assignmentId}`;
  if (offer.assignmentVersion) return `version:${offer.assignmentVersion}`;
  return null;
}

export function getIncomingAssignmentKey(
  offer: Pick<DemoOrderRequest, 'id' | 'assignmentId' | 'assignmentVersion'>,
): string {
  return getDriverAssignmentIdentity(offer) ?? offer.id;
}

export function filterResolvedLiveAssignments(
  offers: DemoOrderRequest[],
  resolvedAssignmentIdentities: Set<string>,
  unresolvedOrderIds: Set<string>,
): DemoOrderRequest[] {
  return offers.filter((offer) => {
    const identity = getDriverAssignmentIdentity(offer);
    if (identity) return !resolvedAssignmentIdentities.has(identity);
    return !unresolvedOrderIds.has(offer.id);
  });
}

export function retainPresentUnidentifiedResolutions(
  resolvedOrderIds: Set<string>,
  offers: DemoOrderRequest[],
): Set<string> {
  const presentOrderIds = new Set(offers.map((offer) => offer.id));
  return new Set([...resolvedOrderIds].filter((orderId) => presentOrderIds.has(orderId)));
}

export type TargetAssignmentDiagnostic = {
  assignmentIdSuffix: string | null;
  statusField: string | null;
  rawStatus: string | null;
};

/** Returns only status and masked identity data for rows matching one target order. */
export function getTargetAssignmentDiagnostics(
  body: unknown,
  targetOrderId: string,
): TargetAssignmentDiagnostic[] {
  const rows: TargetAssignmentDiagnostic[] = [];
  for (const raw of extractAssignmentList(body)) {
    const row = asRecord(raw);
    if (!row) continue;
    const orderId = readString(row, [
      'orderId',
      'OrderId',
      'order_id',
      'OrderNo',
      'orderNo',
      'id',
      'Id',
    ]);
    if (orderId !== targetOrderId) continue;

    const statusFields = ['assignmentStatus', 'AssignmentStatus', 'status', 'Status'];
    const statusField = statusFields.find((key) => readString(row, [key]) != null) ?? null;
    const status = statusField ? readString(row, [statusField]) : null;
    const assignmentId = readString(row, ['assignmentId', 'AssignmentId', 'assignment_id']);
    const safeAssignmentId = assignmentId?.replace(/[^a-zA-Z0-9]/g, '') ?? '';
    rows.push({
      assignmentIdSuffix:
        safeAssignmentId.length > 4 ? `…${safeAssignmentId.slice(-4)}` : assignmentId ? '***' : null,
      statusField,
      rawStatus: status
        ? status.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 64)
        : null,
    });
  }
  return rows;
}

export function shouldApplyAssignmentFeedResponse(input: {
  requestSequence: number;
  latestRequestSequence: number;
  mutationVersionAtRequest: number;
  currentMutationVersion: number;
}): boolean {
  return (
    input.requestSequence === input.latestRequestSequence &&
    input.mutationVersionAtRequest === input.currentMutationVersion
  );
}

function mapOneAssignment(raw: unknown, now: number): DemoOrderRequest | null {
  const row = asRecord(raw);
  if (!row) return null;
  const orderId = readString(row, [
    'orderId',
    'OrderId',
    'order_id',
    'OrderNo',
    'orderNo',
  ]);
  const assignmentId = readString(row, [
    'assignmentId',
    'AssignmentId',
    'assignment_id',
  ]);
  const assignmentVersion = readString(row, [
    'assignmentVersion',
    'AssignmentVersion',
    'assignment_version',
  ]);
  const legacyId = readString(row, ['id', 'Id']);
  const id = orderId ?? legacyId;
  if (!id) return null;

  const assignmentStatus = readString(row, [
    'assignmentStatus',
    'AssignmentStatus',
    'status',
    'Status',
  ]);
  const normalizedAssignmentStatus = assignmentStatus
    ? normalizeAssignmentStatus(assignmentStatus)
    : null;
  if (
    normalizedAssignmentStatus &&
    (TERMINAL_ASSIGNMENT_STATUSES.has(normalizedAssignmentStatus) ||
      !OFFERABLE_ASSIGNMENT_STATUSES.has(normalizedAssignmentStatus))
  ) {
    return null;
  }

  const pickup = readString(row, [
    'pickup',
    'Pickup',
    'storeName',
    'StoreName',
    'hubName',
    'HubName',
  ]) ?? undefined;
  const pickupAddress =
    readString(row, [
      'pickupAddress',
      'PickupAddress',
      'storeAddress',
      'StoreAddress',
      'pickupLine1',
    ]) ?? undefined;
  const dropoff = readString(row, [
    'dropoff',
    'Dropoff',
    'deliveryAddress',
    'DeliveryAddress',
    'customerAddress',
    'CustomerAddress',
    'address',
    'Address',
  ]) ?? undefined;
  const deliveryArea =
    readString(row, [
      'deliveryArea',
      'DeliveryArea',
      'area',
      'Area',
      'locality',
      'Locality',
      'city',
      'City',
      'dropoffArea',
      'DropoffArea',
    ]) ?? null;
  const payment = mapPayment(
    readString(row, ['payment', 'Payment', 'paymentMode', 'PaymentMode', 'paymentMethod', 'PaymentMethod']),
  );
  const itemCount = readNumber(row, ['itemCount', 'ItemCount', 'itemsCount', 'ItemsCount']) ?? undefined;
  const itemsSummary = readString(row, [
    'itemsSummary',
    'ItemsSummary',
    'itemSummary',
    'ItemSummary',
  ]) ?? undefined;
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
  const storePhone = readString(row, ['storePhone', 'StorePhone', 'hubPhone', 'HubPhone']);
  const orderStatus = readString(row, ['orderStatus', 'OrderStatus']);

  return {
    id,
    assignmentId: assignmentId ?? undefined,
    assignmentVersion: assignmentVersion ?? undefined,
    assignmentStatus: assignmentStatus ?? undefined,
    pickup,
    pickupAddress,
    dropoff,
    payment,
    itemCount,
    itemsSummary,
    status: normalizedAssignmentStatus
      ? (normalizedAssignmentStatus[0]!.toUpperCase() + normalizedAssignmentStatus.slice(1)) as
          DemoOrderRequest['status']
      : 'Assigned',
    customerName: customerName ?? undefined,
    customerPhone: customerPhone ?? undefined,
    storePhone: storePhone ?? undefined,
    collectAmount,
    storeAssigned: true,
    assignedAt: now,
    // Area-safe preview only — never dump full street into radar/distance fields.
    distance: deliveryArea ?? undefined,
    // Preserve raw status text in summary when present for cross-app checks.
    eta: orderStatus ? orderStatus : undefined,
  };
}

/** Returns only offerable rows with an OrderId (or legacy order id) from the live payload. */
export function mapDriverAssignmentsToOffers(
  body: unknown,
  now = Date.now(),
): DemoOrderRequest[] {
  const list = extractAssignmentList(body);
  const out: DemoOrderRequest[] = [];
  const seen = new Set<string>();
  for (const row of list) {
    const mapped = mapOneAssignment(row, now);
    if (!mapped) continue;
    const key = getIncomingAssignmentKey(mapped);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(mapped);
  }
  return out;
}
