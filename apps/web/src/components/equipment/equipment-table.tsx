import { Filter, History } from 'lucide-react';
import {
  RecordActions,
  RecordTable,
  StatusBadge,
  type RecordAction,
} from '@/components/ui/record-table';
import { IconAction } from '@/components/ui/record-toolbar';
import { cn } from '@/lib/utils';
import { formatBrlCents } from '@/lib/brl';
import type { EquipmentRow } from '@/services/equipment-types';

export type EquipmentAction = RecordAction | 'stock';

export function EquipmentTable({
  equipment,
  loading,
  message,
  onAction,
}: {
  equipment: EquipmentRow[];
  loading: boolean;
  message?: string;
  onAction: (action: EquipmentAction, record: EquipmentRow) => void;
}) {
  return (
    <RecordTable
      label="Tabela de equipamentos"
      className="min-w-[47rem]"
      empty={!equipment.length}
      loading={loading}
      message={message}
    >
      <thead className="bg-slate-100 text-xs font-semibold">
        <tr>
          <th scope="col" className="w-[35%] px-4 py-3 sm:px-7">
            Equipamento
          </th>
          <th scope="col" className="px-4 py-3">
            Categoria
          </th>
          <th scope="col" className="px-4 py-3">
            Saldo físico
          </th>
          <th scope="col" className="px-4 py-3">
            Diária
          </th>
          <th scope="col" className="px-4 py-3">
            <span className="inline-flex items-center gap-1">
              Situação cadastral <Filter aria-hidden="true" size={12} />
            </span>
          </th>
          <th scope="col" className="px-4 py-3 text-right sm:px-7">
            Ações
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-200">
        {equipment.map((record) => (
          <tr
            key={record.id}
            className={cn(
              'even:bg-slate-50',
              record.registrationStatus === 'inactive' && 'text-slate-600',
            )}
          >
            <th
              scope="row"
              className="px-4 py-3.5 text-base/5 font-semibold wrap-anywhere sm:pl-10"
            >
              {record.name}
            </th>
            <td className="px-4 py-3 text-xs wrap-anywhere">
              {record.categoryName}
            </td>
            <td className="px-4 py-3">{record.quantityTotal}</td>
            <td className="whitespace-nowrap px-4 py-3">
              {formatBrlCents(record.dailyRateCents)}
            </td>
            <td className="px-4 py-3">
              <StatusBadge status={record.registrationStatus} />
            </td>
            <td className="px-4 py-3">
              <div className="flex justify-end">
                <RecordActions
                  label="equipamento"
                  permissions={record.actions}
                  status={record.registrationStatus}
                  hideUnavailableActivation
                  onAction={(action) => onAction(action, record)}
                />
                {record.actions.stock && (
                  <IconAction
                    label="Movimentações de estoque"
                    onClick={() => onAction('stock', record)}
                  >
                    <History aria-hidden="true" size={16} />
                  </IconAction>
                )}
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </RecordTable>
  );
}
