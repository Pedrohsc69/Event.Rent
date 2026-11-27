'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { queryEvents } from '@/app/(workspace)/eventos/actions';
import { Button } from '@/components/ui/button';
import { DataPagination } from '@/components/ui/data-pagination';
import { RecordStats } from '@/components/ui/record-stats';
import { RecordToolbar } from '@/components/ui/record-toolbar';
import { usePaginatedRecords } from '@/lib/use-paginated-records';
import {
  eventPageSizes,
  initialEventQuery,
  type EventResult,
} from '@/services/event-types';
import { EventDialog, type EventSelection } from './event-dialog';
import {
  eventAccessLost,
  eventFailureMessage,
  type EventAccessFailure,
} from './event-display';
import { EventsTable } from './events-table';

export function EventsScreen({
  initial,
  canQuery = false,
}: {
  initial: EventResult | { status: 'loading' };
  canQuery?: boolean;
}) {
  const { query, result, loading, updateQuery, replaceResult } =
    usePaginatedRecords({
      defaultQuery: initialEventQuery,
      initial,
      enabled: canQuery,
      request: queryEvents,
    });
  const [selection, setSelection] = useState<EventSelection>();
  const [feedback, setFeedback] = useState('');
  const onAccessLost = useCallback(
    (status: EventAccessFailure) => {
      setSelection(undefined);
      setFeedback('');
      replaceResult({ status });
    },
    [replaceResult],
  );

  const denied = eventAccessLost(result.status);
  const data =
    canQuery && !loading && result.status === 'ready' ? result : undefined;
  const preview = !canQuery && result.status === 'unavailable';
  const filtered = Boolean(query.search.trim()) || query.status !== 'all';
  const canCreate = preview || Boolean(data?.canCreate);
  const message = data
    ? filtered
      ? 'Nenhum evento encontrado.'
      : 'Nenhum evento cadastrado.'
    : result.status !== 'loading' && result.status !== 'ready'
      ? eventFailureMessage[result.status]
      : undefined;

  return (
    <div className="mx-auto max-w-[1440px] lg:-mt-8">
      <header>
        <h1 className="landing-title text-[28px]/9 font-semibold text-landing-ink">
          Eventos
        </h1>
        <p className="mt-1 text-sm/5">
          Gerencie os eventos relacionados às locações da sua empresa.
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
          <RecordStats
            label="Indicadores de eventos"
            totalLabel="Total de Eventos"
            counts={data?.counts}
            loading={loading}
          />
          <RecordToolbar
            label="Pesquisa e filtros de eventos"
            searchLabel="Buscar eventos"
            placeholder="Buscar evento por nome..."
            createLabel="Novo Evento"
            className="sm:px-6"
            searchClassName="xl:max-w-none"
            query={query}
            filtersDisabled={!canQuery && !preview}
            onSearch={(search) => updateQuery({ search, page: 1 })}
            onStatus={(status) => updateQuery({ status, page: 1 })}
            onClear={() => updateQuery({ search: '', status: 'all', page: 1 })}
            onCreate={() => {
              if (!canCreate) return;
              setFeedback('');
              setSelection({ action: 'create' });
            }}
            createDisabled={!canCreate}
          />
          {feedback && (
            <p
              role="status"
              className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900"
            >
              {feedback}
            </p>
          )}
          {loading && (
            <p role="status" className="sr-only">
              {filtered ? 'Filtrando eventos…' : 'Carregando eventos…'}
            </p>
          )}
          <section
            aria-label="Resultados de eventos"
            aria-busy={loading || undefined}
            className="min-w-0 rounded-xl bg-white shadow-xs ring-1 ring-black/3"
          >
            <EventsTable
              events={data?.events ?? []}
              loading={loading}
              message={message}
              onAction={(action, event) => {
                if (!data || !event.actions[action]) return;
                setFeedback('');
                setSelection({ action, event });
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
              recordLabel="eventos"
              pageSizes={eventPageSizes}
              pageSizeDisabled={!canQuery && !preview}
              query={query}
              filteredTotal={data?.filteredTotal}
              length={data?.events.length ?? 0}
              busy={loading}
              onPage={(page) => updateQuery({ page })}
              onPageSize={(pageSize) => updateQuery({ pageSize, page: 1 })}
            />
          </section>
        </div>
      )}
      {!denied && selection && (canQuery || preview) && (
        <EventDialog
          selection={selection}
          canQuery={canQuery}
          canSave={Boolean(data)}
          onClose={() => setSelection(undefined)}
          onAccessLost={onAccessLost}
          onSaved={(message) => {
            setFeedback(message);
            updateQuery({});
          }}
        />
      )}
    </div>
  );
}
