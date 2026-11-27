import { eventLocalInstant } from '@/lib/event-date-time';
import {
  inventoryId,
  inventoryRead,
  inventoryWrite,
} from './inventory-transport';
import type {
  AvailabilityReport,
  EquipmentAvailabilityResult,
  QuoteAvailabilityResult,
  QuoteConversionResult,
  ReservationCancelResult,
  ReservationDetailsResult,
  ReservationQuery,
  ReservationsResult,
} from './reservation-types';

export async function readReservations(
  query: ReservationQuery,
): Promise<ReservationsResult> {
  const params = new URLSearchParams({
    search: query.search,
    status: query.status,
    page: String(query.page),
    pageSize: String(query.pageSize),
  });
  if (query.period) {
    const endDate = new Date(query.period.endDate + 'T00:00:00Z');
    endDate.setUTCDate(endDate.getUTCDate() + 1);
    const start = eventLocalInstant(query.period.startDate, '00:00');
    const end = eventLocalInstant(endDate.toISOString().slice(0, 10), '00:00');
    if (!start || !end) return { status: 'error' };
    params.set('start', start);
    params.set('end', end);
  }
  const result = await inventoryRead<
    Extract<ReservationsResult, { status: 'ready' }>
  >('reservations?' + params);
  if (result.status === 'ready') return result;
  return { status: result.status === 'conflict' ? 'error' : result.status };
}

export async function readReservationDetails(
  id: string,
): Promise<ReservationDetailsResult> {
  if (!inventoryId(id)) return { status: 'not-found' };
  const result = await inventoryRead<
    Extract<ReservationDetailsResult, { status: 'ready' }>
  >('reservations/' + id);
  if (result.status === 'ready') return result;
  return { status: result.status === 'conflict' ? 'error' : result.status };
}

async function writeReservation(
  id: string,
  operation: 'cancel' | 'edit',
  notes?: string,
): Promise<ReservationCancelResult> {
  if (!inventoryId(id)) return { status: 'not-found' };
  const result = await inventoryWrite(
    'reservations/' + id + (operation === 'cancel' ? '/cancel' : ''),
    operation === 'cancel' ? 'POST' : 'PATCH',
    operation === 'cancel' ? {} : { notes },
  );
  if (result.status === 'ok') return { status: 'success' };
  if (result.status === 'invalid') return { status: 'error' };
  return { status: result.status };
}

export const cancelReservation = (id: string) => writeReservation(id, 'cancel');
export const updateReservationNotes = (id: string, notes: string) =>
  writeReservation(id, 'edit', notes);

export function readQuoteAvailability(
  id: string,
): Promise<QuoteAvailabilityResult> {
  return inventoryId(id)
    ? inventoryRead<QuoteAvailabilityResult>('quotes/' + id + '/availability')
    : Promise.resolve({ status: 'not-found' });
}

export async function convertQuote(id: string): Promise<QuoteConversionResult> {
  if (!inventoryId(id)) return { status: 'not-found' };
  const result = await inventoryWrite(
    'quotes/' + id + '/convert-to-reservation',
    'POST',
    {},
  );
  if (result.status === 'ok') {
    const saved = (await result.response.json()) as { id: string };
    return inventoryId(saved.id)
      ? { status: 'success', id: saved.id }
      : { status: 'error' };
  }
  if (result.status === 'invalid') return { status: 'error' };
  if (result.status === 'conflict') {
    const details = result.details as Partial<AvailabilityReport> | undefined;
    return {
      status: 'conflict',
      code:
        typeof result.code === 'string'
          ? result.code
          : 'reservation-concurrent-change',
      report: Array.isArray(details?.equipment)
        ? (details as AvailabilityReport)
        : undefined,
      reservationId: inventoryId(details?.reservationId)
        ? details?.reservationId
        : undefined,
    };
  }
  return { status: result.status };
}

export async function readEquipmentAvailability(
  id: string,
  start: string,
  end: string,
): Promise<EquipmentAvailabilityResult> {
  if (!inventoryId(id)) return { status: 'not-found' };
  const result = await inventoryRead<EquipmentAvailabilityResult>(
    'equipment/' + id + '/availability?' + new URLSearchParams({ start, end }),
  );
  return result;
}
