/**
 * Store-duty COD checkout policy (local frontend only).
 * Kept separate from preview/session helpers so edits here do not
 * Fast-Refresh invalidate DemoSessionContext.
 */
export const REQUIRE_SETTLED_COD_BEFORE_CHECKOUT = false;

/**
 * When true, COD ledger starts with local seed collections/settlements
 * so COD Settlement and Finance screens are testable without completing deliveries.
 * Turn off for empty-ledger flows.
 */
export const SEED_COD_LEDGER_FOR_TESTING = true;
