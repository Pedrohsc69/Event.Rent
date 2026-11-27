'use server';

import { isCalendarDate } from '@/lib/calendar-date';
import { revalidatePath } from 'next/cache';
import { writeHandoff, type HandoffChange } from '@/services/handoffs';
import {
  returnPageSizes,
  type ReturnQuery,
  type ReturnReference,
} from '@/services/return-types';
import { readReturnDetails, readReturns } from '@/services/returns';

export async function queryReturns({
  search,
  status,
  period,
  page,
  pageSize,
}: ReturnQuery) {
  if (
    typeof search !== 'string' ||
    typeof status !== 'string' ||
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !returnPageSizes.includes(pageSize)
  ) {
    return { status: 'error' } as const;
  }
  const dates = period && {
    startDate: period.startDate,
    endDate: period.endDate,
  };
  if (
    dates &&
    (!isCalendarDate(dates.startDate) ||
      !isCalendarDate(dates.endDate) ||
      dates.endDate < dates.startDate)
  ) {
    return { status: 'error' } as const;
  }
  return readReturns({
    search: search.trim(),
    status,
    period: dates,
    page,
    pageSize,
  });
}

export async function queryReturnDetails(reference: ReturnReference) {
  if (
    (reference?.kind !== 'return' && reference?.kind !== 'reservation') ||
    typeof reference.id !== 'string' ||
    !reference.id.trim()
  ) {
    return { status: 'not-found' } as const;
  }
  return readReturnDetails({ kind: reference.kind, id: reference.id });
}

export async function submitHandoff(input: HandoffChange, id?: string) {
  let result = await writeHandoff('returns', input, id).catch(
    () => ({ status: 'error' }) as const,
  );
  if (!id && (result.status === 'error' || result.status === 'unavailable')) {
    const persisted = await readReturnDetails({
      kind: 'reservation',
      id: input.reservationId,
    }).catch(() => ({ status: 'error' }) as const);
    if (persisted.status === 'ready' && persisted.details.returnId)
      result = { status: 'success' } as const;
  }
  if (result.status === 'success')
    for (const path of [
      '/entregas',
      '/devolucoes',
      '/reservas',
      '/equipamentos',
      '/orcamentos',
      '/ocorrencias-cobrancas',
      '/manutencao',
    ])
      revalidatePath(path);
  return result;
}
