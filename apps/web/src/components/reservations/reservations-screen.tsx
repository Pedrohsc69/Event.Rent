'use client';

import { ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import {
  queryReservationDetails,
  queryReservations,
} from '@/app/(workspace)/reservas/actions';
import { Button } from '@/components/ui/button';
import { DataPagination } from '@/components/ui/data-pagination';
import { RecordPeriodFilter } from '@/components/ui/record-period-filter';
import { StatCards } from '@/components/ui/record-stats';
import { RecordToolbar } from '@/components/ui/record-toolbar';
import { usePaginatedRecords } from '@/lib/use-paginated-records';
import {
  initialReservationQuery,
  reservationPageSizes,
  type ReservationDetailsResult,
  type ReservationRow,
  type ReservationsResult,
} from '@/services/reservation-types';
import {
  ReservationCancelDialog,
  ReservationDetailsDialog,
} from './reservation-dialog';
import {
  canCancelReservation,
  reservationAccessLost,
  reservationCards,
  reservationFailures,
} from './reservation-display';
import { ReservationsTable } from './reservations-table';

type Selection = {
  row: ReservationRow;
  action: 'view' | 'cancel';
  trigger: HTMLElement;
};

export function ReservationsScreen({
  initial,
  canQuery = false,
  linked,
}: {
  initial: ReservationsResult | { status: 'loading' };
  canQuery?: boolean;
  linked?: ReservationDetailsResult;
}) {
  const { query, result, loading, updateQuery } = usePaginatedRecords({
    defaultQuery: initialReservationQuery,
    initial,
    enabled: canQuery,
    request: queryReservations,
  });
  const title = useRef<HTMLHeadingElement>(null);
  const detailRequest = useRef(0);
  const [selection, setSelection] = useState<Selection>();
  const [linkedOpen, setLinkedOpen] = useState(Boolean(linked));
  const [details, setDetails] = useState<
    ReservationDetailsResult | { status: 'loading' }
  >(linked ?? { status: 'loading' });
  const [feedback, setFeedback] = useState('');
  const [filterVersion, setFilterVersion] = useState(0);
  const data = canQuery && result.status === 'ready' ? result : undefined;
  const rows = loading ? [] : (data?.rows ?? []);
  const denied = reservationAccessLost(result.status);
  const filtered = Boolean(
    query.search.trim() || query.period || query.status !== 'all',
  );
  const message = data
    ? filtered
      ? 'Nenhuma reserva encontrada.'
      : 'Nenhuma reserva registrada.'
    : result.status !== 'ready' && result.status !== 'loading'
      ? reservationFailures[result.status]
      : undefined;

  function closeSelection() {
    detailRequest.current++;
    setSelection(undefined);
    setLinkedOpen(false);
    const trigger = selection?.trigger;
    requestAnimationFrame(() =>
      (trigger?.isConnected ? trigger : title.current)?.focus(),
    );
  }

  async function select(
    row: ReservationRow,
    action: Selection['action'],
    trigger: HTMLElement,
  ) {
    if (
      action === 'cancel'
        ? !canCancelReservation(row, Boolean(data?.canCancel))
        : !row.permissions.view
    )
      return;
    setSelection({ row, action, trigger });
    setLinkedOpen(false);
    if (action === 'cancel') return;
    setDetails({ status: 'loading' });
    const request = ++detailRequest.current;
    const response = await queryReservationDetails(row.id).catch(
      () => ({ status: 'error' }) as const,
    );
    if (request !== detailRequest.current) return;
    setDetails(response);
    if (response.status === 'signed-out' || response.status === 'expired')
      updateQuery({});
  }

  return (
    <div className="mx-auto max-w-[1440px] lg:-mt-7">
      <header>
        <h1
          ref={title}
          tabIndex={-1}
          className="landing-title text-[28px]/9 font-semibold text-landing-ink"
        >
          Reservas / Locações
        </h1>
        <p className="mt-1 text-sm/5">
          Acompanhe as locações programadas da empresa geradas a partir de
          orçamentos aprovados.
        </p>
      </header>
      {denied ? (
        <div className="mt-6 rounded-xl bg-white p-5 text-sm shadow-xs ring-1 ring-black/3">
          <p role="status">{message}</p>
          {result.status !== 'forbidden' && (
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
            label="Indicadores de reservas"
            totalLabel="Total Registradas"
            cards={reservationCards}
            counts={data?.counts}
            loading={loading && !data}
            className="min-[420px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 [&>li]:min-h-33 [&>li]:p-4"
          />
          <RecordToolbar
            label="Pesquisa e filtros de reservas"
            searchLabel="Buscar reservas"
            placeholder={
              data?.filters.search?.placeholder ??
              'Buscar reservas por número, cliente ou evento...'
            }
            className="sm:px-6"
            searchClassName="xl:max-w-[411px]"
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
            query={query}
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
          {loading && (
            <p role="status" className="sr-only">
              Carregando reservas…
            </p>
          )}
          {feedback && (
            <p
              role="status"
              className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
            >
              {feedback}
            </p>
          )}
          <section
            aria-label="Resultados de reservas"
            aria-busy={loading || undefined}
            className="min-w-0 rounded-xl bg-white shadow-xs ring-1 ring-black/3"
          >
            <ReservationsTable
              rows={rows}
              loading={loading}
              message={message}
              canCancel={Boolean(data?.canCancel)}
              onSelect={select}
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
              recordLabel="reservas / locações"
              pageSizes={reservationPageSizes}
              pageSizeDisabled={!data}
              query={query}
              filteredTotal={loading ? undefined : data?.filteredTotal}
              length={rows.length}
              busy={loading}
              onPage={(page) => updateQuery({ page })}
              onPageSize={(pageSize) => updateQuery({ pageSize, page: 1 })}
            />
          </section>
          <aside className="flex items-start gap-3 rounded-xl bg-[#e5edfc] p-4">
            <ShieldCheck
              aria-hidden="true"
              size={19}
              className="shrink-0 text-landing-link"
            />
            <div>
              <h2 className="text-base font-semibold">
                Regra de Reserva e Cancelamento
              </h2>
              <p className="text-xs/4">
                A criação da reserva parte de um orçamento aprovado com
                verificação de disponibilidade. O cancelamento só é permitido
                antes da entrega dos equipamentos.
              </p>
            </div>
          </aside>
        </div>
      )}
      {(selection?.action === 'view' || linkedOpen) && (
        <ReservationDetailsDialog
          number={
            selection?.row.number ??
            (details.status === 'ready'
              ? details.details.reservation.number
              : undefined)
          }
          result={details}
          onClose={closeSelection}
          onUpdated={setDetails}
        />
      )}
      {selection?.action === 'cancel' && (
        <ReservationCancelDialog
          id={selection.row.id}
          number={selection.row.number}
          onClose={closeSelection}
          onRefresh={() => updateQuery({})}
          onSuccess={() => {
            closeSelection();
            setFeedback('Reserva cancelada com sucesso.');
            updateQuery({});
          }}
        />
      )}
    </div>
  );
}
