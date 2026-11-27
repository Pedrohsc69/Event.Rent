import { EllipsisVertical, Filter } from 'lucide-react';
import { useRef } from 'react';
import { Button } from '@/components/ui/button';
import { QuoteDateRange } from '@/components/quotes/quotes-table';
import { formatQuoteMoney } from '@/lib/quote-money';
import { RecordBadge, RecordTable } from '@/components/ui/record-table';
import type { ReservationRow } from '@/services/reservation-types';
import {
  canCancelReservation,
  reservationBadgeColors,
} from './reservation-display';

export function ReservationStatusBadge({
  situation,
}: {
  situation: ReservationRow['situation'];
}) {
  return (
    <RecordBadge
      label={situation.label}
      className={reservationBadgeColors[situation.tone]}
    />
  );
}

function ReservationActionsMenu({
  row,
  canCancel,
  onSelect,
}: {
  row: ReservationRow;
  canCancel: boolean;
  onSelect: (
    row: ReservationRow,
    action: 'view' | 'cancel',
    trigger: HTMLElement,
  ) => void;
}) {
  const disclosure = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);
  const canView = row.permissions.view;
  const cancel = canCancelReservation(row, canCancel);
  if (!canView && !cancel) return null;

  function select(action: 'view' | 'cancel') {
    if (!disclosure.current || !trigger.current) return;
    disclosure.current.open = false;
    onSelect(row, action, trigger.current);
  }

  return (
    <details
      ref={disclosure}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && disclosure.current?.open) {
          disclosure.current.open = false;
          trigger.current?.focus();
        }
      }}
    >
      <summary
        ref={trigger}
        aria-label={`Ações da reserva ${row.number}`}
        className="ml-auto grid size-8 cursor-pointer list-none place-items-center rounded-lg hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-landing-blue"
      >
        <EllipsisVertical aria-hidden="true" size={18} />
      </summary>
      <div className="mt-1 grid gap-1 rounded-lg border border-landing-border bg-white p-1 text-left shadow-xs">
        {canView && (
          <Button
            type="button"
            className="justify-start bg-transparent text-landing-copy hover:bg-slate-100"
            onClick={() => select('view')}
          >
            Visualizar detalhes
          </Button>
        )}
        {cancel && (
          <Button
            type="button"
            className="justify-start bg-transparent text-red-700 hover:bg-red-50"
            onClick={() => select('cancel')}
          >
            Cancelar reserva
          </Button>
        )}
      </div>
    </details>
  );
}

const headings = [
  { label: 'Nº / Identificação', className: 'w-[10%]' },
  { label: 'Cliente', className: 'w-[25%]' },
  { label: 'Evento', className: 'w-[25%]' },
  { label: 'Período da Locação', className: 'w-[18%]', filter: true },
  { label: 'Valor total', className: 'whitespace-nowrap' },
  { label: 'Situação', className: 'w-[13%]', filter: true },
  { label: 'Ações', className: 'w-[9%] text-right' },
];

export function ReservationsTable({
  rows,
  loading,
  message,
  canCancel,
  onSelect,
}: {
  rows: ReservationRow[];
  loading: boolean;
  message?: string;
  canCancel: boolean;
  onSelect: Parameters<typeof ReservationActionsMenu>[0]['onSelect'];
}) {
  return (
    <RecordTable
      label="Lista de reservas"
      className="min-w-[810px]"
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
          <tr key={row.id} className="even:bg-slate-50">
            <th
              scope="row"
              className="px-4 py-6 pl-5 font-semibold text-landing-link"
            >
              {row.permissions.view ? (
                <button
                  type="button"
                  className="rounded-sm text-left break-all hover:underline focus-visible:outline-2 focus-visible:outline-landing-blue"
                  onClick={(event) =>
                    onSelect(row, 'view', event.currentTarget)
                  }
                >
                  {row.number}
                </button>
              ) : (
                row.number
              )}
            </th>
            <td className="px-4 py-6">
              <p className="font-medium">{row.clientName}</p>
              {row.clientDocument && (
                <p className="text-xs">{row.clientDocument}</p>
              )}
            </td>
            <td className="px-4 py-6">{row.eventName}</td>
            <td className="px-4 py-6 text-xs">
              <QuoteDateRange {...row.period} />
              {row.periodNote && <p>{row.periodNote}</p>}
              {!!row.risk?.length && (
                <p className="font-semibold text-amber-800">
                  Risco operacional
                </p>
              )}
              {row.returnLate && (
                <p className="text-amber-800">Devolução atrasada</p>
              )}
            </td>
            <td className="whitespace-nowrap px-4 py-6">
              {formatQuoteMoney(row.totalCents)}
            </td>
            <td className="px-4 py-6">
              <ReservationStatusBadge situation={row.situation} />
            </td>
            <td className="px-4 py-6 pr-5 text-right">
              <ReservationActionsMenu
                row={row}
                canCancel={canCancel}
                onSelect={onSelect}
              />
            </td>
          </tr>
        ))}
      </tbody>
    </RecordTable>
  );
}
