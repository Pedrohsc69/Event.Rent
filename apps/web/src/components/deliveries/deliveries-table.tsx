import { CircleCheck, Clock, Eye, Filter } from 'lucide-react';
import { CalendarDateRange } from '@/components/ui/calendar-date-range';
import { RecordBadge, RecordTable } from '@/components/ui/record-table';
import { IconAction } from '@/components/ui/record-toolbar';
import type { DeliveryRow } from '@/services/delivery-types';
import { deliveryBadgeColors, formatDeliveryDate } from './delivery-display';

export function DeliveryStatusBadge({
  situation,
}: Pick<DeliveryRow, 'situation'>) {
  return (
    <RecordBadge
      label={situation.label}
      className={deliveryBadgeColors[situation.tone]}
    />
  );
}

function DeliveryDateCell({
  schedule,
  situation,
}: Pick<DeliveryRow, 'schedule' | 'situation'>) {
  const completed = formatDeliveryDate(schedule?.completedAt);
  const expected = formatDeliveryDate(schedule?.expectedAt);
  if (completed || situation.tone === 'completed') {
    return (
      <>
        <p className="flex items-center gap-1.5 font-semibold">
          {completed && schedule?.completedAt ? (
            <>
              <CircleCheck
                aria-hidden="true"
                size={14}
                className="shrink-0 text-[#3b5982]"
              />
              <time dateTime={schedule.completedAt}>{completed}</time>
            </>
          ) : (
            'Indisponível'
          )}
        </p>
        {schedule?.receivedBy && (
          <p className="mt-0.5 text-xs">Recebido: {schedule.receivedBy}</p>
        )}
      </>
    );
  }
  if (!expected || !schedule?.expectedAt) return <span>Indisponível</span>;
  return (
    <p className="flex items-center gap-1.5 font-semibold">
      <Clock aria-hidden="true" size={14} className="shrink-0" />
      <span>
        Prevista: <time dateTime={schedule.expectedAt}>{expected}</time>
      </span>
    </p>
  );
}

const headings = [
  { label: 'Nº / Identificação', className: 'w-[9%]' },
  { label: 'Cliente', className: 'w-[12%]' },
  { label: 'Evento', className: 'w-[13%]' },
  { label: 'Período da Locação', className: 'w-[17%]', filter: true },
  { label: 'Data da Entrega', className: 'w-[24%]' },
  { label: 'Situação', className: 'w-[13%]', filter: true },
  { label: 'Ações', className: 'text-right' },
];

export function DeliveriesTable({
  rows,
  loading,
  message,
  onView,
}: {
  rows: DeliveryRow[];
  loading: boolean;
  message?: string;
  onView: (row: DeliveryRow, trigger: HTMLElement) => void;
}) {
  return (
    <RecordTable
      label="Lista de entregas"
      className="min-w-[900px]"
      empty={!rows.length}
      loading={loading}
      message={message}
    >
      <thead className="bg-[#f0f1f3] text-xs">
        <tr>
          {headings.map(({ label, className, filter }) => (
            <th
              key={label}
              scope="col"
              className={`px-4 py-2.5 first:pl-5 last:pr-5 ${className}`}
            >
              {label}
              {filter && (
                <Filter aria-hidden="true" size={12} className="ml-1 inline" />
              )}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-200">
        {rows.map((row) => (
          <tr key={row.key} className="even:bg-slate-50">
            <th scope="row" className="px-4 py-5 pl-5 font-semibold">
              {row.number && row.detailsReference ? (
                <button
                  type="button"
                  className="rounded-sm text-left wrap-anywhere text-landing-link hover:underline focus-visible:outline-2 focus-visible:outline-landing-blue"
                  onClick={(event) => onView(row, event.currentTarget)}
                >
                  {row.number}
                </button>
              ) : (
                (row.number ?? (
                  <span className="text-xs font-normal">Sem número</span>
                ))
              )}
            </th>
            <td className="px-4 py-5">
              <p className="text-base font-semibold">{row.clientName}</p>
              {row.clientDocument && (
                <p className="text-xs wrap-anywhere">{row.clientDocument}</p>
              )}
            </td>
            <td className="px-4 py-5">
              <p>{row.eventName}</p>
              {row.eventLocation && (
                <p className="mt-0.5 text-xs">{row.eventLocation}</p>
              )}
            </td>
            <td className="px-4 py-5">
              <CalendarDateRange period={row.rentalPeriod} />
              {row.rentalPeriodNote && (
                <p className="mt-0.5 text-xs">{row.rentalPeriodNote}</p>
              )}
            </td>
            <td className="px-4 py-5">
              <DeliveryDateCell
                schedule={row.schedule}
                situation={row.situation}
              />
            </td>
            <td className="px-4 py-5">
              <DeliveryStatusBadge situation={row.situation} />
            </td>
            <td className="px-4 py-5 text-right">
              {row.detailsReference && (
                <IconAction
                  label={`Visualizar entrega ${row.number ?? `de ${row.eventName}`}`}
                  onClick={(event) => onView(row, event.currentTarget)}
                >
                  <Eye aria-hidden="true" size={16} />
                </IconAction>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </RecordTable>
  );
}
