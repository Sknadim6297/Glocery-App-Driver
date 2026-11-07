/**
 * Local COD ledger seed for UI testing.
 * Not live store data — used only when SEED_COD_LEDGER_FOR_TESTING is enabled.
 */

import { DEMO_ASSIGNED_STORE } from '@/constants/dutyDemo';
import {
  collectionIdForOrder,
  discrepancyIdForOrder,
  type CodLedgerSnapshot,
} from '@/finance/codLedger';

const HUB = DEMO_ASSIGNED_STORE;
const OTHER_STORE = {
  id: 'store-temple-gate-02',
  name: 'Iskcon Temple Gate',
};

function hoursAgo(hours: number, now: number): number {
  return now - hours * 60 * 60 * 1000;
}

function daysAgo(days: number, now: number): number {
  return now - days * 24 * 60 * 60 * 1000;
}

/**
 * Realistic unsettled + settled COD rows for settlement / finance testing.
 * Pending rows are selectable for partial or full handover.
 */
export function createSeedCodLedger(
  requireSettledCodBeforeCheckout = false,
  now = Date.now(),
): CodLedgerSnapshot {
  const settledId = 'codset_seed_settled_01';
  const settledAt = daysAgo(1, now);

  return {
    requireSettledCodBeforeCheckout,
    collections: [
      {
        id: collectionIdForOrder('ACR148920'),
        orderId: 'ACR148920',
        storeId: HUB.id,
        storeName: HUB.name,
        amountPaise: 125000, // ₹1,250.00
        driverEarningPaise: 6000,
        collectedAt: hoursAgo(1, now),
        collectedAtLabel: '1 hr ago',
        status: 'pending_settlement',
        settlementId: null,
      },
      {
        id: collectionIdForOrder('ACR148918'),
        orderId: 'ACR148918',
        storeId: HUB.id,
        storeName: HUB.name,
        amountPaise: 42000, // ₹420.00
        driverEarningPaise: 8500,
        collectedAt: hoursAgo(2, now),
        collectedAtLabel: '2 hr ago',
        status: 'pending_settlement',
        settlementId: null,
      },
      {
        id: collectionIdForOrder('ACR148915'),
        orderId: 'ACR148915',
        storeId: HUB.id,
        storeName: HUB.name,
        amountPaise: 89000, // ₹890.00
        driverEarningPaise: 9500,
        collectedAt: hoursAgo(4, now),
        collectedAtLabel: '4 hr ago',
        status: 'pending_settlement',
        settlementId: null,
      },
      {
        id: collectionIdForOrder('ACR148910'),
        orderId: 'ACR148910',
        storeId: HUB.id,
        storeName: HUB.name,
        amountPaise: 56000, // ₹560.00
        driverEarningPaise: 7000,
        collectedAt: hoursAgo(5, now),
        collectedAtLabel: '5 hr ago',
        status: 'pending_settlement',
        settlementId: null,
      },
      {
        // Different store — useful to verify mixed-store handover rejection
        id: collectionIdForOrder('ACR148905'),
        orderId: 'ACR148905',
        storeId: OTHER_STORE.id,
        storeName: OTHER_STORE.name,
        amountPaise: 31000, // ₹310.00
        driverEarningPaise: 6500,
        collectedAt: hoursAgo(6, now),
        collectedAtLabel: '6 hr ago',
        status: 'pending_settlement',
        settlementId: null,
      },
      {
        id: collectionIdForOrder('ACR148880'),
        orderId: 'ACR148880',
        storeId: HUB.id,
        storeName: HUB.name,
        amountPaise: 78000, // ₹780.00
        driverEarningPaise: 8000,
        collectedAt: daysAgo(1, now),
        collectedAtLabel: 'Yesterday',
        status: 'settled',
        settlementId: settledId,
      },
      {
        id: collectionIdForOrder('ACR148875'),
        orderId: 'ACR148875',
        storeId: HUB.id,
        storeName: HUB.name,
        amountPaise: 64000, // ₹640.00
        driverEarningPaise: 7500,
        collectedAt: daysAgo(1, now) - 3600_000,
        collectedAtLabel: 'Yesterday',
        status: 'settled',
        settlementId: settledId,
      },
    ],
    settlements: [
      {
        id: settledId,
        storeId: HUB.id,
        storeName: HUB.name,
        collectionIds: [
          collectionIdForOrder('ACR148880'),
          collectionIdForOrder('ACR148875'),
        ],
        orderIds: ['ACR148880', 'ACR148875'],
        totalPaise: 142000,
        orderCount: 2,
        submittedAt: settledAt - 7200_000,
        submittedAtLabel: 'Yesterday · submitted',
        status: 'settled',
        confirmedAt: settledAt - 3600_000,
        confirmedAtLabel: 'Yesterday · cashier',
        settledAt,
        settledAtLabel: 'Yesterday · settled',
      },
    ],
    discrepancies: [
      {
        id: discrepancyIdForOrder('ACR148860', 'cash_before_failed_delivery'),
        orderId: 'ACR148860',
        storeId: HUB.id,
        storeName: HUB.name,
        amountPaise: 25000, // ₹250.00
        reason: 'cash_before_failed_delivery',
        note: 'Cash recorded before return — pending reconciliation.',
        createdAt: hoursAgo(8, now),
        createdAtLabel: '8 hr ago',
        status: 'pending_reconciliation',
      },
    ],
  };
}
