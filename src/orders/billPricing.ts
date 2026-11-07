/**
 * Pure integer-paise bill calculator for piece-review adjustments.
 *
 * Never invents unit prices, fee/tax/discount rules, or a verified payable
 * when required components are missing.
 */

import type {
  DemoPaymentType,
  OrderBillSnapshot,
  OrderPricingExtras,
} from '@/constants/dashboardDemo';
import { formatPaise, parseInrToPaise, sumPaise, type Paise } from '@/finance/money';
import { rejectedQuantity } from '@/orders/itemRejection';

export type BillLineInput = {
  id: string;
  orderedQuantity: number;
  acceptedQuantity: number;
  /** null/undefined = missing approved unit price — do not invent. */
  unitPricePaise: number | null | undefined;
};

export type CalculateOrderBillInput = {
  lines: readonly BillLineInput[];
  /**
   * Explicit fee/tax/discount set. null/undefined means rules are unknown.
   * Do not pass fabricated zeros unless ops provided them.
   */
  extras: OrderPricingExtras | null | undefined;
  payment: DemoPaymentType;
  /** Preserved original COD collect label. */
  originalCollectAmount?: string;
  /** Auditable fixture original bill (prepaid / COD). */
  originalBillPaise?: number | null;
};

function isNonNegativeIntPaise(value: number): boolean {
  return Number.isInteger(value) && value >= 0;
}

function extrasAreComplete(extras: OrderPricingExtras | null | undefined): extras is OrderPricingExtras {
  return (
    extras != null &&
    isNonNegativeIntPaise(extras.deliveryFeePaise) &&
    isNonNegativeIntPaise(extras.packagingFeePaise) &&
    isNonNegativeIntPaise(extras.taxPaise) &&
    isNonNegativeIntPaise(extras.discountPaise)
  );
}

function extrasNetPaise(extras: OrderPricingExtras): Paise {
  return (
    Math.trunc(extras.deliveryFeePaise) +
    Math.trunc(extras.packagingFeePaise) +
    Math.trunc(extras.taxPaise) -
    Math.trunc(extras.discountPaise)
  );
}

/**
 * Calculates item subtotals when every line has an approved unit price.
 * Final payable requires known extras. Missing anything → unresolved (when adjusted).
 */
export function calculateOrderBill(input: CalculateOrderBillInput): OrderBillSnapshot {
  const lines = input.lines;
  const hasRejections = lines.some(
    (line) => rejectedQuantity(line.orderedQuantity, line.acceptedQuantity) > 0,
  );
  const allRejected =
    lines.length > 0 &&
    lines.every((line) => Math.trunc(line.acceptedQuantity) <= 0);

  const base: OrderBillSnapshot = {
    status: 'no_adjustment',
    originalCollectAmount: input.originalCollectAmount,
    unresolvedReasons: [],
    hasRejections,
    prepaidReconciliationNeeded: false,
  };

  if (allRejected) {
    return {
      ...base,
      status: 'all_rejected',
      unresolvedReasons: ['All items rejected — successful delivery is blocked.'],
      prepaidReconciliationNeeded: input.payment === 'Prepaid',
    };
  }

  const unresolvedReasons: string[] = [];
  const missingPriceIds: string[] = [];
  for (const line of lines) {
    const price = line.unitPricePaise;
    if (price == null || !isNonNegativeIntPaise(price)) {
      missingPriceIds.push(line.id);
    }
  }
  if (missingPriceIds.length > 0) {
    unresolvedReasons.push('Unit prices missing for one or more items.');
  }

  let originalSubtotalPaise: Paise | undefined;
  let acceptedSubtotalPaise: Paise | undefined;
  let adjustmentPaise: Paise | undefined;

  if (missingPriceIds.length === 0) {
    const originalParts: Paise[] = [];
    const acceptedParts: Paise[] = [];
    for (const line of lines) {
      const unit = Math.trunc(line.unitPricePaise as number);
      const ordered = Math.max(0, Math.trunc(line.orderedQuantity));
      const accepted = Math.max(0, Math.min(ordered, Math.trunc(line.acceptedQuantity)));
      originalParts.push(unit * ordered);
      acceptedParts.push(unit * accepted);
    }
    originalSubtotalPaise = sumPaise(originalParts);
    acceptedSubtotalPaise = sumPaise(acceptedParts);
    adjustmentPaise = originalSubtotalPaise - acceptedSubtotalPaise;
  }

  const extrasComplete = extrasAreComplete(input.extras);
  if (!extrasComplete) {
    unresolvedReasons.push(
      'Delivery fee, packaging, tax, and discount rules are not available.',
    );
  }

  // Opaque COD path: no rejections and incomplete line pricing — use original collect.
  if (!hasRejections && missingPriceIds.length > 0) {
    return {
      ...base,
      status: 'no_adjustment',
      unresolvedReasons: [],
      prepaidReconciliationNeeded: false,
    };
  }

  if (!hasRejections && !extrasComplete && missingPriceIds.length === 0) {
    // Prices exist but extras missing — cannot verify itemized original bill.
    if (input.originalCollectAmount?.trim()) {
      return {
        ...base,
        status: 'no_adjustment',
        originalSubtotalPaise,
        acceptedSubtotalPaise,
        adjustmentPaise: 0,
        unresolvedReasons: [],
        prepaidReconciliationNeeded: false,
      };
    }
    return {
      status: 'unresolved',
      originalCollectAmount: input.originalCollectAmount,
      originalSubtotalPaise,
      acceptedSubtotalPaise,
      adjustmentPaise: 0,
      unresolvedReasons,
      hasRejections: false,
      prepaidReconciliationNeeded: false,
    };
  }

  if (unresolvedReasons.length > 0) {
    return {
      status: hasRejections || !input.originalCollectAmount?.trim() ? 'unresolved' : 'unresolved',
      originalCollectAmount: input.originalCollectAmount,
      originalSubtotalPaise,
      acceptedSubtotalPaise,
      adjustmentPaise,
      unresolvedReasons,
      hasRejections,
      prepaidReconciliationNeeded: input.payment === 'Prepaid' && hasRejections,
    };
  }

  const finalPayablePaise = Math.max(
    0,
    (acceptedSubtotalPaise as Paise) + extrasNetPaise(input.extras!),
  );

  // No-rejection audited bill must reconcile with COD collect / fixture original.
  if (!hasRejections) {
    const collectPaise = parseInrToPaise(input.originalCollectAmount);
    const fixtureOriginal =
      typeof input.originalBillPaise === 'number' && Number.isInteger(input.originalBillPaise)
        ? input.originalBillPaise
        : null;
    if (collectPaise != null && collectPaise !== finalPayablePaise) {
      return {
        status: 'unresolved',
        originalCollectAmount: input.originalCollectAmount,
        originalSubtotalPaise,
        acceptedSubtotalPaise,
        adjustmentPaise: 0,
        unresolvedReasons: [
          'Original collect amount does not reconcile with priced items and fees.',
        ],
        hasRejections: false,
        prepaidReconciliationNeeded: false,
      };
    }
    if (fixtureOriginal != null && fixtureOriginal !== finalPayablePaise) {
      return {
        status: 'unresolved',
        originalCollectAmount: input.originalCollectAmount,
        originalSubtotalPaise,
        acceptedSubtotalPaise,
        adjustmentPaise: 0,
        unresolvedReasons: [
          'Fixture original bill does not reconcile with priced items and fees.',
        ],
        hasRejections: false,
        prepaidReconciliationNeeded: false,
      };
    }
    return {
      status: 'no_adjustment',
      originalCollectAmount: input.originalCollectAmount,
      originalSubtotalPaise,
      acceptedSubtotalPaise,
      adjustmentPaise: 0,
      finalPayablePaise,
      unresolvedReasons: [],
      hasRejections: false,
      prepaidReconciliationNeeded: false,
    };
  }

  return {
    status: 'resolved',
    originalCollectAmount: input.originalCollectAmount,
    originalSubtotalPaise,
    acceptedSubtotalPaise,
    adjustmentPaise,
    finalPayablePaise,
    unresolvedReasons: [],
    hasRejections: true,
    prepaidReconciliationNeeded:
      input.payment === 'Prepaid' && (adjustmentPaise ?? 0) > 0,
  };
}

/** Driver-facing amount label — never presents an estimate as verified payable. */
export function resolveCollectDisplayLabel(
  snapshot: OrderBillSnapshot | null | undefined,
  fallbackCollect?: string,
): {
  label: string | null;
  pending: boolean;
  verifiedPayable: boolean;
} {
  if (!snapshot) {
    const label = fallbackCollect?.trim() || null;
    return { label, pending: false, verifiedPayable: Boolean(label) };
  }
  if (snapshot.status === 'all_rejected') {
    return { label: null, pending: true, verifiedPayable: false };
  }
  if (snapshot.status === 'unresolved') {
    return { label: null, pending: true, verifiedPayable: false };
  }
  if (snapshot.finalPayablePaise != null) {
    return {
      label: formatPaise(snapshot.finalPayablePaise),
      pending: false,
      verifiedPayable: true,
    };
  }
  if (snapshot.status === 'no_adjustment') {
    const label = fallbackCollect?.trim() || snapshot.originalCollectAmount?.trim() || null;
    return { label, pending: false, verifiedPayable: Boolean(label) };
  }
  if (snapshot.status === 'resolved' && snapshot.finalPayablePaise != null) {
    return {
      label: formatPaise(snapshot.finalPayablePaise),
      pending: false,
      verifiedPayable: true,
    };
  }
  return { label: null, pending: true, verifiedPayable: false };
}

/** Receipt / payment-method breakdown from an authoritative bill snapshot. */
export type PaymentBillBreakdown = {
  originalItemTotalPaise: number | null;
  rejectedDeductionPaise: number | null;
  deliveryFeePaise: number | null;
  packagingFeePaise: number | null;
  taxPaise: number | null;
  discountPaise: number | null;
  netTotalPaise: number | null;
  dueAmountPaise: number | null;
  pricingAvailable: boolean;
  pricingUnavailableMessage: string | null;
};

export function buildPaymentBillBreakdown(
  snapshot: OrderBillSnapshot | null | undefined,
  extras: OrderPricingExtras | null | undefined,
  options?: { paymentSatisfied?: boolean },
): PaymentBillBreakdown {
  if (!snapshot || snapshot.status === 'all_rejected') {
    return {
      originalItemTotalPaise: snapshot?.originalSubtotalPaise ?? null,
      rejectedDeductionPaise: snapshot?.adjustmentPaise ?? null,
      deliveryFeePaise: null,
      packagingFeePaise: null,
      taxPaise: null,
      discountPaise: null,
      netTotalPaise: null,
      dueAmountPaise: null,
      pricingAvailable: false,
      pricingUnavailableMessage:
        snapshot?.status === 'all_rejected'
          ? 'All items rejected — successful delivery is blocked.'
          : 'Pricing unavailable — contact support',
    };
  }
  if (snapshot.status === 'unresolved' || snapshot.finalPayablePaise == null) {
    return {
      originalItemTotalPaise: snapshot.originalSubtotalPaise ?? null,
      rejectedDeductionPaise: snapshot.adjustmentPaise ?? null,
      deliveryFeePaise: extrasAreComplete(extras) ? extras.deliveryFeePaise : null,
      packagingFeePaise: extrasAreComplete(extras) ? extras.packagingFeePaise : null,
      taxPaise: extrasAreComplete(extras) ? extras.taxPaise : null,
      discountPaise: extrasAreComplete(extras) ? extras.discountPaise : null,
      netTotalPaise: null,
      dueAmountPaise: null,
      pricingAvailable: false,
      pricingUnavailableMessage: 'Pricing unavailable — contact support',
    };
  }
  const paid = options?.paymentSatisfied === true;
  return {
    originalItemTotalPaise: snapshot.originalSubtotalPaise ?? null,
    rejectedDeductionPaise: snapshot.adjustmentPaise ?? 0,
    deliveryFeePaise: extrasAreComplete(extras) ? extras.deliveryFeePaise : null,
    packagingFeePaise: extrasAreComplete(extras) ? extras.packagingFeePaise : null,
    taxPaise: extrasAreComplete(extras) ? extras.taxPaise : null,
    discountPaise: extrasAreComplete(extras) ? extras.discountPaise : null,
    netTotalPaise: snapshot.finalPayablePaise,
    dueAmountPaise: paid ? 0 : snapshot.finalPayablePaise,
    pricingAvailable: true,
    pricingUnavailableMessage: null,
  };
}

export type PricingReadinessReport = {
  adjustedPayableReadyOnFixtures: boolean;
  noRejectionCodUsesOriginalCollect: true;
  blockers: readonly string[];
};

/**
 * Honest readiness report for demo fixtures.
 * Scan & Pay remains LOCAL DEMO ONLY (no real UPI credentials).
 */
export function getPricingReadinessReport(): PricingReadinessReport {
  return {
    adjustedPayableReadyOnFixtures: true,
    noRejectionCodUsesOriginalCollect: true,
    blockers: [
      'Merchant UPI / QR settlement credentials are not available — Scan & Pay stays LOCAL DEMO ONLY.',
    ],
  };
}
