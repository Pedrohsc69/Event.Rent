'use server';

import { revalidatePath } from 'next/cache';
import { changeQuote, readQuotes } from '@/services/quotes';
import { readQuoteDetails } from '@/services/quotes';
import { convertQuote, readQuoteAvailability } from '@/services/reservations';
import type { QuoteChange, QuoteQuery } from '@/services/quote-types';

export async function queryQuotes({
  search,
  status,
  page,
  pageSize,
}: QuoteQuery) {
  return readQuotes({
    search: typeof search === 'string' ? search.trim() : '',
    status,
    page,
    pageSize,
  });
}

export async function submitQuote(change: QuoteChange) {
  const result = await changeQuote(change);
  if (result.status === 'success') {
    revalidatePath('/orcamentos');
    revalidatePath('/orcamentos/' + result.id);
    revalidatePath('/orcamentos/' + result.id + '/editar');
  }
  return result;
}

export async function verifyQuoteAvailability(id: string) {
  return readQuoteAvailability(id);
}

export async function submitQuoteConversion(id: string) {
  const result = await convertQuote(id).catch(
    () => ({ status: 'error' }) as const,
  );
  if (result.status === 'success') {
    revalidatePath('/reservas');
    revalidatePath('/orcamentos');
    revalidatePath('/orcamentos/' + id);
    return result;
  }
  if (result.status === 'error' || result.status === 'unavailable') {
    const quote = await readQuoteDetails(id).catch(
      () => ({ status: 'error' }) as const,
    );
    if (quote.status === 'ready' && quote.details.quote.reservationId) {
      revalidatePath('/reservas');
      revalidatePath('/orcamentos');
      revalidatePath('/orcamentos/' + id);
      return {
        status: 'success',
        id: quote.details.quote.reservationId,
      } as const;
    }
  }
  return result;
}
