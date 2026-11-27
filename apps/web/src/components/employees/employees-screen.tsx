'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { queryEmployees } from '@/app/(workspace)/funcionarios/actions';
import { Button } from '@/components/ui/button';
import { DataPagination } from '@/components/ui/data-pagination';
import { RecordStats } from '@/components/ui/record-stats';
import { RecordToolbar } from '@/components/ui/record-toolbar';
import { usePaginatedRecords } from '@/lib/use-paginated-records';
import {
  employeePageSizes,
  initialEmployeeQuery,
  type EmployeeFailure,
  type EmployeesResult,
} from '@/services/employee-types';
import { EmployeeDialog, type EmployeeSelection } from './employee-dialog';
import {
  employeeAccessLost,
  employeeFailureMessage,
} from './employee-messages';
import { EmployeesTable } from './employees-table';

export function EmployeesScreen({
  initial,
  canQuery = false,
}: {
  initial: EmployeesResult | { status: 'loading' };
  canQuery?: boolean;
}) {
  const { query, result, loading, updateQuery, replaceResult } =
    usePaginatedRecords({
      defaultQuery: initialEmployeeQuery,
      initial,
      enabled: canQuery,
      request: queryEmployees,
    });
  const [selection, setSelection] = useState<EmployeeSelection>();
  const [feedback, setFeedback] = useState('');
  const onAccessLost = useCallback(
    (status: EmployeeFailure['status']) => {
      setSelection(undefined);
      setFeedback('');
      replaceResult({ status });
    },
    [replaceResult],
  );

  const denied =
    result.status !== 'loading' &&
    result.status !== 'ready' &&
    employeeAccessLost(result.status);
  const data =
    canQuery && !loading && result.status === 'ready' ? result : undefined;
  const filtered = Boolean(query.search.trim()) || query.status !== 'all';
  const canFilter = canQuery && result.status !== 'unavailable';
  let message: string | undefined;
  if (data) {
    message = filtered
      ? 'Nenhum funcionário encontrado.'
      : 'Nenhum funcionário cadastrado.';
  } else if (result.status !== 'loading' && result.status !== 'ready') {
    message = employeeFailureMessage[result.status];
  }

  return (
    <div className="mx-auto max-w-[1440px] lg:-mt-5">
      <header>
        <h1 className="landing-title text-[28px]/9 font-semibold text-landing-ink">
          Funcionários
        </h1>
        <p className="mt-1 text-sm/5">
          Gerencie os funcionários da sua empresa e seus respectivos acessos
          operacionais.
        </p>
      </header>

      {denied ? (
        <div className="mt-8 rounded-xl bg-white p-5 text-sm shadow-xs ring-1 ring-black/3">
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
        <div className="mt-8 space-y-8">
          <RecordStats
            label="Indicadores de funcionários"
            totalLabel="Total de Funcionários"
            counts={data?.counts}
            loading={loading}
          />

          <RecordToolbar
            label="Pesquisa e filtros de funcionários"
            searchLabel="Buscar funcionários"
            placeholder="Buscar funcionário por nome ou e-mail..."
            createLabel="Novo Funcionário"
            className="min-h-18"
            searchClassName="xl:max-w-[384px]"
            filtersDisabled={!canFilter}
            query={query}
            onSearch={(search) => updateQuery({ search, page: 1 })}
            onStatus={(status) => updateQuery({ status, page: 1 })}
            onClear={() => updateQuery({ search: '', status: 'all', page: 1 })}
            onCreate={() => {
              if (!data?.canCreate) return;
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
              {filtered
                ? 'Filtrando funcionários…'
                : 'Carregando funcionários…'}
            </p>
          )}

          <section
            aria-label="Resultados de funcionários"
            aria-busy={loading || undefined}
            className="min-w-0 rounded-xl bg-white shadow-xs ring-1 ring-black/3"
          >
            <EmployeesTable
              employees={data?.employees ?? []}
              loading={loading}
              message={message}
              onAction={(action, employee) => {
                if (!data || !employee.actions[action]) return;
                setFeedback('');
                setSelection({ action, employee });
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
              query={query}
              recordLabel="funcionários"
              pageSizes={employeePageSizes}
              pageSizeDisabled={!canFilter}
              filteredTotal={data?.filteredTotal}
              length={data?.employees.length ?? 0}
              busy={loading}
              onPage={(page) => updateQuery({ page })}
              onPageSize={(pageSize) => updateQuery({ pageSize, page: 1 })}
            />
          </section>
        </div>
      )}

      {canQuery && !denied && selection && (
        <EmployeeDialog
          selection={selection}
          onAccessLost={onAccessLost}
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
