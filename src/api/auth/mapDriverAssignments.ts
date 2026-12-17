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
        if (Array.isArray(nested[inner])) return nested[inner];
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

function normalizeAssignmentStatus(value: string): string {
  return value.trim().toLowerCase().replace(/[\s-]+/g, '_');
}

function readServerAssignedAt(row: Record<string, unknown>): string | undefined {
  const timestamp = row.assignedAt ?? row.AssignedAt;
  // Preserve the wire value, including any fractional seconds.
  return typeof timestamp === 'string' &&
    /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d{1,18})?(?:Z|[+-]\d{2}:?\d{2})?$/.test(timestamp)
    ? timestamp : undefined;
}

function readAssignmentFields(row: Record<string, unknown>) {
  return {
    id: readString(row, ['orderId', 'OrderId', 'order_id', 'OrderNo', 'orderNo', 'id', 'Id']),
    assignmentId: readString(row, ['assignmentId', 'AssignmentId', 'assignment_id']),
    assignmentStatus: readString(row, ['assignmentStatus', 'AssignmentStatus', 'status', 'Status']),
    assignedAt: readServerAssignedAt(row),
  };
}

// Client-only identity. A second-resolution timestamp can collide on rapid
// reassignment; never send this key as an API ID or treat it as a write precondition.
function timestampOfferKey(orderId: string, assignedAt: string): string {
  return `timestamp:${JSON.stringify([orderId, assignedAt])}`;
}

export function getDriverAssignmentIdentity(
  offer: Pick<DemoOrderRequest, 'id' | 'assignmentId' | 'assignedAt'>,
): string | null {
  if (offer.assignmentId) return `assignment:${offer.assignmentId}`;
  return offer.assignedAt ? timestampOfferKey(offer.id, offer.assignedAt) : null;
}

export function getIncomingAssignmentKey(
  offer: Pick<DemoOrderRequest, 'id' | 'assignmentId' | 'assignedAt'>,
): string {
  return getDriverAssignmentIdentity(offer) ?? offer.id;
}

export function filterResolvedLiveAssignments(
  offers: DemoOrderRequest[],
  resolvedAssignmentIdentities: Set<string>,
  unresolvedOrderIds?: Set<string>,
): DemoOrderRequest[] {
  return offers.filter((offer) => {
    const identity = getDriverAssignmentIdentity(offer);
    if (identity) return !resolvedAssignmentIdentities.has(identity);
    return unresolvedOrderIds != null && !unresolvedOrderIds.has(offer.id);
  });
}

export function retainPresentUnidentifiedResolutions(
  resolvedOrderIds: Set<string>,
  offers: DemoOrderRequest[],
): Set<string> {
  const presentOrderIds = new Set(offers.map((offer) => offer.id));
  return new Set([...resolvedOrderIds].filter((orderId) => presentOrderIds.has(orderId)));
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

function mapOneAssignment(raw: unknown): DemoOrderRequest | null {
  const row = asRecord(raw);
  if (!row) return null;
  const { id, assignmentId, assignmentStatus, assignedAt } = readAssignmentFields(row);
  const assignmentVersion = readString(row, [
    'assignmentVersion',
    'AssignmentVersion',
    'assignment_version',
  ]);
  const status = normalizeAssignmentStatus(assignmentStatus ?? '');
  if (!id || (!assignmentId && !assignedAt) || !OFFERABLE_ASSIGNMENT_STATUSES.has(status)) return null;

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
    status: (status[0].toUpperCase() + status.slice(1)) as DemoOrderRequest['status'],
    customerName: customerName ?? undefined,
    customerPhone: customerPhone ?? undefined,
    storePhone: storePhone ?? undefined,
    collectAmount,
    storeAssigned: true,
    assignedAt,
    // Area-safe preview only — never dump full street into radar/distance fields.
    distance: deliveryArea ?? undefined,
    // Preserve raw status text in summary when present for cross-app checks.
    eta: orderStatus ? orderStatus : undefined,
  };
}

/** Accepted rows are not offers; detail must still confirm an active stage before restoration. */
export function getAcceptedAssignmentOrderIds(body: unknown): string[] {
  const accepted = new Set<string>();
  const pending = new Set<string>();
  for (const raw of extractAssignmentList(body)) {
    const row = asRecord(raw);
    if (!row) continue;
    const { id, assignmentStatus } = readAssignmentFields(row);
    if (!id) continue;
    const status = normalizeAssignmentStatus(assignmentStatus ?? '');
    if (status === 'accepted') accepted.add(id);
    if (OFFERABLE_ASSIGNMENT_STATUSES.has(status)) pending.add(id);
  }
  return [...accepted].filter((id) => !pending.has(id));
}

/** Return only unambiguous offers; the mutation endpoints address orders, not offers. */
export function mapDriverAssignmentsToOffers(
  body: unknown,
  _now?: number, // Retained for callers of the old mapper; never used as assignment identity.
): DemoOrderRequest[] {
  const list = extractAssignmentList(body);
  const offeredCountByOrder = new Map<string, number>();
  const identityClaims = new Map<string, number>();
  const claim = (key: string) => identityClaims.set(key, (identityClaims.get(key) ?? 0) + 1);

  for (const raw of list) {
    const row = asRecord(raw);
    if (!row) continue;
    const { id, assignmentId, assignedAt, assignmentStatus } = readAssignmentFields(row);
    if (assignmentId) claim(`assignment:${assignmentId}`);
    if (!id) continue;
    // Count historical rows as well: a same-second reassignment can collide
    // with a terminal row even if only one offer is currently actionable.
    if (assignedAt) claim(timestampOfferKey(id, assignedAt));
    if (OFFERABLE_ASSIGNMENT_STATUSES.has(normalizeAssignmentStatus(assignmentStatus ?? ''))) {
      offeredCountByOrder.set(id, (offeredCountByOrder.get(id) ?? 0) + 1);
    }
  }

  const offers: DemoOrderRequest[] = [];
  for (const row of list) {
    const mapped = mapOneAssignment(row);
    const key = mapped ? getDriverAssignmentIdentity(mapped) : null;
    const ambiguous = mapped != null && key != null &&
      ((offeredCountByOrder.get(mapped.id) ?? 0) > 1 || (identityClaims.get(key) ?? 0) > 1);
    if (mapped && key && !ambiguous) offers.push(mapped);
  }
  return offers;
}
