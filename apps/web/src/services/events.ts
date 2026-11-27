import { eventFormDateTime, eventLocalInstant } from '@/lib/event-date-time';
import {
  inventoryId,
  inventoryRead,
  inventoryWrite,
} from './inventory-transport';
import type {
  EventChange,
  EventChangeResult,
  EventClientsResult,
  EventDetailsResult,
  EventOptionsResult,
  EventQuery,
  EventResult,
} from './event-types';

export function readEventClients(): Promise<EventClientsResult> {
  return inventoryRead<EventClientsResult>('clients/options');
}

export function readEventOptions(
  clientId: string,
): Promise<EventOptionsResult> {
  if (!inventoryId(clientId)) return Promise.resolve({ status: 'not-found' });
  return inventoryRead<EventOptionsResult>(
    `events/options?${new URLSearchParams({ clientId })}`,
  );
}

export function readEvents(query: EventQuery): Promise<EventResult> {
  const params = new URLSearchParams({
    search: query.search,
    status: query.status,
    page: String(query.page),
    pageSize: String(query.pageSize),
  });
  return inventoryRead<EventResult>(`events?${params}`);
}

export async function readEvent(id: string): Promise<EventDetailsResult> {
  if (!inventoryId(id)) return { status: 'not-found' };
  const result = await inventoryRead<EventDetailsResult>(`events/${id}`);
  if (result.status !== 'ready' || !result.event.startAt || !result.event.endAt)
    return result;
  const start = eventFormDateTime(result.event.startAt);
  const end = eventFormDateTime(result.event.endAt);
  return {
    ...result,
    editableFields: {
      name: result.event.name,
      location: result.event.location ?? '',
      description: result.description ?? '',
      startDate: start.date,
      startTime: start.time,
      endDate: end.date,
      endTime: end.time,
    },
  };
}

export async function changeEvent(
  change: EventChange,
): Promise<EventChangeResult> {
  const { operation } = change;
  const create = operation === 'create';
  if (!create && !inventoryId(change.id)) return { status: 'not-found' };
  const path = create ? 'events' : `events/${change.id}`;
  let body: object;
  const statusChange = operation === 'activate' || operation === 'deactivate';
  if (statusChange) {
    body = { status: operation === 'activate' ? 'ATIVO' : 'INATIVO' };
  } else if (operation === 'create' || operation === 'update') {
    const {
      name,
      location,
      description,
      startDate,
      startTime,
      endDate,
      endTime,
      clientId,
    } = change.fields;
    const sendsStart =
      create || startDate !== undefined || startTime !== undefined;
    const sendsEnd = create || endDate !== undefined || endTime !== undefined;
    const startAt = sendsStart
      ? eventLocalInstant(startDate ?? '', startTime ?? '')
      : undefined;
    const endAt = sendsEnd
      ? eventLocalInstant(endDate ?? '', endTime ?? '')
      : undefined;
    if ((sendsStart && !startAt) || (sendsEnd && !endAt)) {
      return {
        status: 'invalid',
        errors: {
          startTime:
            sendsStart && !startAt
              ? 'Informe um horário inicial válido em São Paulo.'
              : undefined,
          endTime:
            sendsEnd && !endAt
              ? 'Informe um horário final válido em São Paulo.'
              : undefined,
        },
      };
    }
    if (create && !inventoryId(clientId))
      return {
        status: 'invalid',
        errors: { clientId: 'Selecione um cliente ativo.' },
      };
    body = {
      name,
      location,
      description,
      startAt,
      endAt,
      ...(create && { clientId }),
    };
  } else {
    return { status: 'invalid', errors: {} };
  }
  const result = await inventoryWrite(
    statusChange ? `${path}/status` : path,
    create ? 'POST' : 'PATCH',
    body,
  );
  if (result.status === 'ok') return { status: 'success' };
  if (
    create &&
    (result.status === 'not-found' ||
      (result.status === 'conflict' && result.code === 'event-client-inactive'))
  )
    return {
      status: 'invalid',
      errors: { clientId: 'Selecione um cliente ativo da sua empresa.' },
    };
  if (result.status === 'invalid') {
    return {
      status: 'invalid',
      errors:
        result.code === 'invalid-event-period'
          ? { endTime: 'O término deve ser posterior ao início.' }
          : {},
    };
  }
  return { status: result.status };
}
