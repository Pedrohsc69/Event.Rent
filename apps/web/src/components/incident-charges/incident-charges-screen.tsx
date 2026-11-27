'use client';

import { Info } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState } from 'react';
import {
  queryCharges,
  queryControlDetails,
  queryIncidents,
} from '@/app/(workspace)/ocorrencias-cobrancas/actions';
import { Button } from '@/components/ui/button';
import { CreateOperationDialog } from '@/components/operations/operation-editor';
import { operationRef, operationalOrigin } from '@/services/operations-types';
import { DataPagination } from '@/components/ui/data-pagination';
import { RecordPeriodFilter } from '@/components/ui/record-period-filter';
import { StatCards } from '@/components/ui/record-stats';
import {
  RecordFilterSelect,
  RecordToolbar,
} from '@/components/ui/record-toolbar';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { usePaginatedRecords } from '@/lib/use-paginated-records';
import { cn } from '@/lib/utils';
import {
  controlPageSizes,
  initialControlQueries,
  type ChargeRow,
  type ControlDetailsResult,
  type ControlRecordsResult,
  type ControlReference,
  type ControlTab,
  type IncidentRow,
} from '@/services/incident-charge-types';
import { ControlDetailsDialog } from './control-details';
import { controlFailureMessage, controlTabs } from './control-display';
import {
  ChargesTable,
  IncidentsTable,
  type OpenControlDetails,
} from './control-table';

type Initial<Row> = ControlRecordsResult<Row> | { status: 'loading' };
type Selection = {
  reference: ControlReference;
  number: string;
  trigger?: HTMLElement;
  result: ControlDetailsResult | { status: 'loading' };
};

export function IncidentChargesScreen({
  initialIncidents,
  initialCharges,
  canQuery = false,
  linked,
  preliminaryReservation,
}: {
  initialIncidents: Initial<IncidentRow>;
  initialCharges: Initial<ChargeRow>;
  canQuery?: boolean;
  linked?: { reference: ControlReference; result: ControlDetailsResult };
  preliminaryReservation?: string;
}) {
  const [tab, setTab] = useState<ControlTab>(
    linked?.reference.tab ?? 'incidents',
  );
  const [creating, setCreating] = useState(Boolean(preliminaryReservation));
  const [notice, setNotice] = useState('');
  const [filterVersion, setFilterVersion] = useState(0);
  const incidents = usePaginatedRecords({
    defaultQuery: initialControlQueries.incidents,
    initial: initialIncidents,
    enabled: canQuery,
    request: queryIncidents,
  });
  const charges = usePaginatedRecords({
    defaultQuery: initialControlQueries.charges,
    initial: initialCharges,
    enabled: canQuery,
    request: queryCharges,
  });
  const states = { incidents, charges };
  const current = states[tab];
  const active = controlTabs[tab];
  const { result, query, loading, updateQuery } = current;
  const data = canQuery && result.status === 'ready' ? result : undefined;
  const loginStatus = [incidents.result.status, charges.result.status].find(
    (status) => status === 'signed-out' || status === 'expired',
  );
  const loginRequired = Boolean(loginStatus);
  const accessDenied = loginRequired || result.status === 'forbidden';
  const filtered = Boolean(
    query.search.trim() ||
    query.kind !== 'all' ||
    query.status !== 'all' ||
    query.period ||
    (query.origin && query.origin !== 'all') ||
    (query.confirmed && query.confirmed !== 'all'),
  );
  const message = loginStatus
    ? controlFailureMessage(loginStatus, tab)
    : data
      ? filtered
        ? active.noMatch
        : active.empty
      : result.status !== 'loading' && result.status !== 'ready'
        ? controlFailureMessage(result.status, tab)
        : undefined;
  const [selection, setSelection] = useState<Selection | undefined>(
    linked && { ...linked, number: operationRef(linked.reference.id) },
  );
  const requestVersion = useRef(0);
  const title = useRef<HTMLHeadingElement>(null);

  const openDetails: OpenControlDetails = async (
    reference,
    number,
    trigger,
  ) => {
    const version = ++requestVersion.current;
    const entry = { reference, number, trigger: selection?.trigger ?? trigger };
    setSelection({ ...entry, result: { status: 'loading' } });
    const details = await queryControlDetails(reference).catch(
      () => ({ status: 'error' }) as const,
    );
    if (version !== requestVersion.current) return;
    setSelection({ ...entry, result: details });
    if (details.status === 'signed-out' || details.status === 'expired') {
      incidents.updateQuery({});
      charges.updateQuery({});
    }
  };

  function closeDetails() {
    requestVersion.current++;
    setSelection(undefined);
    const trigger = selection?.trigger;
    requestAnimationFrame(() =>
      (trigger?.isConnected ? trigger : title.current)?.focus(),
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] lg:-mt-7">
      <header>
        <h1
          ref={title}
          tabIndex={-1}
          className="landing-title text-[28px]/9 font-semibold text-landing-ink"
        >
          Ocorrências e Cobranças
        </h1>
        <p className="mt-2 text-sm/5">
          Organize os equipamentos da sua empresa e registre inconformidades e
          taxas adicionais de locação.
        </p>
      </header>
      {notice && (
        <p role="status" className="mt-3 text-sm text-emerald-800">
          {notice}
        </p>
      )}
      <Tabs
        value={tab}
        onValueChange={(value) => {
          if (value === 'incidents' || value === 'charges') setTab(value);
        }}
        className="mt-6 min-w-0"
      >
        {!accessDenied && (
          <div className="space-y-6">
            <StatCards
              label={`Indicadores de ${active.label.toLowerCase()}`}
              totalLabel={active.total}
              cards={active.cards}
              counts={data?.counts}
              loading={loading && !data}
              className={cn(
                'min-[420px]:grid-cols-2',
                tab === 'incidents' ? 'xl:grid-cols-4' : 'md:grid-cols-3',
              )}
            />
            <RecordToolbar
              label={`Pesquisa e filtros de ${active.label.toLowerCase()}`}
              searchLabel={`Buscar ${active.label.toLowerCase()}`}
              placeholder={
                data?.filters.search?.placeholder ?? active.placeholder
              }
              className="sm:px-6"
              searchClassName="xl:max-w-[575px]"
              query={{ search: query.search, status: query.kind }}
              filtersDisabled={!data}
              searchDisabled={!data?.filters.search}
              statusDisabled={!data?.filters.kinds.length}
              statusOptions={data?.filters.kinds ?? []}
              statusLabel={
                tab === 'incidents' ? 'Filtrar por tipo' : 'Filtrar por motivo'
              }
              statusAllLabel={
                tab === 'incidents' ? 'Todos os Tipos' : 'Todos os Motivos'
              }
              createLabel={
                tab === 'incidents'
                  ? 'Registrar ocorrência preliminar'
                  : undefined
              }
              onCreate={
                tab === 'incidents' && data
                  ? () => setCreating(true)
                  : undefined
              }
              filterControls={
                <>
                  <RecordFilterSelect
                    label="Filtrar por situação"
                    defaultLabel="Todas as Situações"
                    disabled={!data?.filters.situations?.length}
                    value={query.status}
                    options={data?.filters.situations ?? []}
                    onChange={(status) => updateQuery({ status, page: 1 })}
                  />
                  {tab === 'incidents' && (
                    <>
                      <RecordFilterSelect
                        label="Filtrar por origem"
                        defaultLabel="Todas as Origens"
                        value={query.origin ?? 'all'}
                        options={Object.entries(operationalOrigin).map(
                          ([value, label]) => ({ value, label }),
                        )}
                        onChange={(origin) => updateQuery({ origin, page: 1 })}
                      />
                      <RecordFilterSelect
                        label="Filtrar por confirmação"
                        defaultLabel="Qualquer Confirmação"
                        value={query.confirmed ?? 'all'}
                        options={[
                          { value: 'yes', label: 'Confirmadas' },
                          { value: 'no', label: 'Sem confirmação' },
                        ]}
                        onChange={(confirmed) =>
                          updateQuery({ confirmed, page: 1 })
                        }
                      />
                    </>
                  )}
                  <RecordPeriodFilter
                    key={tab + '-' + filterVersion}
                    period={query.period}
                    onApply={(period) => updateQuery({ period, page: 1 })}
                  />
                </>
              }
              onSearch={(search) => updateQuery({ search, page: 1 })}
              onStatus={(kind) => updateQuery({ kind, page: 1 })}
              onClear={() => {
                setFilterVersion((value) => value + 1);
                updateQuery({
                  search: '',
                  kind: 'all',
                  status: 'all',
                  page: 1,
                  origin: undefined,
                  confirmed: undefined,
                  period: undefined,
                });
              }}
            />
          </div>
        )}
        <TabsList
          aria-label="Ocorrências e cobranças"
          className="mt-8 border-b border-slate-300 px-1 sm:mt-10 sm:px-6"
        >
          {(Object.keys(controlTabs) as ControlTab[]).map((key) => {
            const result = states[key].result;
            const count =
              canQuery && result.status === 'ready' && !loginRequired
                ? result.counts?.total
                : undefined;
            return (
              <TabsTrigger
                key={key}
                value={key}
                className="-mb-px min-h-12 min-w-0 border border-slate-200 px-3 text-landing-muted data-[state=active]:border-slate-300 data-[state=active]:border-b-white data-[state=active]:bg-white data-[state=active]:text-landing-link sm:px-5 sm:text-base"
              >
                {controlTabs[key].label}
                {count !== undefined && (
                  <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px]/3">
                    {count.toLocaleString('pt-BR')}
                  </span>
                )}
              </TabsTrigger>
            );
          })}
        </TabsList>
        {(Object.keys(controlTabs) as ControlTab[]).map((key) => (
          <TabsContent key={key} value={key}>
            {key === tab && (
              <>
                {accessDenied ? (
                  <div className="rounded-b-xl bg-white p-5 text-sm shadow-xs">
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
                  <section
                    aria-label={`Resultados de ${active.label.toLowerCase()}`}
                    aria-busy={loading || undefined}
                    className="min-w-0 rounded-b-xl bg-white shadow-xs ring-1 ring-black/3"
                  >
                    {loading && (
                      <p role="status" className="sr-only">
                        Carregando registros…
                      </p>
                    )}
                    {tab === 'incidents' ? (
                      <IncidentsTable
                        rows={
                          canQuery &&
                          !loading &&
                          incidents.result.status === 'ready'
                            ? incidents.result.rows
                            : []
                        }
                        loading={loading}
                        message={message}
                        onOpen={openDetails}
                      />
                    ) : (
                      <ChargesTable
                        rows={
                          canQuery &&
                          !loading &&
                          charges.result.status === 'ready'
                            ? charges.result.rows
                            : []
                        }
                        loading={loading}
                        message={message}
                        onOpen={openDetails}
                      />
                    )}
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
                      pageSizes={controlPageSizes}
                      pageSizeDisabled={!data}
                      query={query}
                      filteredTotal={loading ? undefined : data?.filteredTotal}
                      length={loading ? 0 : (data?.rows.length ?? 0)}
                      busy={loading}
                      onPage={(page) => updateQuery({ page })}
                      onPageSize={(pageSize) =>
                        updateQuery({ pageSize, page: 1 })
                      }
                    />
                  </section>
                )}
              </>
            )}
          </TabsContent>
        ))}
      </Tabs>
      {!accessDenied && (
        <aside className="mt-6 flex items-start gap-3 rounded-lg border border-blue-100 bg-[#e5edfc] px-5 py-3">
          <Info
            aria-hidden="true"
            size={17}
            className="mt-px shrink-0 text-landing-link"
          />
          <p className="text-xs/5">
            Ocorrências devem permanecer vinculadas à reserva e ao equipamento
            ou kit envolvido. Cobranças adicionais devem manter o vínculo com a
            ocorrência que as originou.
          </p>
        </aside>
      )}
      {selection && (
        <ControlDetailsDialog
          key={selection.reference.id}
          tab={selection.reference.tab}
          number={selection.number}
          result={selection.result}
          onClose={closeDetails}
          onOpen={openDetails}
          onChanged={() => {
            const trigger = selection.trigger ?? title.current;
            if (trigger)
              void openDetails(selection.reference, selection.number, trigger);
            incidents.updateQuery({});
            charges.updateQuery({});
          }}
        />
      )}
      {creating && canQuery && (
        <CreateOperationDialog
          config={{
            name: 'preliminary',
            reservationId: preliminaryReservation,
          }}
          onClose={() => setCreating(false)}
          onReview={() => {
            setCreating(false);
            incidents.updateQuery({});
          }}
          onSaved={(id) => {
            setCreating(false);
            setNotice('Ocorrência preliminar registrada.');
            incidents.updateQuery({});
            if (id && title.current)
              void openDetails(
                { tab: 'incidents', id },
                operationRef(id),
                title.current,
              );
          }}
        />
      )}
    </div>
  );
}
