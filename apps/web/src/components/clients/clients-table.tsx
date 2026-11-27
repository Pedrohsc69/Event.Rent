import { ArrowDown, ArrowUp, ArrowUpDown, Filter } from 'lucide-react';
import type { ClientQuery, ClientRow } from '@/services/client-types';
import { cn } from '@/lib/utils';
import {
  RecordActions,
  RecordTable,
  StatusBadge,
  type RecordAction,
} from '@/components/ui/record-table';
import {
  clientDocumentLabel,
  clientKindLabel,
  clientLocation,
  formatClientPhone,
} from './client-display';

export function ClientsTable({
  clients,
  query,
  onSort,
  onAction,
  loading,
  message,
}: {
  clients: ClientRow[];
  query: ClientQuery;
  onSort?: () => void;
  onAction: (action: RecordAction, client: ClientRow) => void;
  loading: boolean;
  message?: string;
}) {
  const order = query.nameOrder;
  const SortIcon =
    order === 'asc' ? ArrowUp : order === 'desc' ? ArrowDown : ArrowUpDown;

  return (
    <RecordTable
      label="Tabela de clientes"
      className="min-w-[44rem]"
      empty={!clients.length}
      loading={loading}
      message={message}
    >
      <thead className="bg-slate-100 text-xs font-semibold">
        <tr>
          <th
            scope="col"
            aria-sort={
              order === 'asc'
                ? 'ascending'
                : order === 'desc'
                  ? 'descending'
                  : undefined
            }
            className="w-[36%] px-4 py-3"
          >
            {onSort ? (
              <button
                type="button"
                onClick={onSort}
                className="inline-flex items-center gap-1 rounded-sm hover:text-landing-blue focus-visible:outline-2 focus-visible:outline-landing-blue"
              >
                Nome / Razão Social <SortIcon aria-hidden="true" size={13} />
              </button>
            ) : (
              'Nome / Razão Social'
            )}
          </th>
          <th scope="col" className="w-[17%] px-4 py-3">
            Documento
          </th>
          <th scope="col" className="w-[22%] px-4 py-3">
            Contato
          </th>
          <th scope="col" className="w-[12%] px-4 py-3">
            <span className="inline-flex items-center gap-1">
              Situação <Filter aria-hidden="true" size={12} />
            </span>
          </th>
          <th scope="col" className="px-4 py-3 text-right">
            Ações
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-200">
        {clients.map((client) => {
          const location = clientLocation(client);
          return (
            <tr
              key={client.id}
              className={cn(
                'even:bg-slate-50',
                client.status === 'inactive' && 'text-slate-600',
              )}
            >
              <th
                scope="row"
                className="px-4 py-3.5 text-base/5 font-semibold wrap-anywhere"
              >
                {client.name}
                <span className="block text-xs/4 font-normal">
                  {clientKindLabel[client.kind]}
                  {location && ` • ${location}`}
                </span>
              </th>
              <td className="px-4 py-3 font-mono text-xs whitespace-nowrap">
                {clientDocumentLabel(client)}
              </td>
              <td className="px-4 py-3 wrap-anywhere">
                {client.phone ? formatClientPhone(client.phone) : '—'}
                {client.email && (
                  <span className="block text-xs/4">{client.email}</span>
                )}
              </td>
              <td className="px-4 py-3">
                <StatusBadge status={client.status} />
              </td>
              <td className="px-4 py-3">
                <RecordActions
                  label="cliente"
                  status={client.status}
                  permissions={client.actions}
                  onAction={(action) => onAction(action, client)}
                />
              </td>
            </tr>
          );
        })}
      </tbody>
    </RecordTable>
  );
}
