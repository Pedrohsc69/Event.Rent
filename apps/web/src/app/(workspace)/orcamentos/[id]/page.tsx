import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { QuoteDetails } from '@/components/quotes/details/quote-details';
import { hasQuoteFinancialMismatch } from '@/components/quotes/details/quote-details-display';
import type { QuoteDetailsResult } from '@/services/quote-types';
import { readQuoteDetails } from '@/services/quotes';

export const metadata: Metadata = {
  title: 'Detalhes do Orçamento | EventRent',
};

async function QuoteDetailsContent({ id }: { id: string }) {
  const result: QuoteDetailsResult = await readQuoteDetails(id).catch(() => ({
    status: 'error',
  }));
  if (result.status !== 'ready') return <QuoteDetails result={result} />;
  if (!result.details.quote.actions.view)
    return <QuoteDetails result={{ status: 'forbidden' }} />;

  const financialMismatch = hasQuoteFinancialMismatch(result.details);
  if (financialMismatch)
    console.warn(
      'Divergência nos valores persistidos de um orçamento consultado.',
    );
  return <QuoteDetails result={result} financialMismatch={financialMismatch} />;
}

export default async function QuoteDetailsPage({
  params,
}: PageProps<'/orcamentos/[id]'>) {
  await connection();
  const { id } = await params;
  return (
    <Suspense fallback={<QuoteDetails result={{ status: 'loading' }} />}>
      <QuoteDetailsContent id={id} />
    </Suspense>
  );
}
