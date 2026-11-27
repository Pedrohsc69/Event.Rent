'use client';

import { ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import {
  queryMaintenance,
  queryMaintenanceDetails,
} from '@/app/(workspace)/manutencao/actions';
import { Button } from '@/components/ui/button';
import { CreateOperationDialog } from '@/components/operations/operation-editor';
import { operationRef } from '@/services/operations-types';
import { DataPagination } from '@/components/ui/data-pagination';
import { RecordPeriodFilter } from '@/components/ui/record-period-filter';
import { StatCards } from '@/components/ui/record-stats';
import { RecordToolbar } from '@/components/ui/record-toolbar';
import { usePaginatedRecords } from '@/lib/use-paginated-records';
import {
  initialMaintenanceQuery,
  maintenancePageSizes,
  type MaintenanceDetailsResult,
  type MaintenanceResult,
} from '@/services/maintenance-types';
import { MaintenanceDetailsDialog } from './maintenance-details';
import {
  maintenanceCards,
  maintenanceFailures,
  maintenancePercentages,
} from './maintenance-display';
import { MaintenanceTable } from './maintenance-table';

type Selection = {
  id: string;
  number: string;
  trigger?: HTMLElement;
  result: MaintenanceDetailsResult | { status: 'loading' };
};

export function MaintenanceScreen({
  initial,
  canQuery = false,
  linked,
}: {
  initial: MaintenanceResult | { status: 'loading' };
  canQuery?: boolean;
  linked?: { id: string; result: MaintenanceDetailsResult };
}) {
  const { query, result, loading, updateQuery } = usePaginatedRecords({
    defaultQuery: initialMaintenanceQuery,
    initial,
    enabled: canQuery,
    request: queryMaintenance,
  });
  const title = useRef<HTMLHeadingElement>(null);
  const requestVersion = useRef(0);
  const [selection, setSelection] = useState<Selection | undefined>(
    linked && { ...linked, number: operationRef(linked.id) },
  );
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState('');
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
      ? 'Nenhuma manutenção encontrada.'
      : 'Nenhuma manutenção registrada.'
    : result.status !== 'ready' && result.status !== 'loading'
      ? maintenanceFailures[result.status]
      : undefined;

  async function viewMaintenance(
    id: string,
    number: string,
    trigger: HTMLElement,
  ) {
    const version = ++requestVersion.current;
    setSelection({ id, number, trigger, result: { status: 'loading' } });
    const details = await queryMaintenanceDetails(id).catch(
      () => ({ status: 'error' }) as const,
    );
    if (version !== requestVersion.current) return;
    setSelection({ id, number, trigger, result: details });
    if (details.status === 'signed-out' || details.status === 'expired')
      updateQuery({});
  }

  function closeDetails() {
    requestVersion.current++;
    setSelection(undefined);
    const trigger = selection?.trigger;
    requestAnimationFrame(() =>
      (trigger?.isConnected ? trigger : title.current)?.focus(),
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] lg:-mt-3">
      <header>
        <h1
          ref={title}
          tabIndex={-1}
          className="landing-title text-[28px]/9 font-semibold text-landing-ink"
        >
          Manutenção
        </h1>
        <p className="mt-1 text-sm/5">
          Gerencie as manutenções dos equipamentos da sua empresa e acompanhe
          reparos e laudos técnicos.
        </p>
      </header>
      {notice && (
        <p role="status" className="mt-3 text-sm text-emerald-800">
          {notice}
        </p>
      )}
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
            label="Indicadores de manutenção"
            cards={maintenanceCards}
            counts={data?.metrics?.counts}
            percentages={maintenancePercentages(data?.metrics)}
            loading={loading && !data}
            className="min-[420px]:grid-cols-2 [&>li]:min-h-[124px] [&>li>div:last-child]:mt-3"
          />
          <RecordToolbar
            label="Pesquisa e filtros de manutenção"
            searchLabel="Buscar manutenções"
            placeholder={
              data?.filters.search?.placeholder ??
              'Buscar por Nº de manutenção ou equipamento...'
            }
            className="sm:px-6"
            searchClassName="xl:max-w-[576px]"
            query={query}
            filtersDisabled={!data}
            searchDisabled={!data?.filters.search}
            statusDisabled={!data?.filters.situations.length}
            statusOptions={data?.filters.situations ?? []}
            createLabel="Registrar manutenção"
            onCreate={data ? () => setCreating(true) : undefined}
            filterControls={
              <RecordPeriodFilter
                key={filterVersion}
                period={query.period}
                description={data?.filters.period?.description}
                onApply={(period) => updateQuery({ period, page: 1 })}
              />
            }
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
              Carregando manutenções…
            </p>
          )}
          <section
            aria-label="Resultados de manutenção"
            aria-busy={loading || undefined}
            className="min-w-0 rounded-xl bg-white shadow-xs ring-1 ring-black/3"
          >
            <MaintenanceTable
              rows={rows}
              loading={loading}
              message={message}
              onView={viewMaintenance}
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
              recordLabel="registros"
              pageSizes={maintenancePageSizes}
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
            <ShieldCheck
              aria-hidden="true"
              size={19}
              className="mt-1 shrink-0 text-landing-link"
            />
            <div>
              <h2 className="text-base font-semibold">
                Regra Operacional de Indisponibilidade e Bloqueio
              </h2>
              <p className="mt-0.5 text-sm/5">
                Equipamentos em processo de manutenção permanecem bloqueados e
                indisponíveis para novas locações até a conclusão e liberação.
              </p>
            </div>
          </aside>
        </div>
      )}
      {selection && (
        <MaintenanceDetailsDialog
          key={selection.id}
          number={selection.number}
          result={selection.result}
          onClose={closeDetails}
          onChanged={() => {
            const trigger = selection.trigger ?? title.current;
            if (trigger)
              void viewMaintenance(selection.id, selection.number, trigger);
            updateQuery({});
          }}
        />
      )}
      {creating && (
        <CreateOperationDialog
          config={{ name: 'maintenance-create' }}
          onClose={() => setCreating(false)}
          onReview={() => {
            setCreating(false);
            updateQuery({});
          }}
          onSaved={(id) => {
            setCreating(false);
            setNotice('Manutenção registrada.');
            updateQuery({});
            if (id && title.current)
              void viewMaintenance(id, operationRef(id), title.current);
          }}
        />
      )}
    </div>
  );
}
