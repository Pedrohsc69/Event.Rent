import { Filter } from 'lucide-react';
import {
  RecordActions,
  RecordTable,
  StatusBadge,
  type RecordAction,
} from '@/components/ui/record-table';
import { cn } from '@/lib/utils';
import type { CatalogKind, CatalogRow } from '@/services/catalog-types';
import { catalogLabels } from './catalog-display';

export type CatalogAction = RecordAction;

export function CatalogTable({
  kind,
  records,
  loading,
  message,
  onAction,
}: {
  kind: CatalogKind;
  records: CatalogRow[];
  loading: boolean;
  message?: string;
  onAction: (action: CatalogAction, record: CatalogRow) => void;
}) {
  const labels = catalogLabels[kind];
  return (
    <RecordTable
      label={`Tabela de ${labels.plural}`}
      className="min-w-[32rem]"
      empty={!records.length}
      loading={loading}
      message={message}
    >
      <thead className="bg-slate-100 text-xs font-semibold">
        <tr>
          <th scope="col" className="w-[60%] px-4 py-3 sm:px-6">
            {labels.heading}
          </th>
          <th scope="col" className="px-4 py-3">
            <span className="inline-flex items-center gap-1">
              Situação <Filter aria-hidden="true" size={12} />
            </span>
          </th>
          <th scope="col" className="px-4 py-3 text-right sm:px-6">
            Ações
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-200">
        {records.map((record) => (
          <tr
            key={record.id}
            className={cn(
              'even:bg-slate-50',
              record.status === 'inactive' && 'text-slate-600',
            )}
          >
            <th
              scope="row"
              className={cn(
                'px-4 text-base/5 font-semibold wrap-anywhere',
                kind === 'kits' ? 'py-6' : 'py-2.5',
              )}
            >
              {record.name}
              {record.description && (
                <span className="block text-xs/4 font-normal text-landing-muted">
                  {record.description}
                </span>
              )}
              {kind === 'kits' && (
                <span className="block text-xs/4 font-normal text-landing-muted">
                  {formatBrlCents(record.dailyRateCents)} por dia
                  {record.compositionSummary &&
                    ` · ${record.compositionSummary}`}
                </span>
              )}
            </th>
            <td className="px-4 py-3">
              <StatusBadge status={record.status} />
            </td>
            <td className="px-4 py-3">
              <RecordActions
                label={labels.item}
                status={record.status}
                permissions={{
                  ...record.actions,
                  activate: Boolean(record.actions.activate),
                }}
                hideUnavailableActivation
                onAction={(action) => {
                  if (record.actions[action]) onAction(action, record);
                }}
              />
            </td>
          </tr>
        ))}
      </tbody>
    </RecordTable>
  );
}
import { formatBrlCents } from '@/lib/brl';
