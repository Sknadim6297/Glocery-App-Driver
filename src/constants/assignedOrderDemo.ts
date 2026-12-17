export type DemoOrderLineItem = {
  id: string;
  name: string;
  /** Original ordered quantity — immutable source quantity. */
  qty: number;
  /** Consented / accepted qty — updated by piece review. */
  consentedQty: number;
  category: string;
  /** Display unit (pc, kg, pack, …). */
  unit?: string;
  /** Optional product image URI from the backend. */
  imageUrl?: string;
  /** Display unit price from backend data only. */
  unitPriceLabel?: string;
  /**
   * Integer unit price in paise from approved backend data only.
   * Never derive from COD totals or driver earnings.
   */
  unitPricePaise?: number;
};
