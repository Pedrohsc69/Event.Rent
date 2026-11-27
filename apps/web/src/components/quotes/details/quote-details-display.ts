import { quoteSubtotal, quoteTotal } from '@/lib/quote-money';
import type { QuoteDetails } from '@/services/quote-types';

const dateTime = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'America/Sao_Paulo',
});

export function formatQuoteUpdate(value?: string) {
  if (!value || !/(?:Z|[+-]\d{2}:\d{2})$/i.test(value)) return undefined;
  const instant = new Date(value);
  return Number.isNaN(instant.getTime()) ? undefined : dateTime.format(instant);
}

export function hasQuoteFinancialMismatch({
  billing,
  financialMismatch,
  items,
  quote,
}: QuoteDetails) {
  if (financialMismatch) return true;
  if (billing?.lineBasis === 'quantity-times-unit-times-days') {
    const mismatch = items.some(
      ({ quantity, unitPriceCents, billingUnits, subtotalCents }) => {
        if (
          quantity === undefined ||
          unitPriceCents === undefined ||
          billingUnits === undefined ||
          subtotalCents === undefined
        )
          return false;
        const expected = quoteSubtotal(quantity, unitPriceCents, billingUnits);
        return expected !== undefined && expected !== subtotalCents;
      },
    );
    if (mismatch) return true;
  }
  if (billing?.totalIsSumOfSubtotals && quote.totalCents !== undefined) {
    const sum = quoteTotal(items.map(({ subtotalCents }) => subtotalCents));
    return sum !== undefined && sum !== quote.totalCents;
  }
  return false;
}
