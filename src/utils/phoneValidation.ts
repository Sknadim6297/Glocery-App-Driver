const INDIA_MOBILE_LENGTH = 10;
const INDIA_MOBILE_PATTERN = /^[6-9]\d{9}$/;

/** Digits only, capped at 10 — suitable for controlled TextInput. */
export function sanitizeIndiaMobile(value: string): string {
  return value.replace(/\D/g, '').slice(0, INDIA_MOBILE_LENGTH);
}

/** Valid Indian mobile: 10 digits starting with 6–9. */
export function isValidIndiaMobile(value: string): boolean {
  return INDIA_MOBILE_PATTERN.test(value);
}

export function getIndiaMobileError(value: string): string | null {
  if (value.length === 0) {
    return 'Enter your mobile number.';
  }

  if (isValidIndiaMobile(value)) {
    return null;
  }

  if (value.length < INDIA_MOBILE_LENGTH) {
    return 'Enter a valid 10-digit mobile number.';
  }

  return 'Indian mobile numbers start with 6, 7, 8, or 9.';
}
