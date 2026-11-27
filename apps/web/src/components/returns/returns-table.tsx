import { CalendarClock, EllipsisVertical, Filter } from 'lucide-react';
import { useRef } from 'react';
import { Button } from '@/components/ui/button';
import { CalendarDateRange } from '@/components/ui/calendar-date-range';
import { RecordTable } from '@/components/ui/record-table';
import { cn } from '@/lib/utils';
import type { ReturnRow } from '@/services/return-types';
import { ReturnDate, ReturnStatusBadge } from './return-display';

function ReturnDateCell({
  schedule,
  situation,
}: Pick<ReturnRow, 'schedule' | 'situation'>) {
  const completed = Boolean(
    schedule?.completedAt || situation.tone === 'returned',
  );
  const value = completed ? schedule?.completedAt : schedule?.expectedAt;
  return (
    <div className={cn(situation.tone === 'overdue' && 'text-amber-800')}>
      {value && !completed && <p className="text-xs">Prevista:</p>}
      <ReturnDate value={value} separateTime />
      {schedule?.note && <p className="text-xs">{schedule.note}</p>}
      {schedule?.delayLabel && (
        <p className="text-xs text-amber-800">{schedule.delayLabel}</p>
      )}
    </div>
  );
}

function ReturnActionsMenu({
  label,
  highlighted,
  onView,
}: {
  label: string;
  highlighted: boolean;
  onView: (trigger: HTMLElement) => void;
}) {
  const disclosure = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);

  function close() {
    if (disclosure.current) disclosure.current.open = false;
    trigger.current?.focus();
  }

  return (
    <details
      ref={disclosure}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && disclosure.current?.open) {
          event.stopPropagation();
          close();
        }
      }}
    >
      <summary
        ref={trigger}
        aria-label={`Ações da devolução ${label}`}
        className={cn(
          'ml-auto grid size-8 cursor-pointer list-none place-items-center rounded-lg hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-landing-blue',
          highlighted && 'text-amber-800',
        )}
      >
        <EllipsisVertical aria-hidden="true" size={17} />
      </summary>
      <Button
        type="button"
        className="mt-1 whitespace-nowrap border border-landing-border bg-white px-2.5 text-landing-copy hover:bg-slate-100"
        onClick={() => {
          close();
          if (trigger.current) onView(trigger.current);
        }}
      >
        Visualizar detalhes
      </Button>
    </details>
  );
}

const headings = [
  { label: 'Nº / Identificação', className: 'w-[10%]' },
  { label: 'Cliente', className: 'w-[14%]' },
  { label: 'Evento', className: 'w-[13%]' },
  { label: 'Período da Locação', className: 'w-[21%]', filter: true },
  { label: 'Data da Devolução', className: 'w-[18%]' },
  { label: 'Situação', className: 'w-[16%]', filter: true },
  { label: 'Ações', className: 'text-right' },
];

export function ReturnsTable({
  rows,
  loading,
  message,
  onView,
}: {
  rows: ReturnRow[];
  loading: boolean;
  message?: string;
  onView: (row: ReturnRow, trigger: HTMLElement) => void;
}) {
  return (
    <RecordTable
      label="Lista de devoluções"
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
            <th scope="row" className="px-4 py-4 pl-5 text-xs font-semibold">
              {row.number && row.detailsReference ? (
                <button
                  type="button"
                  className="rounded-sm text-left wrap-anywhere text-landing-link hover:underline focus-visible:outline-2 focus-visible:outline-landing-blue"
                  onClick={(event) => onView(row, event.currentTarget)}
                >
                  {row.number}
                </button>
              ) : (
                (row.number ?? <span className="font-normal">Sem número</span>)
              )}
            </th>
            <td className="px-4 py-4">
              <p className="font-semibold">{row.clientName}</p>
              {row.clientDocument && (
                <p className="text-xs wrap-anywhere">{row.clientDocument}</p>
              )}
            </td>
            <td className="px-4 py-4">{row.eventName}</td>
            <td className="px-4 py-4">
              <div className="flex items-center gap-1.5">
                <CalendarClock
                  aria-hidden="true"
                  size={14}
                  className="shrink-0"
                />
                <span>
                  <CalendarDateRange period={row.rentalPeriod} />
                </span>
              </div>
            </td>
            <td className="px-4 py-4">
              <ReturnDateCell
                schedule={row.schedule}
                situation={row.situation}
              />
            </td>
            <td className="px-4 py-4">
              <ReturnStatusBadge situation={row.situation} />
            </td>
            <td className="px-4 py-4 pr-5 text-right">
              {row.detailsReference && (
                <ReturnActionsMenu
                  label={row.number ?? `de ${row.eventName}`}
                  highlighted={row.situation.tone === 'overdue'}
                  onView={(trigger) => onView(row, trigger)}
                />
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </RecordTable>
  );
}
