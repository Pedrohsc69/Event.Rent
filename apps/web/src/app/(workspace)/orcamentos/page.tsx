import type { Metadata } from 'next';
import { connection } from 'next/server';
import { QuotesScreen } from '@/components/quotes/quotes-screen';
import { initialQuoteQuery, type QuotesResult } from '@/services/quote-types';
import { readQuotes } from '@/services/quotes';
import { readWorkspaceSession } from '@/services/workspace-session';

export const metadata: Metadata = { title: 'Orçamentos | EventRent' };

export default async function QuotesPage() {
  await connection();
  const session = await readWorkspaceSession();
  if (session.status !== 'authenticated') {
    return (
      <QuotesScreen key={session.status} initial={{ status: session.status }} />
    );
  }
  let initial: QuotesResult;
  try {
    initial = await readQuotes(initialQuoteQuery);
  } catch {
    initial = { status: 'error' };
  }
  return <QuotesScreen key={session.status} initial={initial} canQuery />;
}
