/**
 * Integer minor-unit money helpers (paise).
 * Avoids floating-point accounting errors for INR display strings like "₹1,250" / "₹420.50".
 */

export type Paise = number;

export function parseInrToPaise(input: string | undefined | null): Paise | null {
  if (input == null) return null;
  const cleaned = input.replace(/[₹,\s]/g, '').trim();
  if (!cleaned) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [rupeesPart, fractionPart = ''] = cleaned.split('.');
  const rupees = Number.parseInt(rupeesPart ?? '0', 10);
  const paisePart = Number.parseInt((fractionPart + '00').slice(0, 2), 10);
  if (!Number.isFinite(rupees) || !Number.isFinite(paisePart)) return null;
  return rupees * 100 + paisePart;
}

export function formatPaise(paise: Paise): string {
  const negative = paise < 0;
  const abs = Math.abs(Math.trunc(paise));
  const rupees = Math.floor(abs / 100);
  const fraction = abs % 100;
  const body = `₹${rupees.toLocaleString('en-IN')}.${String(fraction).padStart(2, '0')}`;
  return negative ? `-${body}` : body;
}

export function sumPaise(values: readonly Paise[]): Paise {
  let total = 0;
  for (const value of values) {
    total += Math.trunc(value);
  }
  return total;
}

export function isValidPositivePaise(paise: Paise | null | undefined): paise is Paise {
  return typeof paise === 'number' && Number.isInteger(paise) && paise > 0;
}
