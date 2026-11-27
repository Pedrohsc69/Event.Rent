import type { Metadata } from 'next';
import { connection } from 'next/server';
import { canEditQuote } from '@/components/quotes/quote-display';
import { QuoteEditor } from '@/components/quotes/quote-editor';
import type { QuoteEditorResult } from '@/services/quote-types';
import { readQuoteEditor } from '@/services/quotes';

export const metadata: Metadata = { title: 'Editar Orçamento | EventRent' };

export default async function EditQuotePage({
  params,
}: PageProps<'/orcamentos/[id]/editar'>) {
  await connection();
  const { id } = await params;
  const initial: QuoteEditorResult = await readQuoteEditor(id).catch(() => ({
    status: 'error',
  }));
  if (
    initial.status === 'ready' &&
    (initial.mode !== 'edit' || !canEditQuote(initial.quote))
  ) {
    return (
      <QuoteEditor key={id} initial={{ status: 'forbidden' }} mode="edit" />
    );
  }
  return <QuoteEditor key={id} initial={initial} mode="edit" />;
}
