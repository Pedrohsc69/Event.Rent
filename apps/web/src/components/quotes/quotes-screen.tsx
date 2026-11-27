'use client';

import Link from 'next/link';
import { queryQuotes } from '@/app/(workspace)/orcamentos/actions';
import { Button } from '@/components/ui/button';
import { DataPagination } from '@/components/ui/data-pagination';
import { StatCards } from '@/components/ui/record-stats';
import { RecordToolbar } from '@/components/ui/record-toolbar';
import { usePaginatedRecords } from '@/lib/use-paginated-records';
import {
  initialQuoteQuery,
  quotePageSizes,
  type QuotesResult,
} from '@/services/quote-types';
import {
  quoteAccessLost,
  quoteCards,
  quoteFailureMessage,
  quoteStatusOptions,
} from './quote-display';
import { QuotesTable } from './quotes-table';

export function QuotesScreen({
  initial,
  canQuery = false,
}: {
  initial: QuotesResult | { status: 'loading' };
  canQuery?: boolean;
}) {
  const { query, result, loading, updateQuery } = usePaginatedRecords({
    defaultQuery: initialQuoteQuery,
    initial,
    enabled: canQuery,
    request: queryQuotes,
  });
  const data =
    canQuery && !loading && result.status === 'ready' ? result : undefined;
  const denied = quoteAccessLost(result.status);
  const preview = !canQuery && result.status === 'unavailable';
  const filtered = Boolean(query.search.trim()) || query.status !== 'all';
  const message = data
    ? filtered
      ? 'Nenhum orçamento encontrado.'
      : 'Nenhum orçamento cadastrado.'
    : result.status !== 'ready' && result.status !== 'loading'
      ? quoteFailureMessage[result.status]
      : undefined;

  return (
    <div className="mx-auto max-w-[1440px] lg:-mt-8">
      <header>
        <h1 className="landing-title text-[28px]/9 font-semibold text-landing-ink">
          Orçamentos
        </h1>
        <p className="mt-1 text-sm/5">
          Gerencie as propostas de locação da sua empresa com controle de
          validade e conversão.
        </p>
      </header>
      {denied ? (
        <div className="mt-6 rounded-xl bg-white p-5 text-sm shadow-xs ring-1 ring-black/3">
          <p role="status">{message}</p>
          {result.status !== 'forbidden' && (
            <Link
              href="/login"
              className="mt-3 inline-block rounded-sm font-semibold text-landing-link underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-landing-blue"
            >
              Ir para o login
            </Link>
          )}
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          <StatCards
            label="Indicadores de orçamentos"
            totalLabel="Total de Orçamentos"
            cards={quoteCards}
            counts={data?.counts}
            loading={loading}
            className="sm:grid-cols-2 xl:grid-cols-4"
          />
          <RecordToolbar
            label="Pesquisa e filtros de orçamentos"
            searchLabel="Buscar orçamentos"
            placeholder="Buscar orçamento por número, cliente ou evento..."
            createLabel="Novo Orçamento"
            createHref="/orcamentos/novo"
            className="sm:px-6"
            searchClassName="xl:max-w-[560px]"
            statusOptions={quoteStatusOptions}
            query={query}
            filtersDisabled={!canQuery && !preview}
            createDisabled={!preview && !data?.canCreate}
            onSearch={(search) => updateQuery({ search, page: 1 })}
            onStatus={(status) => updateQuery({ status, page: 1 })}
            onClear={() => updateQuery({ search: '', status: 'all', page: 1 })}
          />
          {loading && (
            <p role="status" className="sr-only">
              {filtered ? 'Filtrando orçamentos…' : 'Carregando orçamentos…'}
            </p>
          )}
          <section
            aria-label="Resultados de orçamentos"
            aria-busy={loading || undefined}
            className="min-w-0 rounded-xl bg-white shadow-xs ring-1 ring-black/3"
          >
            <QuotesTable
              quotes={data?.quotes ?? []}
              loading={loading}
              message={message}
            />
            {!loading && result.status === 'error' && canQuery && (
              <div className="pb-5 text-center">
                <Button
                  type="button"
                  onClick={() => updateQuery({})}
                  className="bg-landing-blue text-white hover:bg-landing-link"
                >
                  Tentar novamente
                </Button>
              </div>
            )}
            <DataPagination
              recordLabel="orçamentos"
              pageSizes={quotePageSizes}
              pageSizeDisabled={!canQuery && !preview}
              query={query}
              filteredTotal={data?.filteredTotal}
              length={data?.quotes.length ?? 0}
              busy={loading}
              onPage={(page) => updateQuery({ page })}
              onPageSize={(pageSize) => updateQuery({ pageSize, page: 1 })}
            />
          </section>
        </div>
      )}
    </div>
  );
}
