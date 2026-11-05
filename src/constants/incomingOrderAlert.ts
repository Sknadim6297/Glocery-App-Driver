import type { DemoOrderRequest } from '@/constants/dashboardDemo';

/** How long each incoming offer stays actionable (true offer expiry). */
export const INCOMING_ORDER_ALERT_MS = 20_000;

/** Max IDs held in the local FIFO alert queue. */
export const INCOMING_ORDER_ALERT_MAX = 8;

/** Temporary popup-only fixture — never inserted into shared order state. */
export const POPUP_ONLY_TEST_ORDER: DemoOrderRequest = {
  id: 'TEST-POPUP-ALERT',
  pickup: 'Mayapur Bazaar Hub',
  pickupAddress: 'Main Market Complex, Mayapur',
  dropoff: 'Yoga Pith Road, Mayapur',
  distance: '2.1 km',
  payout: '₹90',
  eta: '16 min',
  payment: 'Prepaid',
  itemCount: 3,
  itemsSummary: '3 grocery items',
  status: 'Available',
};

export const POPUP_ONLY_ORDER_ID = POPUP_ONLY_TEST_ORDER.id;
