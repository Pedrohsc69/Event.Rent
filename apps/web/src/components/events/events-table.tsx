import { CalendarDays, Filter } from 'lucide-react';
import {
  RecordActions,
  RecordTable,
  StatusBadge,
  type RecordAction,
} from '@/components/ui/record-table';
import { cn } from '@/lib/utils';
import type { EventPeriod, EventRow } from '@/services/event-types';
import { formatWorkspaceDateTime } from '@/lib/calendar-date';

export type EventAction = RecordAction;

export function EventDates({ startAt, endAt }: EventPeriod) {
  const start = formatWorkspaceDateTime(startAt);
  const end = formatWorkspaceDateTime(endAt);
  if (!start && !end) return '—';
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <CalendarDays aria-hidden="true" size={16} className="shrink-0" />
      <span>
        {start && (
          <time dateTime={startAt}>
            {start.date} {start.time}
          </time>
        )}
        {end && (
          <>
            {start && ' – '}
            <time dateTime={endAt}>
              {end.date} {end.time}
            </time>
          </>
        )}
      </span>
    </span>
  );
}

export function EventsTable({
  events,
  loading,
  message,
  onAction,
}: {
  events: EventRow[];
  loading: boolean;
  message?: string;
  onAction: (action: EventAction, event: EventRow) => void;
}) {
  return (
    <RecordTable
      label="Tabela de eventos"
      className="min-w-[40rem]"
      empty={!events.length}
      loading={loading}
      message={message}
    >
      <thead className="bg-slate-100 text-xs font-semibold">
        <tr>
          <th scope="col" className="w-[47%] px-4 py-3 sm:px-6">
            Evento
          </th>
          <th scope="col" className="w-[27%] px-4 py-3">
            Data da Realização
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
        {events.map((event) => (
          <tr
            key={event.id}
            className={cn(
              'even:bg-slate-50',
              event.status === 'inactive' && 'text-slate-600',
            )}
          >
            <th
              scope="row"
              className="px-4 py-4 text-base/5 font-semibold wrap-anywhere sm:px-6"
            >
              {event.name}
              {event.location && (
                <span className="mt-0.5 block text-xs/4 font-normal">
                  {event.location}
                </span>
              )}
            </th>
            <td className="px-4 py-3">
              <EventDates startAt={event.startAt} endAt={event.endAt} />
            </td>
            <td className="px-4 py-3">
              <StatusBadge status={event.status} />
            </td>
            <td className="px-4 py-3">
              <RecordActions
                label="evento"
                status={event.status}
                permissions={event.actions}
                hideUnavailableActivation
                onAction={(action) => {
                  if (event.actions[action]) onAction(action, event);
                }}
              />
            </td>
          </tr>
        ))}
      </tbody>
    </RecordTable>
  );
}
