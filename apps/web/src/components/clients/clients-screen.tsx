'use client';

import Link from 'next/link';
import { useState } from 'react';
import { queryClients } from '@/app/(workspace)/clientes/actions';
import { Button } from '@/components/ui/button';
import { DataPagination } from '@/components/ui/data-pagination';
import { RecordStats } from '@/components/ui/record-stats';
import { RecordToolbar } from '@/components/ui/record-toolbar';
import { usePaginatedRecords } from '@/lib/use-paginated-records';
import {
  initialClientQuery,
  clientPageSizes,
  type ClientsResult,
} from '@/services/client-types';
import { ClientDialog, type ClientSelection } from './client-dialog';
import { clientFailureMessage } from './client-display';
import { ClientsTable } from './clients-table';

export function ClientsScreen({
  initial,
  canQuery = false,
}: {
  initial: ClientsResult | { status: 'loading' };
  canQuery?: boolean;
}) {
  const { query, result, loading, updateQuery } = usePaginatedRecords({
    defaultQuery: initialClientQuery,
    initial,
    enabled: canQuery,
    request: queryClients,
  });
  const [selection, setSelection] = useState<ClientSelection>();
  const [feedback, setFeedback] = useState('');
  const data = !loading && result.status === 'ready' ? result : undefined;
  const filtered = Boolean(query.search.trim()) || query.status !== 'all';

  let message: string | undefined;
  if (result.status === 'ready') {
    message = filtered
      ? 'Nenhum cliente encontrado para os filtros selecionados.'
      : 'Nenhum cliente cadastrado.';
  } else if (result.status !== 'loading') {
    message = clientFailureMessage[result.status];
  }

  const loginRequired =
    result.status === 'signed-out' || result.status === 'expired';
  const filtersDisabled =
    !canQuery || loginRequired || result.status === 'forbidden';

  return (
    <div className="mx-auto max-w-[1440px] lg:-mt-5">
      <header>
        <h1 className="landing-title text-[28px]/9 font-semibold text-landing-ink">
          Clientes
        </h1>
        <p className="mt-1 text-sm/5">
          Gerencie os clientes cadastrados na sua empresa, histórico de locações
          e dados de contato.
        </p>
      </header>

      <div className="mt-7 sm:mt-12">
        <RecordStats
          label="Indicadores de clientes"
          totalLabel="Total de Clientes"
          counts={data?.counts}
          loading={loading}
        />
      </div>

      <div className="mt-7 space-y-3 sm:mt-12">
        <RecordToolbar
          label="Pesquisa e filtros de clientes"
          searchLabel="Buscar clientes"
          placeholder="Buscar por nome, razão social, CPF, CNPJ ou e-mail..."
          createLabel="Novo Cliente"
          filtersDisabled={filtersDisabled}
          query={query}
          onSearch={(search) => updateQuery({ search, page: 1 })}
          onStatus={(status) => updateQuery({ status, page: 1 })}
          onClear={() => updateQuery({ search: '', status: 'all', page: 1 })}
          onCreate={() => {
            setFeedback('');
            setSelection({ action: 'create' });
          }}
          createDisabled={!data?.canCreate}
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
            {filtered ? 'Filtrando clientes…' : 'Carregando clientes…'}
          </p>
        )}

        <section
          aria-label="Resultados de clientes"
          aria-busy={loading || undefined}
          className="min-w-0 rounded-xl bg-white shadow-xs ring-1 ring-black/3"
        >
          <ClientsTable
            clients={data?.clients ?? []}
            query={query}
            loading={loading}
            message={message}
            onSort={
              data?.canSortByName
                ? () =>
                    updateQuery({
                      nameOrder: query.nameOrder === 'asc' ? 'desc' : 'asc',
                      page: 1,
                    })
                : undefined
            }
            onAction={(action, client) => {
              setFeedback('');
              setSelection({ action, client });
            }}
          />
          {!loading && loginRequired && (
            <p className="pb-5 text-center text-sm">
              <Link
                href="/login"
                className="rounded-sm font-semibold text-landing-link underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-landing-blue"
              >
                Ir para o login
              </Link>
            </p>
          )}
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
            recordLabel="clientes"
            pageSizes={clientPageSizes}
            query={query}
            pageSizeDisabled={filtersDisabled}
            filteredTotal={data?.filteredTotal}
            length={data?.clients.length ?? 0}
            busy={loading}
            onPage={(page) => updateQuery({ page })}
            onPageSize={(pageSize) => updateQuery({ pageSize, page: 1 })}
          />
        </section>
      </div>

      {selection && (
        <ClientDialog
          selection={selection}
          available={Boolean(data)}
          onClose={() => setSelection(undefined)}
          onSaved={(message) => {
            setFeedback(message);
            updateQuery({});
          }}
        />
      )}
    </div>
  );
}
