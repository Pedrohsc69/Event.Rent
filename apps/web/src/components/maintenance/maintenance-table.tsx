import { Eye, Filter } from 'lucide-react';
import { RecordBadge, RecordTable } from '@/components/ui/record-table';
import { IconAction } from '@/components/ui/record-toolbar';
import { formatWorkspaceDateTime } from '@/lib/calendar-date';
import type { MaintenanceRow } from '@/services/maintenance-types';
import { maintenanceBadgeColors } from './maintenance-display';

export function MaintenanceStatusBadge({
  situation,
}: Pick<MaintenanceRow, 'situation'>) {
  return (
    <RecordBadge
      label={situation.label}
      className={maintenanceBadgeColors[situation.tone]}
    />
  );
}

const columns = [
  { name: 'Nº / Identificação', width: 'w-[16%]' },
  { name: 'Equipamento', width: 'w-[32%]' },
  { name: 'Data de Registro', width: 'w-[20%]' },
  { name: 'Situação', width: 'w-[20%]', filter: true },
  { name: 'Ações', width: 'text-right' },
];

export function MaintenanceTable({
  rows,
  loading,
  message,
  onView,
}: {
  rows: MaintenanceRow[];
  loading: boolean;
  message?: string;
  onView: (id: string, number: string, trigger: HTMLElement) => void;
}) {
  return (
    <RecordTable
      label="Lista de manutenções"
      className="min-w-[700px]"
      empty={!rows.length}
      loading={loading}
      message={message}
    >
      <thead className="bg-[#f0f1f3] text-xs">
        <tr>
          {columns.map(({ name, width, filter }) => (
            <th
              key={name}
              scope="col"
              className={`px-4 py-2.5 last:pr-8 ${width}`}
            >
              {name}
              {filter && (
                <Filter aria-hidden="true" size={12} className="ml-1 inline" />
              )}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-200">
        {rows.map(
          ({ key, viewId, number, equipment, registeredAt, situation }) => {
            const date = formatWorkspaceDateTime(registeredAt);
            const equipmentReference = [
              equipment.assetReference,
              equipment.categoryName,
            ]
              .filter(Boolean)
              .join(' • ');
            return (
              <tr key={key} className="even:bg-slate-50">
                <th scope="row" className="px-4 py-4 text-base font-semibold">
                  {viewId ? (
                    <button
                      type="button"
                      className="rounded-sm text-left wrap-anywhere text-landing-link hover:underline focus-visible:outline-2 focus-visible:outline-landing-blue"
                      onClick={(event) =>
                        onView(viewId, number, event.currentTarget)
                      }
                    >
                      {number}
                    </button>
                  ) : (
                    number
                  )}
                </th>
                <td className="px-4 py-4">
                  <p className="text-base font-semibold">{equipment.name}</p>
                  {equipmentReference && (
                    <p className="text-xs font-medium">{equipmentReference}</p>
                  )}
                </td>
                <td className="px-4 py-4">
                  {date ? (
                    <time dateTime={registeredAt}>{date.date}</time>
                  ) : (
                    '—'
                  )}
                </td>
                <td className="px-4 py-4">
                  <MaintenanceStatusBadge situation={situation} />
                </td>
                <td className="px-4 py-4 pr-7 text-right">
                  {viewId && (
                    <IconAction
                      label={`Visualizar manutenção ${number}`}
                      onClick={(event) =>
                        onView(viewId, number, event.currentTarget)
                      }
                    >
                      <Eye aria-hidden="true" size={16} />
                    </IconAction>
                  )}
                </td>
              </tr>
            );
          },
        )}
      </tbody>
    </RecordTable>
  );
}
