import { formatBrlCents } from './brl';
const centsPerReal = BigInt(100);
const zero = BigInt(0);
const maxQuoteCents = BigInt(999999999999);

function toSafeCents(value: bigint) {
  return value >= zero && value <= BigInt(Number.MAX_SAFE_INTEGER)
    ? Number(value)
    : undefined;
}

export function formatQuoteMoney(cents?: number) {
  return cents !== undefined && cents < 0 ? '—' : formatBrlCents(cents);
}

export function parseQuoteMoney(value: string) {
  const match = /^(\d+|\d{1,3}(?:\.\d{3})+)(?:,(\d{1,2}))?$/.exec(value.trim());
  if (!match) return undefined;
  const digits = match[1].replace(/\./g, '').replace(/^0+(?=\d)/, '');
  if (digits.length > 14) return undefined;
  const whole = BigInt(digits);
  const fraction = BigInt((match[2] ?? '').padEnd(2, '0'));
  return toSafeCents(whole * centsPerReal + fraction);
}

export function parseQuoteQuantity(value: string) {
  if (!/^\d+$/.test(value)) return undefined;
  const quantity = Number(value);
  return Number.isSafeInteger(quantity) && quantity > 0 ? quantity : undefined;
}

export function quoteSubtotal(
  quantity: number,
  unitPriceCents: number,
  days = 1,
) {
  if (
    !Number.isSafeInteger(quantity) ||
    quantity < 1 ||
    !Number.isSafeInteger(unitPriceCents) ||
    unitPriceCents < 0 ||
    !Number.isSafeInteger(days) ||
    days < 1
  )
    return undefined;
  const value = BigInt(quantity) * BigInt(unitPriceCents) * BigInt(days);
  return value > maxQuoteCents ? undefined : toSafeCents(value);
}

export function quoteTotal(subtotals: (number | undefined)[]) {
  if (!subtotals.length) return undefined;
  let total = zero;
  for (const subtotal of subtotals) {
    if (
      subtotal === undefined ||
      !Number.isSafeInteger(subtotal) ||
      subtotal < 0
    )
      return undefined;
    total += BigInt(subtotal);
  }
  return total > maxQuoteCents ? undefined : toSafeCents(total);
}
