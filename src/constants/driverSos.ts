/**
 * SOS configuration for driver check-in / duty screens.
 * Never invent emergency phone numbers. Prefer the in-app Support help route.
 */

export type SosAction =
  | { enabled: true; kind: 'support'; href: '/support' }
  | { enabled: false; kind: 'disabled'; reason: 'unconfigured' };

/**
 * Configured help action for SOS.
 * Tel-based emergency dialing is intentionally not enabled without a verified number.
 */
export function resolveSosAction(): SosAction {
  return {
    enabled: true,
    kind: 'support',
    href: '/support',
  };
}
