'use server';

import { isCalendarDate } from '@/lib/calendar-date';

import {
  readCharges,
  readControlDetails,
  readIncidents,
} from '@/services/incident-charges';
import {
  controlPageSizes,
  type ControlQuery,
  type ControlReference,
} from '@/services/incident-charge-types';

function normalizeQuery(query: ControlQuery | undefined) {
  if (!query) return undefined;
  const { search, kind, status, page, pageSize, origin, confirmed, period } =
    query;
  if (
    typeof search !== 'string' ||
    typeof kind !== 'string' ||
    typeof status !== 'string' ||
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !controlPageSizes.includes(pageSize) ||
    (origin !== undefined && typeof origin !== 'string') ||
    (confirmed !== undefined && typeof confirmed !== 'string') ||
    (period !== undefined &&
      (!isCalendarDate(period?.startDate) ||
        !isCalendarDate(period?.endDate) ||
        period.startDate > period.endDate))
  )
    return undefined;
  return {
    search: search.trim(),
    kind,
    status,
    page,
    pageSize,
    origin,
    confirmed,
    period,
  };
}

export async function queryIncidents(query: ControlQuery) {
  const clean = normalizeQuery(query);
  return clean ? readIncidents(clean) : ({ status: 'error' } as const);
}

export async function queryCharges(query: ControlQuery) {
  const clean = normalizeQuery(query);
  return clean ? readCharges(clean) : ({ status: 'error' } as const);
}

export async function queryControlDetails(reference: ControlReference) {
  if (
    (reference?.tab !== 'incidents' && reference?.tab !== 'charges') ||
    typeof reference.id !== 'string' ||
    !reference.id.trim()
  )
    return { status: 'not-found' } as const;
  const result = await readControlDetails({
    tab: reference.tab,
    id: reference.id,
  });
  if (result.status === 'ready' && result.details.tab !== reference.tab) {
    return { status: 'not-found' } as const;
  }
  return result;
}
