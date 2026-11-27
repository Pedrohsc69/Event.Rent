'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { queryEquipment } from '@/app/(workspace)/equipamentos/actions';
import { Button } from '@/components/ui/button';
import { DataPagination } from '@/components/ui/data-pagination';
import { RecordStats } from '@/components/ui/record-stats';
import { RecordToolbar } from '@/components/ui/record-toolbar';
import { usePaginatedRecords } from '@/lib/use-paginated-records';
import {
  equipmentPageSizes,
  initialEquipmentQuery,
  type EquipmentResult,
  type EquipmentCategoriesResult,
} from '@/services/equipment-types';
import { EquipmentDialog, type EquipmentSelection } from './equipment-dialog';
import {
  equipmentAccessLost,
  equipmentFailureMessage,
  type EquipmentAccessFailure,
} from './equipment-display';
import { EquipmentTable } from './equipment-table';

export function EquipmentScreen({
  initial,
  canQuery = false,
  categories,
}: {
  initial: EquipmentResult | { status: 'loading' };
  canQuery?: boolean;
  categories?: EquipmentCategoriesResult;
}) {
  const { query, result, loading, updateQuery, replaceResult } =
    usePaginatedRecords({
      defaultQuery: initialEquipmentQuery,
      initial,
      enabled: canQuery,
      request: queryEquipment,
    });
  const [selection, setSelection] = useState<EquipmentSelection>();
  const [feedback, setFeedback] = useState('');
  const onAccessLost = useCallback(
    (status: EquipmentAccessFailure) => {
      setSelection(undefined);
      setFeedback('');
      replaceResult({ status });
    },
    [replaceResult],
  );

  const denied =
    result.status !== 'ready' &&
    result.status !== 'loading' &&
    equipmentAccessLost(result.status);
  const data =
    canQuery && !loading && result.status === 'ready' ? result : undefined;
  const preview = !canQuery && result.status === 'unavailable';
  const filtered =
    Boolean(query.search.trim() || query.categoryId) || query.status !== 'all';
  const message = data
    ? filtered
      ? 'Nenhum equipamento encontrado.'
      : 'Nenhum equipamento cadastrado.'
    : result.status !== 'ready' && result.status !== 'loading'
      ? equipmentFailureMessage[result.status]
      : undefined;

  return (
    <div className="mx-auto max-w-[1440px] lg:-mt-2">
      <header>
        <h1 className="landing-title text-[28px]/9 font-semibold text-landing-ink">
          Equipamentos
        </h1>
        <p className="mt-1 text-sm/5">
          Gerencie equipamentos, saldo físico e movimentações da sua empresa.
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
            label="Indicadores de equipamentos"
            totalLabel="Total de Equipamentos"
            counts={data?.counts}
            loading={loading}
          />
          <RecordToolbar
            label="Pesquisa e filtros de equipamentos"
            searchLabel="Buscar equipamentos"
            placeholder="Buscar equipamento por nome..."
            createLabel="Novo Equipamento"
            className="sm:px-6"
            searchClassName="xl:max-w-[475px]"
            statusLabel="Filtrar por situação cadastral"
            filterControls={
              categories?.status === 'ready' && (
                <select
                  aria-label="Filtrar por categoria"
                  value={query.categoryId ?? ''}
                  onChange={(event) =>
                    updateQuery({
                      categoryId: event.currentTarget.value || undefined,
                      page: 1,
                    })
                  }
                  className="h-10 max-w-48 rounded-lg bg-landing-surface px-3 text-sm"
                >
                  <option value="">Todas as categorias</option>
                  {categories.categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              )
            }
            filtersDisabled={!canQuery && !preview}
            query={query}
            onSearch={(search) => updateQuery({ search, page: 1 })}
            onStatus={(status) => updateQuery({ status, page: 1 })}
            onClear={() =>
              updateQuery({
                search: '',
                status: 'all',
                categoryId: undefined,
                page: 1,
              })
            }
            onCreate={() => {
              if (!preview && !data?.canCreate) return;
              setFeedback('');
              setSelection({ action: 'create' });
            }}
            createDisabled={!preview && !data?.canCreate}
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
                ? 'Filtrando equipamentos…'
                : 'Carregando equipamentos…'}
            </p>
          )}
          <section
            aria-label="Resultados de equipamentos"
            aria-busy={loading || undefined}
            className="min-w-0 rounded-xl bg-white shadow-xs ring-1 ring-black/3"
          >
            <EquipmentTable
              equipment={data?.equipment ?? []}
              loading={loading}
              message={message}
              onAction={(action, equipment) => {
                if (!data || !equipment.actions[action]) return;
                setFeedback('');
                setSelection({ action, equipment });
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
              recordLabel="equipamentos"
              pageSizes={equipmentPageSizes}
              pageSizeDisabled={!canQuery && !preview}
              query={query}
              filteredTotal={data?.filteredTotal}
              length={data?.equipment.length ?? 0}
              busy={loading}
              onPage={(page) => updateQuery({ page })}
              onPageSize={(pageSize) => updateQuery({ pageSize, page: 1 })}
            />
          </section>
        </div>
      )}
      {!denied && selection && (canQuery || preview) && (
        <EquipmentDialog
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
