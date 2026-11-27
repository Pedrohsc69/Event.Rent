'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import {
  queryDeliveries,
  queryDeliveryDetails,
} from '@/app/(workspace)/entregas/actions';
import { Button } from '@/components/ui/button';
import { DataPagination } from '@/components/ui/data-pagination';
import { RecordPeriodFilter } from '@/components/ui/record-period-filter';
import { StatCards } from '@/components/ui/record-stats';
import { RecordToolbar } from '@/components/ui/record-toolbar';
import { usePaginatedRecords } from '@/lib/use-paginated-records';
import {
  deliveryPageSizes,
  initialDeliveryQuery,
  type DeliveriesResult,
  type DeliveryDetailsResult,
  type DeliveryRow,
} from '@/services/delivery-types';
import { DeliveriesTable } from './deliveries-table';
import { DeliveryDetailsDialog } from './delivery-details';
import { deliveryCards, deliveryFailures } from './delivery-display';

type Selection = {
  number?: string;
  trigger?: HTMLElement;
  details: DeliveryDetailsResult | { status: 'loading' };
};

export function DeliveriesScreen({
  initial,
  canQuery = false,
  linked,
}: {
  initial: DeliveriesResult | { status: 'loading' };
  canQuery?: boolean;
  linked?: DeliveryDetailsResult;
}) {
  const { query, result, loading, updateQuery } = usePaginatedRecords({
    defaultQuery: initialDeliveryQuery,
    initial,
    enabled: canQuery,
    request: queryDeliveries,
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
      ? 'Nenhuma entrega encontrada.'
      : 'Nenhuma entrega registrada.'
    : result.status !== 'ready' && result.status !== 'loading'
      ? deliveryFailures[result.status]
      : undefined;

  async function viewDelivery(row: DeliveryRow, trigger: HTMLElement) {
    if (!row.detailsReference) return;
    const request = ++detailRequest.current;
    setSelection({
      number: row.number,
      trigger,
      details: { status: 'loading' },
    });
    const details = await queryDeliveryDetails(row.detailsReference).catch(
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
    <div className="mx-auto max-w-[1440px] lg:-mt-6">
      <header>
        <h1
          ref={title}
          tabIndex={-1}
          className="landing-title text-[28px]/9 font-semibold text-landing-ink"
        >
          Entregas
        </h1>
        <p className="mt-2 text-sm/5">
          Registre e acompanhe as entregas das locações da sua empresa.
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
            label="Indicadores de entregas"
            totalLabel="Total de Entregas"
            cards={deliveryCards}
            counts={data?.counts}
            loading={loading && !data}
            className="min-[420px]:grid-cols-2 md:grid-cols-3"
          />
          <RecordToolbar
            label="Pesquisa e filtros de entregas"
            searchLabel="Buscar entregas"
            placeholder={
              data?.filters.search?.placeholder ??
              'Buscar entrega por número, identificação, cliente ou evento...'
            }
            className="sm:px-6"
            searchClassName="xl:max-w-[530px]"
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
            createLabel="Registrar Entrega"
            createDisabled={!data}
            onCreate={() => {
              setFeedback(
                'Selecione a reserva na lista para registrar a entrega.',
              );
              updateQuery({
                status: 'pending',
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
              Carregando entregas…
            </p>
          )}
          <section
            aria-label="Resultados de entregas"
            aria-busy={loading || undefined}
            className="min-w-0 rounded-xl bg-white shadow-xs ring-1 ring-black/3"
          >
            <DeliveriesTable
              rows={rows}
              loading={loading}
              message={message}
              onView={viewDelivery}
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
              recordLabel="entregas"
              pageSizes={deliveryPageSizes}
              pageSizeDisabled={!data}
              query={query}
              filteredTotal={loading ? undefined : data?.filteredTotal}
              length={rows.length}
              busy={loading}
              onPage={(page) => updateQuery({ page })}
              onPageSize={(pageSize) => updateQuery({ pageSize, page: 1 })}
            />
          </section>
        </div>
      )}
      {selection && (
        <DeliveryDetailsDialog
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
