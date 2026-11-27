const brl = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});
const centsPerReal = BigInt(100);
const zero = BigInt(0);

export function formatBrlCents(cents?: number | string) {
  if (
    cents === undefined ||
    (typeof cents === 'string'
      ? !/^-?\d+$/.test(cents)
      : !Number.isSafeInteger(cents))
  )
    return '—';
  const value = BigInt(cents);
  const amount = value < zero ? -value : value;
  const fraction = (amount % centsPerReal).toString().padStart(2, '0');
  const whole = amount / centsPerReal;
  return brl
    .formatToParts(value < zero ? (whole === zero ? -0 : -whole) : whole)
    .map((part) => (part.type === 'fraction' ? fraction : part.value))
    .join('');
}
