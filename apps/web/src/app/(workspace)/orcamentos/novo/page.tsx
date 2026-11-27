import type { Metadata } from 'next';
import { connection } from 'next/server';
import { QuoteEditor } from '@/components/quotes/quote-editor';
import type { QuoteEditorResult } from '@/services/quote-types';
import { readQuoteEditor } from '@/services/quotes';

export const metadata: Metadata = { title: 'Novo Orçamento | EventRent' };

export default async function NewQuotePage({
  searchParams,
}: PageProps<'/orcamentos/novo'>) {
  await connection();
  const { origem } = await searchParams;
  const source = typeof origem === 'string' ? origem : undefined;
  const mode = source ? 'duplicate' : 'create';
  const initial: QuoteEditorResult = await readQuoteEditor(
    source,
    Boolean(source),
  ).catch(() => ({
    status: 'error',
  }));
  return (
    <QuoteEditor
      initial={
        initial.status === 'ready' && initial.mode !== mode
          ? { status: 'error' }
          : initial
      }
      mode={mode}
    />
  );
}
