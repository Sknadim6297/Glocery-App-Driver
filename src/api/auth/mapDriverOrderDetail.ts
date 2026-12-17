/**
 * Map GET /api/driver/v1/orders/{orderId} into a delivery patch.
 * Only maps fields present on the payload — never invents phones, items, or amounts.
 */

import type {
  DemoPaymentType,
  DeliveryStage,
} from '@/constants/dashboardDemo';
import { DELIVERY_STAGES } from '@/constants/dashboardDemo';

export type DriverOrderDetailItem = {
  id?: string;
  name?: string;
  qty?: number;
  consentedQty?: number;
  category?: string;
  unit?: string;
  imageUrl?: string;
  unitPriceLabel?: string;
  unitPricePaise?: number;
};

export type DriverOrderDetailPatch = {
  pickup?: string;
  pickupAddress?: string;
  pickupLatitude?: number;
  pickupLongitude?: number;
  dropoff?: string;
  customerName?: string;
  customerPhone?: string;
  storePhone?: string;
  payment?: DemoPaymentType;
  paymentMethodLabel?: string;
  paymentStatus?: string;
  itemCount?: number;
  itemsSummary?: string;
  items?: DriverOrderDetailItem[];
  collectAmount?: string;
  orderTotal?: string;
  distance?: string;
  eta?: string;
  payout?: string;
  pickupBoxNumber?: string;
  pickupTableLabel?: string;
  pickupQrPayload?: string;
  stage?: DeliveryStage;
  previewPickupVerified?: boolean;
  originalBillPaise?: number;
  landmark?: string;
  deliveryInstructions?: string;
  dropoffLatitude?: number;
  dropoffLongitude?: number;
};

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
  let row = root;
  let fields = root;
  for (let depth = 0; depth < 4; depth += 1) {
    const nested = ['order', 'Order', 'data', 'Data', 'result', 'Result']
      .map((key) => asRecord(row[key]))
      .find((candidate) => candidate != null);
    if (!nested) break;
    // Some envelopes put the lines beside the order rather than inside it.
    fields = { ...fields, ...nested };
    row = nested;
  }
  return fields;
}

function mapPayment(raw: string | null): DemoPaymentType | undefined {
  if (!raw) return undefined;
  const token = raw.toLowerCase();
  if (token.includes('cod') || token.includes('cash')) return 'COD';
  if (
    token.includes('prepaid') ||
    token.includes('online') ||
    token === 'paid' ||
    token.includes('upi') ||
    token.includes('card')
  ) {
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

function formatAddressBlock(value: unknown): string | null {
  if (typeof value === 'string' && value.trim()) return value.trim();
  const row = asRecord(value);
  if (!row) return null;
  const parts = [
    readString(row, ['line1', 'Line1', 'addressLine1', 'AddressLine1']),
    readString(row, ['line2', 'Line2', 'addressLine2', 'AddressLine2']),
    readString(row, ['landmark', 'Landmark']),
    readString(row, ['city', 'City']),
    readString(row, ['state', 'State']),
    readString(row, ['pincode', 'Pincode', 'pinCode', 'PinCode', 'postalCode']),
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : null;
}

function extractItemsList(row: Record<string, unknown>): unknown[] {
  for (const key of ['items', 'Items', 'cartItems', 'CartItems', 'orderItems', 'OrderItems', 'lines', 'Lines']) {
    if (Array.isArray(row[key])) return row[key] as unknown[];
  }
  return [];
}

function mapLineItem(raw: unknown): DriverOrderDetailItem | null {
  const row = asRecord(raw);
  if (!row) return null;
  const name = readString(row, [
    'name',
    'Name',
    'productName',
    'ProductName',
    'title',
    'Title',
  ]);
  const qty = readNumber(row, ['qty', 'Qty', 'quantity', 'Quantity', 'orderedQty', 'OrderedQty']);
  const consented = readNumber(row, ['consentedQty', 'ConsentedQty', 'acceptedQty', 'AcceptedQty']);
  const unitPricePaiseDirect = readNumber(row, [
    'unitPricePaise',
    'UnitPricePaise',
    'pricePaise',
    'PricePaise',
  ]);
  const unitPrice =
    readNumber(row, ['unitPrice', 'UnitPrice', 'price', 'Price', 'sellingPrice', 'SellingPrice']) ??
    null;
  // Prefer explicit paise fields. Rupee amounts are converted only when no paise field exists.
  const unitPricePaise =
    unitPricePaiseDirect != null
      ? Math.round(unitPricePaiseDirect)
      : unitPrice == null
        ? undefined
        : Math.round(unitPrice * 100);
  const variant = readString(row, ['variant', 'Variant', 'size', 'Size']);
  const unit = readString(row, ['unit', 'Unit']) ?? undefined;
  return {
    id: readString(row, ['lineId', 'LineId', 'id', 'Id', 'productId', 'ProductId']) ?? undefined,
    name: name ? (variant ? `${name} (${variant})` : name) : undefined,
    qty: qty ?? undefined,
    consentedQty: consented ?? undefined,
    category: readString(row, ['category', 'Category']) ?? undefined,
    unit: unit ?? variant ?? undefined,
    imageUrl:
      readString(row, ['imageUrl', 'ImageUrl', 'image', 'Image', 'image1', 'Image1', 'photoUrl']) ??
      undefined,
    unitPriceLabel:
      formatMoney(unitPrice) ??
      (unitPricePaise != null ? formatMoney(unitPricePaise / 100) : undefined),
    unitPricePaise,
  };
}

/** Returns null when the body has no usable order identity/fields. */
export function mapDriverOrderDetailToDeliveryPatch(
  body: unknown,
  expectedOrderId?: string,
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
  if (id && expectedOrderId && id !== expectedOrderId) return null;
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

  const storeAddresses = [row.pickupAddress, row.PickupAddress, row.storeAddress, row.StoreAddress];
  const pickupAddress = storeAddresses.map(formatAddressBlock).find(Boolean) ?? readString(row, ['pickupLine1']);
  if (pickupAddress) patch.pickupAddress = pickupAddress;
  for (const address of storeAddresses) {
    const fields = asRecord(address);
    if (!fields) continue;
    const latitude = readNumber(fields, ['latitude', 'Latitude', 'lat', 'Lat']);
    const longitude = readNumber(fields, ['longitude', 'Longitude', 'lng', 'Lng']);
    if (latitude != null && longitude != null && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180) {
      patch.pickupLatitude = latitude;
      patch.pickupLongitude = longitude;
      break;
    }
  }

  const dropoff =
    formatAddressBlock(row.deliveryAddress) ??
    formatAddressBlock(row.DeliveryAddress) ??
    formatAddressBlock(row.address) ??
    formatAddressBlock(row.Address) ??
    formatAddressBlock(row.customerAddress) ??
    formatAddressBlock(row.CustomerAddress) ??
    readString(row, [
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

  const landmark =
    readString(row, ['landmark', 'Landmark']) ??
    readString(asRecord(row.DeliveryAddress) ?? asRecord(row.deliveryAddress) ?? {}, [
      'landmark',
      'Landmark',
    ]);
  if (landmark) patch.landmark = landmark;

  const deliveryInstructions = readString(row, [
    'deliveryInstructions',
    'DeliveryInstructions',
    'instructions',
    'Instructions',
    'notes',
    'Notes',
  ]) ?? readString(asRecord(row.DeliveryAddress) ?? asRecord(row.deliveryAddress) ?? {}, [
    'instructions', 'Instructions', 'deliveryInstructions', 'DeliveryInstructions',
  ]);
  if (deliveryInstructions) patch.deliveryInstructions = deliveryInstructions;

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

  const paymentMethod = readString(row, ['paymentMethod', 'PaymentMethod']);
  const payment = mapPayment(paymentMethod ?? readString(row, ['payment', 'Payment', 'paymentMode', 'PaymentMode']));
  if (payment) patch.payment = payment;
  if (paymentMethod) patch.paymentMethodLabel = paymentMethod;

  const paymentStatus = readString(row, [
    'paymentStatus',
    'PaymentStatus',
    'paymentState',
    'PaymentState',
  ]);
  if (paymentStatus) patch.paymentStatus = paymentStatus;

  const mappedItems = extractItemsList(row)
    .map(mapLineItem)
    .filter((item): item is DriverOrderDetailItem => item != null);
  if (mappedItems.length > 0) {
    patch.items = mappedItems;
  }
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
  ]) ?? mappedItems.flatMap((item) => item.name ? [item.name] : []).join(', ');
  if (itemsSummary) patch.itemsSummary = itemsSummary;

  const orderTotalPaise = readNumber(row, [
    'orderTotalPaise',
    'OrderTotalPaise',
    'totalAmountPaise',
    'TotalAmountPaise',
    'grandTotalPaise',
    'GrandTotalPaise',
  ]);
  const orderTotal =
    orderTotalPaise != null
      ? formatMoney(orderTotalPaise / 100)
      : formatMoney(
          readNumber(row, [
            'orderTotal',
            'OrderTotal',
            'totalAmount',
            'TotalAmount',
            'grandTotal',
            'GrandTotal',
            'orderAmount',
            'OrderAmount',
          ]),
        );
  if (orderTotal) patch.orderTotal = orderTotal;

  const collectPaise = readNumber(row, ['collectAmountPaise', 'CollectAmountPaise']);
  const collectAmount = formatMoney(collectPaise == null
    ? readNumber(row, ['collectAmount', 'CollectAmount', 'amountToCollect', 'AmountToCollect'])
    : collectPaise / 100);
  if (collectAmount) patch.collectAmount = collectAmount;

  const originalBillPaise = readNumber(row, ['originalBillPaise', 'OriginalBillPaise']);
  if (originalBillPaise != null) patch.originalBillPaise = originalBillPaise;
  const pickupVerified = row.pickupVerified ?? row.PickupVerified;
  if (typeof pickupVerified === 'boolean') patch.previewPickupVerified = pickupVerified;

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

  const lat = readNumber(row, [
    'dropoffLatitude',
    'DropoffLatitude',
    'deliveryLatitude',
    'DeliveryLatitude',
    'latitude',
    'Latitude',
    'lat',
    'Lat',
  ]);
  const lng = readNumber(row, [
    'dropoffLongitude',
    'DropoffLongitude',
    'deliveryLongitude',
    'DeliveryLongitude',
    'longitude',
    'Longitude',
    'lng',
    'Lng',
  ]);
  const addrCoords = asRecord(row.DeliveryAddress) ?? asRecord(row.deliveryAddress);
  const nestedLat = lat ?? readNumber(addrCoords ?? {}, ['Latitude', 'latitude', 'lat', 'Lat']);
  const nestedLng = lng ?? readNumber(addrCoords ?? {}, ['Longitude', 'longitude', 'lng', 'Lng']);
  if (nestedLat != null && nestedLng != null && Math.abs(nestedLat) <= 90 && Math.abs(nestedLng) <= 180) {
    patch.dropoffLatitude = nestedLat;
    patch.dropoffLongitude = nestedLng;
  }

  if (Object.keys(patch).length === 0 && !id) return null;
  if (Object.keys(patch).length === 0) return null;
  return patch;
}
