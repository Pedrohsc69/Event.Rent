'use client';

import { Info } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import {
  queryReturnDetails,
  queryReturns,
} from '@/app/(workspace)/devolucoes/actions';
import { Button } from '@/components/ui/button';
import { DataPagination } from '@/components/ui/data-pagination';
import { RecordPeriodFilter } from '@/components/ui/record-period-filter';
import { StatCards } from '@/components/ui/record-stats';
import { RecordToolbar } from '@/components/ui/record-toolbar';
import { usePaginatedRecords } from '@/lib/use-paginated-records';
import {
  initialReturnQuery,
  returnPageSizes,
  type ReturnDetailsResult,
  type ReturnRow,
  type ReturnsResult,
} from '@/services/return-types';
import { ReturnDetailsDialog } from './return-details';
import { returnCards, returnFailures } from './return-display';
import { ReturnsTable } from './returns-table';

type Selection = {
  number?: string;
  trigger?: HTMLElement;
  details: ReturnDetailsResult | { status: 'loading' };
};

export function ReturnsScreen({
  initial,
  canQuery = false,
  linked,
}: {
  initial: ReturnsResult | { status: 'loading' };
  canQuery?: boolean;
  linked?: ReturnDetailsResult;
}) {
  const { query, result, loading, updateQuery } = usePaginatedRecords({
    defaultQuery: initialReturnQuery,
    initial,
    enabled: canQuery,
    request: queryReturns,
  });
  const title = useRef<HTMLHeadingElement>(null);
  const detailRequest = useRef(0);
  const [selection, setSelection] = useState<Selection | undefined>(() =>
    linked ? { details: linked } : undefined,
  );
  const [feedback, setFeedback] = useState('');
  const [filterVersion, setFilterVersion] = useState(0);
  const data = canQuery && result.status === 'ready' ? result : undefined;
  const rows = loading ? [] : (data?.rows ?? []);
  const loginRequired =
    result.status === 'signed-out' || result.status === 'expired';
  const filtered = Boolean(
    query.search.trim() || query.period || query.status !== 'all',
  );
  const message = data
    ? filtered
      ? 'Nenhuma devolução encontrada.'
      : 'Nenhuma devolução registrada.'
    : result.status !== 'ready' && result.status !== 'loading'
      ? returnFailures[result.status]
      : undefined;

  async function viewReturn(row: ReturnRow, trigger: HTMLElement) {
    if (!row.detailsReference) return;
    const request = ++detailRequest.current;
    setSelection({
      number: row.number,
      trigger,
      details: { status: 'loading' },
    });
    const details = await queryReturnDetails(row.detailsReference).catch(
      () => ({ status: 'error' }) as const,
    );
    if (request !== detailRequest.current) return;
    setSelection({ number: row.number, trigger, details });
    if (details.status === 'signed-out' || details.status === 'expired')
      updateQuery({});
  }

  function closeDetails() {
    detailRequest.current++;
    setSelection(undefined);
    const trigger = selection?.trigger;
    requestAnimationFrame(() =>
      (trigger?.isConnected ? trigger : title.current)?.focus(),
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] lg:-mt-8">
      <header>
        <h1
          ref={title}
          tabIndex={-1}
          className="landing-title text-[28px]/9 font-semibold text-landing-ink"
        >
          Devoluções
        </h1>
        <p className="text-sm/5">
          Registre e acompanhe as devoluções das locações da sua empresa.
        </p>
      </header>
      {loginRequired || result.status === 'forbidden' ? (
        <div className="mt-6 rounded-xl bg-white p-5 text-sm shadow-xs ring-1 ring-black/3">
          <p role="status">{message}</p>
          {loginRequired && (
            <Link
              href="/login"
              className="mt-3 inline-block font-semibold text-landing-link underline"
            >
              Ir para o login
            </Link>
          )}
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          <StatCards
            label="Indicadores de devoluções"
            cards={returnCards}
            counts={data?.counts}
            percentages={data?.percentages}
            loading={loading && !data}
            className="min-[420px]:grid-cols-2 md:grid-cols-3 [&>li]:min-h-32 [&>li>div:first-of-type]:mt-3"
          />
          <RecordToolbar
            label="Pesquisa e filtros de devoluções"
            searchLabel="Buscar devoluções"
            placeholder={
              data?.filters.search?.placeholder ??
              'Buscar devolução por nome, Nº de identificação...'
            }
            className="sm:px-6"
            searchClassName="xl:max-w-[420px]"
            query={query}
            filtersDisabled={!data}
            searchDisabled={!data?.filters.search}
            statusDisabled={!data?.filters.situations.length}
            statusOptions={data?.filters.situations ?? []}
            filterControls={
              <RecordPeriodFilter
                key={filterVersion}
                period={query.period}
                description={data?.filters.period?.description}
                onApply={(period) => updateQuery({ period, page: 1 })}
              />
            }
            createLabel="Registrar Devolução"
            createDisabled={!data}
            onCreate={() => {
              setFeedback(
                'Selecione a reserva na lista para registrar a devolução.',
              );
              updateQuery({
                status: 'awaiting',
                page: 1,
                period: undefined,
                search: '',
              });
            }}
            onSearch={(search) => updateQuery({ search, page: 1 })}
            onStatus={(status) => updateQuery({ status, page: 1 })}
            onClear={() => {
              setFilterVersion((version) => version + 1);
              updateQuery({
                search: '',
                status: 'all',
                period: undefined,
                page: 1,
              });
            }}
          />
          {feedback && (
            <p role="status" className="rounded-lg bg-slate-100 p-3 text-sm">
              {feedback}
            </p>
          )}
          {loading && (
            <p role="status" className="sr-only">
              Carregando devoluções…
            </p>
          )}
          <section
            aria-label="Resultados de devoluções"
            aria-busy={loading || undefined}
            className="min-w-0 rounded-xl bg-white shadow-xs ring-1 ring-black/3"
          >
            <ReturnsTable
              rows={rows}
              loading={loading}
              message={message}
              onView={viewReturn}
            />
            {!loading && result.status === 'error' && canQuery && (
              <div className="pb-5 text-center">
                <Button
                  type="button"
                  className="border border-landing-border bg-white text-landing-copy hover:bg-slate-50"
                  onClick={() => updateQuery({})}
                >
                  Tentar novamente
                </Button>
              </div>
            )}
            <DataPagination
              recordLabel="devoluções"
              pageSizes={returnPageSizes}
              pageSizeDisabled={!data}
              query={query}
              filteredTotal={loading ? undefined : data?.filteredTotal}
              length={rows.length}
              busy={loading}
              onPage={(page) => updateQuery({ page })}
              onPageSize={(pageSize) => updateQuery({ pageSize, page: 1 })}
            />
          </section>
          <aside className="flex items-start gap-4 rounded-xl bg-[#e5edfc] p-5 sm:gap-6 sm:px-7">
            <Info
              aria-hidden="true"
              size={18}
              className="mt-1 shrink-0 text-landing-link"
            />
            <div>
              <h2 className="text-sm font-semibold">
                Diretriz Operacional de Devoluções &amp; Vistoria Técnica
              </h2>
              <p className="text-sm/5">
                Equipamentos devolvidos em perfeitas condições retornam à
                disponibilidade. Itens com avarias ou extravios devem ser
                registrados no módulo de Ocorrências.
              </p>
            </div>
          </aside>
        </div>
      )}
      {selection && (
        <ReturnDetailsDialog
          number={selection.number}
          result={selection.details}
          onClose={closeDetails}
          onSaved={(message) => {
            closeDetails();
            setFeedback(message);
            updateQuery({ status: 'all' });
          }}
        />
      )}
    </div>
  );
}
