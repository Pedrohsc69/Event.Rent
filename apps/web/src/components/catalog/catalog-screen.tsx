'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { queryCatalog } from '@/app/(workspace)/categorias-kits/actions';
import { Button } from '@/components/ui/button';
import { DataPagination } from '@/components/ui/data-pagination';
import { RecordStats } from '@/components/ui/record-stats';
import { RecordToolbar } from '@/components/ui/record-toolbar';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { usePaginatedRecords } from '@/lib/use-paginated-records';
import {
  catalogPageSizes,
  catalogQueries,
  type CatalogKind,
  type CatalogQuery,
  type CatalogResult,
} from '@/services/catalog-types';
import { CatalogDialog, type CatalogSelection } from './catalog-dialog';
import {
  catalogFailureMessage,
  catalogLabels,
  type CatalogAccessFailure,
} from './catalog-display';
import { CatalogTable } from './catalog-table';

const requestCategories = (query: CatalogQuery) =>
  queryCatalog('categories', query);
const requestKits = (query: CatalogQuery) => queryCatalog('kits', query);
const kinds = ['categories', 'kits'] as const;
const number = new Intl.NumberFormat('pt-BR');

export function CatalogScreen({
  initial,
  canQuery = false,
}: {
  initial: Record<CatalogKind, CatalogResult | { status: 'loading' }>;
  canQuery?: boolean;
}) {
  const [kind, setKind] = useState<CatalogKind>('categories');
  const [selection, setSelection] = useState<CatalogSelection>();
  const [feedback, setFeedback] = useState<
    Partial<Record<CatalogKind, string>>
  >({});
  const categories = usePaginatedRecords({
    defaultQuery: catalogQueries.categories,
    initial: initial.categories,
    enabled: canQuery,
    request: requestCategories,
  });
  const kits = usePaginatedRecords({
    defaultQuery: catalogQueries.kits,
    initial: initial.kits,
    enabled: canQuery,
    request: requestKits,
  });
  const lists = { categories, kits };
  const { query, result, loading, updateQuery, replaceResult } = lists[kind];
  const labels = catalogLabels[kind];
  const sessionLost = [categories.result.status, kits.result.status].find(
    (status) => status === 'expired' || status === 'signed-out',
  );
  const forbidden = result.status === 'forbidden';
  const data =
    canQuery && !sessionLost && !loading && result.status === 'ready'
      ? result
      : undefined;
  const preview = !canQuery && result.status === 'unavailable';
  const filtered = Boolean(query.search.trim()) || query.status !== 'all';
  const message = data
    ? filtered
      ? 'Nenhum resultado encontrado.'
      : labels.empty
    : result.status !== 'loading' && result.status !== 'ready'
      ? catalogFailureMessage[result.status]
      : undefined;

  const onAccessLost = useCallback(
    (status: CatalogAccessFailure) => {
      setSelection(undefined);
      setFeedback({});
      replaceResult({ status });
    },
    [replaceResult],
  );

  return (
    <div className="mx-auto max-w-[1440px] lg:-mt-5">
      <header>
        <h1 className="landing-title text-[28px]/9 font-semibold text-landing-ink">
          Categorias e Kits
        </h1>
        <p className="mt-2 text-sm/5">
          Organize os equipamentos da sua empresa.
        </p>
      </header>

      {sessionLost ? (
        <div className="mt-8 rounded-xl bg-white p-5 text-sm shadow-xs ring-1 ring-black/3">
          <p role="status">{catalogFailureMessage[sessionLost]}</p>
          <Link
            href="/login"
            className="mt-3 inline-block rounded-sm font-semibold text-landing-link underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-landing-blue"
          >
            Ir para o login
          </Link>
        </div>
      ) : (
        <Tabs
          value={kind}
          onValueChange={(value) => {
            if (value === 'categories' || value === 'kits') setKind(value);
          }}
          className="mt-7 sm:mt-12"
        >
          <RecordStats
            label={`Indicadores de ${labels.plural}`}
            totalLabel={labels.total}
            counts={data?.counts}
            loading={loading}
          />

          <div className="mt-7 sm:mt-12">
            <p className="mb-3 px-4 text-sm/5 text-landing-muted">
              Antes de realizar qualquer ação, observe atentamente a aba que
              está selecionada.
            </p>
            <RecordToolbar
              label={`Pesquisa e filtros de ${labels.plural}`}
              searchLabel={`Buscar ${labels.plural}`}
              placeholder={labels.search}
              createLabel={labels.create}
              className="sm:px-6"
              searchClassName="xl:max-w-none"
              query={query}
              filtersDisabled={forbidden || (!canQuery && !preview)}
              onSearch={(search) => updateQuery({ search, page: 1 })}
              onStatus={(status) => updateQuery({ status, page: 1 })}
              onClear={() =>
                updateQuery({ search: '', status: 'all', page: 1 })
              }
              onCreate={() => {
                if (!preview && !data?.canCreate) return;
                setFeedback((current) => ({ ...current, [kind]: undefined }));
                setSelection({ kind, action: 'create' });
              }}
              createDisabled={!preview && !data?.canCreate}
            />
          </div>

          <TabsList
            aria-label="Tipos de cadastro"
            className="mt-7 border-b border-slate-300 px-2.5 sm:px-6"
          >
            {kinds.map((tab) => {
              const list = lists[tab];
              const total =
                canQuery && list.result.status === 'ready'
                  ? list.result.counts.total
                  : undefined;
              return (
                <TabsTrigger
                  key={tab}
                  value={tab}
                  className="relative -mb-px min-h-12 min-w-0 border border-landing-border px-3 py-2 text-center font-semibold text-landing-muted hover:text-landing-link data-[state=active]:border-slate-400 data-[state=active]:border-b-white data-[state=active]:bg-white data-[state=active]:text-landing-blue sm:px-5 sm:text-base"
                >
                  {catalogLabels[tab].tab}
                  <span
                    aria-hidden="true"
                    className="rounded-full bg-slate-200 px-2 text-xs/4 text-inherit"
                  >
                    {total === undefined ? '—' : number.format(total)}
                  </span>
                  <span className="sr-only">
                    {total === undefined
                      ? ', total indisponível'
                      : `, ${number.format(total)} registros`}
                  </span>
                </TabsTrigger>
              );
            })}
          </TabsList>

          {kinds.map((tab) => (
            <TabsContent key={tab} value={tab}>
              {tab === kind && (
                <>
                  {feedback[kind] && (
                    <p
                      role="status"
                      className="my-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900"
                    >
                      {feedback[kind]}
                    </p>
                  )}
                  {loading && (
                    <p
                      role="status"
                      className="sr-only"
                    >{`Carregando ${labels.plural}…`}</p>
                  )}
                  <section
                    aria-label={`Resultados de ${labels.plural}`}
                    aria-busy={loading || undefined}
                    className="min-w-0 rounded-b-xl bg-white shadow-xs ring-1 ring-black/3"
                  >
                    <CatalogTable
                      kind={kind}
                      records={data?.records ?? []}
                      loading={loading}
                      message={message}
                      onAction={(action, record) => {
                        if (!data || !record.actions[action]) return;
                        setFeedback((current) => ({
                          ...current,
                          [kind]: undefined,
                        }));
                        setSelection({ kind, action, record });
                      }}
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
                      recordLabel={labels.plural}
                      pageSizes={catalogPageSizes}
                      pageSizeDisabled={forbidden || (!canQuery && !preview)}
                      query={query}
                      filteredTotal={data?.filteredTotal}
                      length={data?.records.length ?? 0}
                      busy={loading}
                      onPage={(page) => updateQuery({ page })}
                      onPageSize={(pageSize) =>
                        updateQuery({ pageSize, page: 1 })
                      }
                    />
                  </section>
                </>
              )}
            </TabsContent>
          ))}
        </Tabs>
      )}

      {!sessionLost && !forbidden && selection && (canQuery || preview) && (
        <CatalogDialog
          selection={selection}
          canQuery={canQuery}
          canSave={Boolean(data)}
          hasDescriptionField={Boolean(data?.hasDescriptionField)}
          onClose={() => setSelection(undefined)}
          onAccessLost={onAccessLost}
          onSaved={(message, savedKind) => {
            setFeedback((current) => ({ ...current, [savedKind]: message }));
            lists[savedKind].updateQuery({});
          }}
        />
      )}
    </div>
  );
}
