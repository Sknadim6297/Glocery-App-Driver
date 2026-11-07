/**
 * Centralized DEVELOPMENT-ONLY fixtures for store-assigned grocery deliveries.
 * Used by the mock order foundation (F0). Not live store/admin data.
 *
 * Pickup model: packed order sits at a store pickup table with a 4-digit box
 * number (location aid only). Driver verifies via order-specific QR scan
 * (local preview — backend match later). Typing the box number never verifies.
 */

export type DemoOrderLineItem = {
  id: string;
  name: string;
  /** Original ordered quantity — immutable source quantity. */
  qty: number;
  /** Consented / accepted qty — updated by piece review (frontend demo). */
  consentedQty: number;
  category: string;
  /** Display unit (pc, kg, pack, …). */
  unit?: string;
  /** Optional product image URI when a fixture provides one. Never invent. */
  imageUrl?: string;
  /**
   * Optional display unit price from fixture data only.
   * Absent on current demo orders — do not fabricate.
   */
  unitPriceLabel?: string;
  /**
   * Optional integer unit price in paise from approved fixture/backend data only.
   * Never derive from COD totals or driver earnings.
   */
  unitPricePaise?: number;
};

export type DemoAssignedOrderDetails = {
  orderId: string;
  customerName: string;
  customerPhone: string;
  storePhone: string;
  items: DemoOrderLineItem[];
  /**
   * User-facing 4-digit pickup box number at the store table.
   * Location identifier only — not an authentication credential by itself.
   */
  pickupBoxNumber: string;
  /** Pickup table / zone label shown on Active Delivery. */
  pickupTableLabel: string;
  /** Order-specific QR payload — mandatory local match before Confirm Pickup. */
  pickupQrPayload: string;
  hubName: string;
  notes?: string;
};

/**
 * Rich detail records keyed by DEMO_ORDER_REQUESTS ids.
 * Keep IDs in sync with `dashboardDemo.DEMO_ORDER_REQUESTS`.
 */
export const DEMO_ASSIGNED_ORDER_DETAILS: Record<string, DemoAssignedOrderDetails> = {
  ACR148901: {
    orderId: 'ACR148901',
    customerName: 'Ananya Das',
    customerPhone: '+919830112201',
    storePhone: '+913473245100',
    hubName: 'Mayapur Bazaar Hub',
    pickupBoxNumber: '4826',
    pickupTableLabel: 'Pickup Table A',
    pickupQrPayload: 'MB-PICKUP-ACR148901',
    items: [
      {
        id: 'i901-1',
        name: 'Fortune Sunlite Refined Sunflower Oil 1L',
        qty: 1,
        consentedQty: 1,
        category: 'Grocery',
        unit: 'bottle',
      },
      {
        id: 'i901-2',
        name: 'Amul Taaza Toned Milk 1L',
        qty: 2,
        consentedQty: 2,
        category: 'Dairy',
        unit: 'pack',
      },
      {
        id: 'i901-3',
        name: 'Britannia Vitarich Bread',
        qty: 1,
        consentedQty: 1,
        category: 'Bakery',
        unit: 'pc',
      },
    ],
  },
  ACR148902: {
    orderId: 'ACR148902',
    customerName: 'Rahul Sen',
    customerPhone: '+919748223310',
    storePhone: '+913473245100',
    hubName: 'Iskcon Temple Gate',
    pickupBoxNumber: '3901',
    pickupTableLabel: 'Pickup Table B',
    pickupQrPayload: 'MB-PICKUP-ACR148902',
    notes: 'COD — confirm cash before handoff',
    items: [
      {
        id: 'i902-1',
        name: 'Potato 1kg',
        qty: 2,
        consentedQty: 2,
        category: 'Vegetables',
        unit: 'kg',
      },
      {
        id: 'i902-2',
        name: 'Onion 1kg',
        qty: 1,
        consentedQty: 1,
        category: 'Vegetables',
        unit: 'kg',
      },
      {
        id: 'i902-3',
        name: 'UNIBIC Cashew Badam Cookies',
        qty: 1,
        consentedQty: 1,
        category: 'Snacks',
        unit: 'pack',
      },
      {
        id: 'i902-4',
        name: 'Amulya Dairy Whitener 500g',
        qty: 1,
        consentedQty: 1,
        category: 'Dairy',
        unit: 'pack',
      },
      {
        id: 'i902-5',
        name: 'Lemon',
        qty: 2,
        consentedQty: 2,
        category: 'Vegetables',
        unit: 'pc',
      },
    ],
  },
  ACR148903: {
    orderId: 'ACR148903',
    customerName: 'Priya Ghosh',
    customerPhone: '+919433667788',
    storePhone: '+913473245100',
    hubName: 'Mayapur Bazaar Hub',
    pickupBoxNumber: '7155',
    pickupTableLabel: 'Cold Pickup Table',
    pickupQrPayload: 'MB-PICKUP-ACR148903',
    items: [
      {
        id: 'i903-1',
        name: 'Frozen Green Peas 500g',
        qty: 1,
        consentedQty: 1,
        category: 'Frozen',
        unit: 'pack',
      },
      {
        id: 'i903-2',
        name: 'Ice Cream Tub Vanilla 700ml',
        qty: 1,
        consentedQty: 1,
        category: 'Frozen',
        unit: 'tub',
      },
    ],
  },
  ACR148840: {
    orderId: 'ACR148840',
    customerName: 'Sourav Mitra',
    customerPhone: '+919876543210',
    storePhone: '+913473245100',
    hubName: 'Mayapur Bazaar Hub',
    pickupBoxNumber: '2640',
    pickupTableLabel: 'Pickup Table A',
    pickupQrPayload: 'MB-PICKUP-ACR148840',
    items: [
      {
        id: 'i840-1',
        name: 'Assorted grocery pack',
        qty: 5,
        consentedQty: 5,
        category: 'Grocery',
        unit: 'pc',
      },
    ],
  },
};

export function getAssignedOrderDetails(orderId: string): DemoAssignedOrderDetails | null {
  return DEMO_ASSIGNED_ORDER_DETAILS[orderId] ?? null;
}

/** Digits-only normalization for 4-digit pickup box display / fixture helpers. */
export function normalizePickupBoxDigits(value: string): string {
  return value.replace(/\D/g, '');
}

export function isValidPickupBoxNumber(value: string): boolean {
  return /^\d{4}$/.test(normalizePickupBoxDigits(value));
}
