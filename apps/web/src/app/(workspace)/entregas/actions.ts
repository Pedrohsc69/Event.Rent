'use server';

import { isCalendarDate } from '@/lib/calendar-date';
import { revalidatePath } from 'next/cache';
import { writeHandoff, type HandoffChange } from '@/services/handoffs';
import { readDeliveries, readDeliveryDetails } from '@/services/deliveries';
import {
  deliveryPageSizes,
  type DeliveryQuery,
  type DeliveryReference,
} from '@/services/delivery-types';

export async function queryDeliveries({
  search,
  status,
  period,
  page,
  pageSize,
}: DeliveryQuery) {
  if (
    typeof search !== 'string' ||
    typeof status !== 'string' ||
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !deliveryPageSizes.includes(pageSize)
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
  return readDeliveries({
    search: search.trim(),
    status,
    period: dates,
    page,
    pageSize,
  });
}

export async function queryDeliveryDetails(reference: DeliveryReference) {
  if (
    (reference?.kind !== 'delivery' && reference?.kind !== 'reservation') ||
    typeof reference.id !== 'string' ||
    !reference.id.trim()
  ) {
    return { status: 'not-found' } as const;
  }
  return readDeliveryDetails({ kind: reference.kind, id: reference.id });
}

export async function submitHandoff(input: HandoffChange, id?: string) {
  let result = await writeHandoff('deliveries', input, id).catch(
    () => ({ status: 'error' }) as const,
  );
  if (!id && (result.status === 'error' || result.status === 'unavailable')) {
    const persisted = await readDeliveryDetails({
      kind: 'reservation',
      id: input.reservationId,
    }).catch(() => ({ status: 'error' }) as const);
    if (persisted.status === 'ready' && persisted.details.deliveryId)
      result = { status: 'success' } as const;
  }
  if (result.status === 'success')
    for (const path of [
      '/entregas',
      '/devolucoes',
      '/reservas',
      '/equipamentos',
      '/orcamentos',
    ])
      revalidatePath(path);
  return result;
}
