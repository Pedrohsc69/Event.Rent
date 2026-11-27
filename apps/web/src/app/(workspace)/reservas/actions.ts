'use server';

import { revalidatePath } from 'next/cache';
import { isCalendarDate } from '@/lib/calendar-date';
import {
  reservationPageSizes,
  type ReservationQuery,
} from '@/services/reservation-types';
import {
  cancelReservation,
  readReservationDetails,
  readReservations,
  updateReservationNotes,
} from '@/services/reservations';

export async function queryReservations({
  search,
  status,
  period,
  page,
  pageSize,
}: ReservationQuery) {
  if (
    typeof search !== 'string' ||
    typeof status !== 'string' ||
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !reservationPageSizes.includes(pageSize)
  ) {
    return { status: 'error' } as const;
  }
  if (
    period &&
    (!isCalendarDate(period.startDate) ||
      !isCalendarDate(period.endDate) ||
      period.endDate < period.startDate)
  ) {
    return { status: 'error' } as const;
  }
  return readReservations({
    search: search.trim(),
    status,
    period,
    page,
    pageSize,
  });
}

export async function queryReservationDetails(id: string) {
  const result = await readReservationDetails(id);
  if (result.status === 'ready' && !result.details.reservation.permissions.view)
    return { status: 'forbidden' } as const;
  return result;
}

export async function submitReservationCancellation(id: string) {
  const linked = await readReservationDetails(id);
  const result = await cancelReservation(id);
  if (result.status === 'success') {
    revalidatePath('/reservas');
    revalidatePath('/orcamentos');
    if (linked.status === 'ready')
      revalidatePath('/orcamentos/' + linked.details.sourceQuote.id);
  }
  return result;
}

export async function submitReservationNotes(id: string, notes: string) {
  if (typeof notes !== 'string') return { status: 'error' } as const;
  return updateReservationNotes(id, notes);
}
