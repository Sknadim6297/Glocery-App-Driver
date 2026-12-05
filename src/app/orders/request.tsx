import { Redirect } from 'expo-router';

import { NEW_ORDER_REQUEST_FALLBACK_HREF } from '@/orders/newOrderRequest';

/**
 * Legacy full-screen request route — assignments now present as an in-place modal
 * on Waiting for Orders. Keep the path for deep links / old stacks.
 */
export default function NewOrderRequestScreen() {
  return <Redirect href={NEW_ORDER_REQUEST_FALLBACK_HREF} />;
}
