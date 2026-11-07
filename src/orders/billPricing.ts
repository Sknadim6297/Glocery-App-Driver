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
import { formatPaise, sumPaise, type Paise } from '@/finance/money';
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
};

function isNonNegativeIntPaise(value: number): boolean {
  return Number.isInteger(value) && value >= 0;
}

/**
 * Calculates item subtotals when every line has an approved unit price.
 * Final payable requires known extras. Missing anything → unresolved.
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

  if (!hasRejections) {
    return {
      ...base,
      status: 'no_adjustment',
      prepaidReconciliationNeeded: false,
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

  const extras = input.extras;
  if (
    extras == null ||
    !isNonNegativeIntPaise(extras.deliveryFeePaise) ||
    !isNonNegativeIntPaise(extras.packagingFeePaise) ||
    !isNonNegativeIntPaise(extras.taxPaise) ||
    !isNonNegativeIntPaise(extras.discountPaise)
  ) {
    unresolvedReasons.push(
      'Delivery fee, packaging, tax, and discount rules are not available.',
    );
  }

  if (unresolvedReasons.length > 0) {
    return {
      status: 'unresolved',
      originalCollectAmount: input.originalCollectAmount,
      originalSubtotalPaise,
      acceptedSubtotalPaise,
      adjustmentPaise,
      unresolvedReasons,
      hasRejections: true,
      prepaidReconciliationNeeded: input.payment === 'Prepaid',
    };
  }

  const finalPayablePaise =
    (acceptedSubtotalPaise as Paise) +
    Math.trunc(extras!.deliveryFeePaise) +
    Math.trunc(extras!.packagingFeePaise) +
    Math.trunc(extras!.taxPaise) -
    Math.trunc(extras!.discountPaise);

  return {
    status: 'resolved',
    originalCollectAmount: input.originalCollectAmount,
    originalSubtotalPaise,
    acceptedSubtotalPaise,
    adjustmentPaise,
    finalPayablePaise: Math.max(0, finalPayablePaise),
    unresolvedReasons: [],
    hasRejections: true,
    prepaidReconciliationNeeded:
      input.payment === 'Prepaid' && (adjustmentPaise ?? 0) > 0,
  };
}

/** Driver-facing amount label — never presents an estimate as verified payable. */
export function resolveCollectDisplayLabel(snapshot: OrderBillSnapshot | null | undefined, fallbackCollect?: string): {
  label: string | null;
  pending: boolean;
  verifiedPayable: boolean;
} {
  if (!snapshot || snapshot.status === 'no_adjustment') {
    const label = fallbackCollect?.trim() || snapshot?.originalCollectAmount?.trim() || null;
    return { label, pending: false, verifiedPayable: Boolean(label) };
  }
  if (snapshot.status === 'all_rejected') {
    return { label: null, pending: true, verifiedPayable: false };
  }
  if (snapshot.status === 'unresolved') {
    return { label: null, pending: true, verifiedPayable: false };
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

export type PricingReadinessReport = {
  /** Current fixtures cannot verify adjusted payables without approved line prices + extras. */
  adjustedPayableReadyOnFixtures: false;
  noRejectionCodUsesOriginalCollect: true;
  blockers: readonly string[];
};

/**
 * Honest readiness report — do not treat this as business-rule approval.
 * Adjusted COD payables stay unresolved until ops supplies the listed data.
 */
export function getPricingReadinessReport(): PricingReadinessReport {
  return {
    adjustedPayableReadyOnFixtures: false,
    noRejectionCodUsesOriginalCollect: true,
    blockers: [
      'Approved per-item unitPricePaise is missing on demo fixtures.',
      'Approved delivery fee / packaging / tax / discount (pricingExtras) is missing.',
      'Opaque COD collect totals (e.g. ₹420) must not be reverse-engineered into unit prices.',
      'Merchant UPI / QR settlement credentials are not available — Scan & Pay stays LOCAL DEMO ONLY.',
    ],
  };
}
