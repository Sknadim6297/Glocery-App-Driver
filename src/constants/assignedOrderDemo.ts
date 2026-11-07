/**
 * Centralized DEVELOPMENT-ONLY fixtures for store-assigned grocery deliveries.
 * Used by the mock order foundation (F0). Not live store/admin data.
 *
 * Pickup model: packed order sits at a store pickup table with a 4-digit box
 * number (location aid only). Driver verifies via order-specific QR scan
 * (local preview — backend match later). Typing the box number never verifies.
 *
 * DEMO PRICING POLICY (synthetic fixtures only):
 * - Every line has explicit unitPricePaise (never reverse-engineered from COD).
 * - pricingExtras are explicit; fixed fees stay unchanged on rejection.
 * - originalBillPaise = item subtotal + fees − discount (auditable).
 * - COD collectAmount must equal originalBillPaise when both exist.
 */

import type { OrderPricingExtras } from '@/constants/dashboardDemo';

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
  /** Optional product image URI from demo fixtures (remote https for local preview). */
  imageUrl?: string;
  /** Display unit price from fixture data only. */
  unitPriceLabel?: string;
  /**
   * Integer unit price in paise from approved fixture/backend data only.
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
  /**
   * Explicit fee/tax/discount set for this synthetic demo order.
   * Required for adjusted / audited payable calculations.
   */
  pricingExtras: OrderPricingExtras;
  /**
   * Auditable original bill in paise = Σ(unit×qty) + fees − discount.
   * COD collectAmount (when present) must match this value.
   */
  originalBillPaise: number;
};

/**
 * Rich detail records keyed by DEMO_ORDER_REQUESTS ids.
 * Keep IDs in sync with `dashboardDemo.DEMO_ORDER_REQUESTS`.
 *
 * Reconciliation notes (paise):
 * ACR148901 prepaid: 18500+6500×2+4500 + 3000+1500+1500−0 = 42000
 * ACR148902 COD ₹420: 4000×2+3500+8500+12500+1000×2 + 4000+2000+2500−1000 = 42000
 * ACR148903 prepaid: 9000+18000 + 3500+1500+1000−0 = 33000
 * ACR148840 stress: 5000×5 + 2000+1000+0−0 = 28000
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
    pricingExtras: {
      deliveryFeePaise: 3000,
      packagingFeePaise: 1500,
      taxPaise: 1500,
      discountPaise: 0,
    },
    originalBillPaise: 42000,
    items: [
      {
        id: 'i901-1',
        name: 'Fortune Sunlite Refined Sunflower Oil 1L',
        qty: 1,
        consentedQty: 1,
        category: 'Grocery',
        unit: 'bottle',
        unitPricePaise: 18500,
        unitPriceLabel: '₹185.00',
        imageUrl:
          'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?auto=format&fit=crop&w=200&h=200&q=80',
      },
      {
        id: 'i901-2',
        name: 'Amul Taaza Toned Milk 1L',
        qty: 2,
        consentedQty: 2,
        category: 'Dairy',
        unit: 'pack',
        unitPricePaise: 6500,
        unitPriceLabel: '₹65.00',
        imageUrl:
          'https://images.unsplash.com/photo-1563636619-e9143da7973b?auto=format&fit=crop&w=200&h=200&q=80',
      },
      {
        id: 'i901-3',
        name: 'Britannia Vitarich Bread',
        qty: 1,
        consentedQty: 1,
        category: 'Bakery',
        unit: 'pc',
        unitPricePaise: 4500,
        unitPriceLabel: '₹45.00',
        imageUrl:
          'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=200&h=200&q=80',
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
    pricingExtras: {
      deliveryFeePaise: 4000,
      packagingFeePaise: 2000,
      taxPaise: 2500,
      discountPaise: 1000,
    },
    originalBillPaise: 42000,
    items: [
      {
        id: 'i902-1',
        name: 'Potato 1kg',
        qty: 2,
        consentedQty: 2,
        category: 'Vegetables',
        unit: 'kg',
        unitPricePaise: 4000,
        unitPriceLabel: '₹40.00',
        imageUrl:
          'https://images.unsplash.com/photo-1518977676601-b53f82aba655?auto=format&fit=crop&w=200&h=200&q=80',
      },
      {
        id: 'i902-2',
        name: 'Onion 1kg',
        qty: 1,
        consentedQty: 1,
        category: 'Vegetables',
        unit: 'kg',
        unitPricePaise: 3500,
        unitPriceLabel: '₹35.00',
        imageUrl:
          'https://images.unsplash.com/photo-1518977956812-cd3d77eab396?auto=format&fit=crop&w=200&h=200&q=80',
      },
      {
        id: 'i902-3',
        name: 'UNIBIC Cashew Badam Cookies',
        qty: 1,
        consentedQty: 1,
        category: 'Snacks',
        unit: 'pack',
        unitPricePaise: 8500,
        unitPriceLabel: '₹85.00',
        imageUrl:
          'https://images.unsplash.com/photo-1499636136210-6f4ee915583e?auto=format&fit=crop&w=200&h=200&q=80',
      },
      {
        id: 'i902-4',
        name: 'Amulya Dairy Whitener 500g',
        qty: 1,
        consentedQty: 1,
        category: 'Dairy',
        unit: 'pack',
        unitPricePaise: 12500,
        unitPriceLabel: '₹125.00',
        imageUrl:
          'https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=200&h=200&q=80',
      },
      {
        id: 'i902-5',
        name: 'Lemon',
        qty: 2,
        consentedQty: 2,
        category: 'Vegetables',
        unit: 'pc',
        unitPricePaise: 1000,
        unitPriceLabel: '₹10.00',
        imageUrl:
          'https://images.unsplash.com/photo-1590502593747-42a996133562?auto=format&fit=crop&w=200&h=200&q=80',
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
    pricingExtras: {
      deliveryFeePaise: 3500,
      packagingFeePaise: 1500,
      taxPaise: 1000,
      discountPaise: 0,
    },
    originalBillPaise: 33000,
    items: [
      {
        id: 'i903-1',
        name: 'Frozen Green Peas 500g',
        qty: 1,
        consentedQty: 1,
        category: 'Frozen',
        unit: 'pack',
        unitPricePaise: 9000,
        unitPriceLabel: '₹90.00',
        imageUrl:
          'https://images.unsplash.com/photo-1587735243615-c03f25aaff15?auto=format&fit=crop&w=200&h=200&q=80',
      },
      {
        id: 'i903-2',
        name: 'Ice Cream Tub Vanilla 700ml',
        qty: 1,
        consentedQty: 1,
        category: 'Frozen',
        unit: 'tub',
        unitPricePaise: 18000,
        unitPriceLabel: '₹180.00',
        imageUrl:
          'https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=200&h=200&q=80',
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
    pricingExtras: {
      deliveryFeePaise: 2000,
      packagingFeePaise: 1000,
      taxPaise: 0,
      discountPaise: 0,
    },
    originalBillPaise: 28000,
    items: [
      {
        id: 'i840-1',
        name: 'Assorted grocery pack',
        qty: 5,
        consentedQty: 5,
        category: 'Grocery',
        unit: 'pc',
        unitPricePaise: 5000,
        unitPriceLabel: '₹50.00',
        imageUrl:
          'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=200&h=200&q=80',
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

/**
 * Audits a demo fixture: item subtotal + extras must equal originalBillPaise.
 * Returns null when the fixture is missing or incomplete.
 */
export function auditDemoOrderPricing(orderId: string): {
  ok: boolean;
  itemSubtotalPaise: number;
  extrasNetPaise: number;
  originalBillPaise: number;
  computedBillPaise: number;
} | null {
  const details = getAssignedOrderDetails(orderId);
  if (!details) return null;
  let itemSubtotalPaise = 0;
  for (const item of details.items) {
    if (typeof item.unitPricePaise !== 'number' || !Number.isInteger(item.unitPricePaise)) {
      return {
        ok: false,
        itemSubtotalPaise: 0,
        extrasNetPaise: 0,
        originalBillPaise: details.originalBillPaise,
        computedBillPaise: 0,
      };
    }
    itemSubtotalPaise += item.unitPricePaise * item.qty;
  }
  const extras = details.pricingExtras;
  const extrasNetPaise =
    extras.deliveryFeePaise +
    extras.packagingFeePaise +
    extras.taxPaise -
    extras.discountPaise;
  const computedBillPaise = itemSubtotalPaise + extrasNetPaise;
  return {
    ok: computedBillPaise === details.originalBillPaise,
    itemSubtotalPaise,
    extrasNetPaise,
    originalBillPaise: details.originalBillPaise,
    computedBillPaise,
  };
}
