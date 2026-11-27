import { Eye, Filter } from 'lucide-react';
import { RecordTable } from '@/components/ui/record-table';
import { IconAction } from '@/components/ui/record-toolbar';
import { formatBrlCents } from '@/lib/brl';
import { cn } from '@/lib/utils';
import type {
  ChargeRow,
  ControlReference,
  IncidentRow,
} from '@/services/incident-charge-types';
import { ControlKindBadge, IncidentSituationBadge } from './control-display';

export type OpenControlDetails = (
  reference: ControlReference,
  number: string,
  trigger: HTMLElement,
) => void;
type CommonProps = {
  loading: boolean;
  message?: string;
  onOpen: OpenControlDetails;
};

export function ControlNumber({
  number,
  reference,
  onOpen,
  linked = false,
}: {
  number: string;
  reference?: ControlReference;
  onOpen: OpenControlDetails;
  linked?: boolean;
}) {
  return reference ? (
    <button
      type="button"
      className={cn(
        'rounded-sm text-left wrap-anywhere text-landing-link hover:underline focus-visible:outline-2 focus-visible:outline-landing-blue',
        linked && 'bg-landing-surface px-1.5 py-0.5',
      )}
      onClick={(event) => onOpen(reference, number, event.currentTarget)}
    >
      {number}
    </button>
  ) : (
    <span
      className={cn(linked && 'rounded-sm bg-landing-surface px-1.5 py-0.5')}
    >
      {number}
    </span>
  );
}

function RowAction({
  row,
  onOpen,
}: {
  row: IncidentRow | ChargeRow;
  onOpen: OpenControlDetails;
}) {
  const reference = row.viewReference;
  if (!reference) return null;
  return (
    <IconAction
      label={`Visualizar ${row.number}`}
      onClick={(event) => onOpen(reference, row.number, event.currentTarget)}
    >
      <Eye aria-hidden="true" size={16} />
    </IconAction>
  );
}

const incidentHeadings = [
  { label: 'Nº / Identificação', width: 'w-[11%]' },
  { label: 'Tipo', width: 'w-[10%]', filter: true },
  { label: 'Reserva', width: 'w-[11%]' },
  { label: 'Cliente', width: 'w-[19%]' },
  { label: 'Equipamento / Kit', width: 'w-[23%]' },
  { label: 'Situação', width: 'w-[16%]', filter: true },
  { label: 'Ações', width: 'text-right' },
];
const chargeHeadings = [
  { label: 'Nº / Identificação', width: 'w-[13%]' },
  { label: 'Ocorrência', width: 'w-[13%]' },
  { label: 'Reserva', width: 'w-[11%]' },
  { label: 'Cliente', width: 'w-[20%]' },
  { label: 'Motivo', width: 'w-[14%]', filter: true },
  { label: 'Situação', width: 'w-[13%]', filter: true },
  { label: 'Valor', width: 'w-[16%] text-right' },
  { label: 'Ações', width: 'text-right' },
];

function Headers({ columns }: { columns: typeof incidentHeadings }) {
  return (
    <thead className="bg-[#f0f1f3] text-xs">
      <tr>
        {columns.map(({ label, width, filter }) => (
          <th
            key={label}
            scope="col"
            className={cn('px-3 py-2.5 first:pl-5 last:pr-5', width)}
          >
            {label}
            {filter && (
              <Filter aria-hidden="true" size={12} className="ml-1 inline" />
            )}
          </th>
        ))}
      </tr>
    </thead>
  );
}

const rowsClass =
  'divide-y divide-slate-200 [&_td]:px-3 [&_td]:py-3.5 [&_td:last-child]:pr-5 [&_tr:nth-child(even)]:bg-slate-50';

export function IncidentsTable({
  rows,
  loading,
  message,
  onOpen,
}: CommonProps & { rows: IncidentRow[] }) {
  return (
    <RecordTable
      label="Lista de ocorrências"
      className="min-w-[830px]"
      empty={!rows.length}
      loading={loading}
      message={message}
    >
      <Headers columns={incidentHeadings} />
      <tbody className={rowsClass}>
        {rows.map((row) => (
          <tr key={row.key}>
            <th scope="row" className="py-3.5 pr-3 pl-5 font-semibold">
              <ControlNumber
                number={row.number}
                reference={row.viewReference}
                onOpen={onOpen}
              />
            </th>
            <td>
              <ControlKindBadge kind={row.kind} />
            </td>
            <td>
              <span className="rounded-sm bg-landing-surface px-1.5 py-0.5">
                {row.reservationNumber}
              </span>
            </td>
            <td className="font-semibold">{row.clientName}</td>
            <td>
              {row.item ? (
                <>
                  {row.item.name}
                  {row.item.reference && (
                    <span className="block text-xs">{row.item.reference}</span>
                  )}
                  {row.item.quantity !== undefined && (
                    <span className="block text-xs">
                      Qtd. {row.item.quantity.toLocaleString('pt-BR')}
                    </span>
                  )}
                </>
              ) : (
                '—'
              )}
            </td>
            <td>
              <IncidentSituationBadge situation={row.situation} />
              {row.confirmation && (
                <span className="mt-1 block text-xs">{row.confirmation}</span>
              )}
            </td>
            <td className="text-right">
              <RowAction row={row} onOpen={onOpen} />
            </td>
          </tr>
        ))}
      </tbody>
    </RecordTable>
  );
}

export function ChargesTable({
  rows,
  loading,
  message,
  onOpen,
}: CommonProps & { rows: ChargeRow[] }) {
  return (
    <RecordTable
      label="Lista de cobranças"
      className="min-w-[810px]"
      empty={!rows.length}
      loading={loading}
      message={message}
    >
      <Headers columns={chargeHeadings} />
      <tbody className={rowsClass}>
        {rows.map((row) => (
          <tr key={row.key}>
            <th scope="row" className="py-3.5 pr-3 pl-5 font-semibold">
              <ControlNumber
                number={row.number}
                reference={row.viewReference}
                onOpen={onOpen}
              />
            </th>
            <td>
              <ControlNumber
                number={row.incident.number}
                reference={row.incident.viewReference}
                onOpen={onOpen}
                linked
              />
            </td>
            <td>
              <span className="rounded-sm bg-landing-surface px-1.5 py-0.5">
                {row.reservationNumber}
              </span>
            </td>
            <td className="font-semibold">{row.clientName}</td>
            <td>
              <ControlKindBadge kind={row.reason} />
            </td>
            <td>
              <IncidentSituationBadge situation={row.situation} />
            </td>
            <td className="text-right font-semibold whitespace-nowrap">
              {formatBrlCents(row.amountCents)}
            </td>
            <td className="text-right">
              <RowAction row={row} onOpen={onOpen} />
            </td>
          </tr>
        ))}
      </tbody>
    </RecordTable>
  );
}
