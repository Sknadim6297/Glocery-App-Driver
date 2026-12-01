/**
 * Map GET /api/driver/v1/orders/{orderId} into a delivery patch.
 * Only maps fields present on the payload — never invents phones, items, or amounts.
 */

import type {
  DemoActiveDelivery,
  DemoPaymentType,
  DeliveryStage,
} from '@/constants/dashboardDemo';
import { DELIVERY_STAGES } from '@/constants/dashboardDemo';

export type DriverOrderDetailPatch = Partial<
  Pick<
    DemoActiveDelivery,
    | 'pickup'
    | 'pickupAddress'
    | 'dropoff'
    | 'customerName'
    | 'customerPhone'
    | 'storePhone'
    | 'payment'
    | 'itemCount'
    | 'itemsSummary'
    | 'collectAmount'
    | 'distance'
    | 'eta'
    | 'payout'
    | 'pickupBoxNumber'
    | 'pickupTableLabel'
    | 'pickupQrPayload'
    | 'stage'
  >
>;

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

function unwrapOrderRecord(body: unknown): Record<string, unknown> | null {
  const root = asRecord(body);
  if (!root) return null;
  for (const key of ['order', 'Order', 'data', 'Data', 'result', 'Result']) {
    const nested = asRecord(root[key]);
    if (nested) return nested;
  }
  return root;
}

function mapPayment(raw: string | null): DemoPaymentType | undefined {
  if (!raw) return undefined;
  const token = raw.toLowerCase();
  if (token.includes('cod') || token.includes('cash')) return 'COD';
  if (token.includes('prepaid') || token.includes('online') || token.includes('paid')) {
    return 'Prepaid';
  }
  return undefined;
}

function mapStage(raw: string | null): DeliveryStage | undefined {
  if (!raw) return undefined;
  const normalized = raw.trim().toLowerCase().replace(/\s+/g, '_');
  return (DELIVERY_STAGES as readonly string[]).includes(normalized)
    ? (normalized as DeliveryStage)
    : undefined;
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

/** Returns null when the body has no usable order identity/fields. */
export function mapDriverOrderDetailToDeliveryPatch(
  body: unknown,
): DriverOrderDetailPatch | null {
  const row = unwrapOrderRecord(body);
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
  // Detail without any mapped field is useless; id helps confirm shape but is optional for patch.
  const patch: DriverOrderDetailPatch = {};

  const pickup = readString(row, [
    'pickup',
    'Pickup',
    'storeName',
    'StoreName',
    'hubName',
    'HubName',
  ]);
  if (pickup) patch.pickup = pickup;

  const pickupAddress = readString(row, [
    'pickupAddress',
    'PickupAddress',
    'storeAddress',
    'StoreAddress',
    'pickupLine1',
  ]);
  if (pickupAddress) patch.pickupAddress = pickupAddress;

  const dropoff = readString(row, [
    'dropoff',
    'Dropoff',
    'deliveryAddress',
    'DeliveryAddress',
    'customerAddress',
    'CustomerAddress',
    'address',
    'Address',
  ]);
  if (dropoff) patch.dropoff = dropoff;

  const customerName = readString(row, [
    'customerName',
    'CustomerName',
    'receiverName',
    'ReceiverName',
  ]);
  if (customerName) patch.customerName = customerName;

  const customerPhone = readString(row, [
    'customerPhone',
    'CustomerPhone',
    'receiverPhone',
    'ReceiverPhone',
    'mobile',
    'Mobile',
  ]);
  if (customerPhone) patch.customerPhone = customerPhone;

  const storePhone = readString(row, ['storePhone', 'StorePhone', 'hubPhone', 'HubPhone']);
  if (storePhone) patch.storePhone = storePhone;

  const payment = mapPayment(
    readString(row, [
      'payment',
      'Payment',
      'paymentMode',
      'PaymentMode',
      'paymentMethod',
      'PaymentMethod',
    ]),
  );
  if (payment) patch.payment = payment;

  const itemCount = readNumber(row, [
    'itemCount',
    'ItemCount',
    'itemsCount',
    'ItemsCount',
  ]);
  if (itemCount != null) patch.itemCount = itemCount;

  const itemsSummary = readString(row, [
    'itemsSummary',
    'ItemsSummary',
    'itemSummary',
    'ItemSummary',
  ]);
  if (itemsSummary) patch.itemsSummary = itemsSummary;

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
  if (collectAmount) patch.collectAmount = collectAmount;

  const distance = readString(row, ['distance', 'Distance', 'distanceText', 'DistanceText']);
  if (distance) patch.distance = distance;

  const eta = readString(row, ['eta', 'Eta', 'ETA', 'etaText', 'EtaText']);
  if (eta) patch.eta = eta;

  const payout = formatMoney(
    readNumber(row, ['payout', 'Payout', 'driverPayout', 'DriverPayout', 'earning', 'Earning']),
  );
  if (payout) patch.payout = payout;

  const pickupBoxNumber = readString(row, [
    'pickupBoxNumber',
    'PickupBoxNumber',
    'boxNumber',
    'BoxNumber',
  ]);
  if (pickupBoxNumber) patch.pickupBoxNumber = pickupBoxNumber;

  const pickupTableLabel = readString(row, [
    'pickupTableLabel',
    'PickupTableLabel',
    'tableLabel',
    'TableLabel',
  ]);
  if (pickupTableLabel) patch.pickupTableLabel = pickupTableLabel;

  const pickupQrPayload = readString(row, [
    'pickupQrPayload',
    'PickupQrPayload',
    'pickupCode',
    'PickupCode',
  ]);
  if (pickupQrPayload) patch.pickupQrPayload = pickupQrPayload;

  const stage = mapStage(readString(row, ['stage', 'Stage', 'deliveryStage', 'DeliveryStage']));
  if (stage) patch.stage = stage;

  if (Object.keys(patch).length === 0 && !id) return null;
  if (Object.keys(patch).length === 0) return null;
  return patch;
}
