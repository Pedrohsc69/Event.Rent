'use server';

import {
  changeEvent,
  readEvent,
  readEventClients,
  readEvents,
} from '@/services/events';
import type { EventChange, EventQuery } from '@/services/event-types';

export async function queryEvents({
  search,
  status,
  page,
  pageSize,
}: EventQuery) {
  return readEvents({
    search: typeof search === 'string' ? search.trim() : '',
    status,
    page,
    pageSize,
  });
}

export async function queryEvent(id: string) {
  return readEvent(id);
}

export async function queryEventClients() {
  return readEventClients();
}

export async function submitEvent(change: EventChange) {
  return changeEvent(change);
}
