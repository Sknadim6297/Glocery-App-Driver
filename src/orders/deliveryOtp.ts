/**
 * Local Delivery OTP workflow (frontend-only).
 *
 * NOT production security. Independent of driver login OTP (`DEMO_OTP_CODE`).
 * Never display this code in the driver UI.
 *
 * --- Future backend contract ---
 * - Customer-side OTP generation tied to order ID at dispatch / out-for-delivery
 * - Secure SMS/WhatsApp dispatch to customer phone (server-only)
 * - Server-side verification endpoint with order ownership checks
 * - OTP TTL (e.g. 5–10 min), attempt limits, rate limiting
 * - Atomic delivery completion only after server OTP OK
 * - Audit logs: issue, attempt, success/fail, actor, device
 */

/** Length of the delivery handoff code (not login OTP). */
export const DELIVERY_OTP_LENGTH = 6;

/** Local TTL for frontend workflow testing. */
export const DELIVERY_OTP_TTL_MS = 5 * 60 * 1000;

/**
 * Controlled local verification code for workflow testing only.
 * Stored separately from login OTP. Do not render in UI.
 */
export const LOCAL_DELIVERY_OTP_CODE = '482915';

export type DeliveryOtpSession = {
  orderId: string;
  /** Opaque local code — never expose in customer/driver UI components. */
  code: string;
  issuedAt: number;
  expiresAt: number;
  consumed: boolean;
  attempts: number;
};

export type DeliveryOtpIssueInput = {
  orderId: string;
  now?: number;
  /** Override for tests only. */
  code?: string;
  ttlMs?: number;
};

export type DeliveryOtpVerifyResult =
  | { ok: true; session: DeliveryOtpSession }
  | {
      ok: false;
      reason:
        | 'missing_session'
        | 'missing_code'
        | 'incomplete'
        | 'wrong_order'
        | 'expired'
        | 'incorrect'
        | 'already_consumed';
      session: DeliveryOtpSession | null;
    };

export function issueDeliveryOtp(input: DeliveryOtpIssueInput): DeliveryOtpSession {
  const now = input.now ?? Date.now();
  const ttl = input.ttlMs ?? DELIVERY_OTP_TTL_MS;
  const code = (input.code ?? LOCAL_DELIVERY_OTP_CODE).replace(/\D/g, '').slice(0, DELIVERY_OTP_LENGTH);
  return {
    orderId: input.orderId,
    code,
    issuedAt: now,
    expiresAt: now + ttl,
    consumed: false,
    attempts: 0,
  };
}

export function normalizeDeliveryOtpInput(value: string): string {
  return value.replace(/\D/g, '').slice(0, DELIVERY_OTP_LENGTH);
}

/**
 * Verify a delivery OTP against a local session.
 * Does not mutate unless caller applies returned session (attempts / consumed).
 */
export function verifyDeliveryOtp(input: {
  session: DeliveryOtpSession | null;
  orderId: string;
  code: string;
  now?: number;
}): DeliveryOtpVerifyResult {
  const now = input.now ?? Date.now();
  const session = input.session;
  if (!session) {
    return { ok: false, reason: 'missing_session', session: null };
  }

  const nextAttempts: DeliveryOtpSession = {
    ...session,
    attempts: session.attempts + 1,
  };

  if (session.orderId !== input.orderId) {
    return { ok: false, reason: 'wrong_order', session: nextAttempts };
  }
  if (session.consumed) {
    return { ok: false, reason: 'already_consumed', session: nextAttempts };
  }
  if (now > session.expiresAt) {
    return { ok: false, reason: 'expired', session: nextAttempts };
  }

  const cleaned = normalizeDeliveryOtpInput(input.code);
  if (!cleaned) {
    return { ok: false, reason: 'missing_code', session: nextAttempts };
  }
  if (cleaned.length < DELIVERY_OTP_LENGTH) {
    return { ok: false, reason: 'incomplete', session: nextAttempts };
  }
  if (cleaned !== session.code) {
    return { ok: false, reason: 'incorrect', session: nextAttempts };
  }

  return {
    ok: true,
    session: {
      ...nextAttempts,
      consumed: true,
    },
  };
}

export function deliveryOtpErrorMessage(
  reason: Exclude<DeliveryOtpVerifyResult, { ok: true }>['reason'],
): string {
  switch (reason) {
    case 'missing_session':
      return 'Verification session expired. Close and try again.';
    case 'missing_code':
      return 'Enter the 6-digit delivery code.';
    case 'incomplete':
      return 'Enter all 6 digits.';
    case 'wrong_order':
      return 'This code does not match the active order.';
    case 'expired':
      return 'This delivery code has expired. Close and open Verify Delivery again.';
    case 'incorrect':
      return 'Incorrect delivery code. Try again.';
    case 'already_consumed':
      return 'This delivery was already verified.';
    default:
      return 'Unable to verify delivery code.';
  }
}
