'use server';
import { revalidatePath } from 'next/cache';
import {
  inventoryId,
  inventoryRead,
  inventoryWrite,
} from '@/services/inventory-transport';
import { readEquipment } from '@/services/equipment';
import {
  readReservationDetails,
  readReservations,
} from '@/services/reservations';
import { initialEquipmentQuery } from '@/services/equipment-types';
import { initialReservationQuery } from '@/services/reservation-types';
import type { OperationName } from '@/services/operations-types';

const map = {
  preliminary: { section: 'incidents', method: 'POST', collection: true },
  complement: { section: 'incidents', method: 'PATCH' },
  resolve: { section: 'incidents', method: 'POST', suffix: '/resolve' },
  charge: { section: 'incidents', method: 'POST', suffix: '/charges' },
  'cancel-charge': {
    section: 'additional-charges',
    method: 'POST',
    suffix: '/cancel',
  },
  recover: { section: 'incidents', method: 'POST', suffix: '/recover' },
  'incident-write-off': {
    section: 'incidents',
    method: 'POST',
    suffix: '/write-off',
  },
  'maintenance-create': {
    section: 'maintenance',
    method: 'POST',
    collection: true,
  },
  'maintenance-edit': { section: 'maintenance', method: 'PATCH' },
  'maintenance-complete': {
    section: 'maintenance',
    method: 'POST',
    suffix: '/complete',
  },
  'maintenance-write-off': {
    section: 'maintenance',
    method: 'POST',
    suffix: '/write-off',
  },
} as const satisfies Record<
  OperationName,
  {
    section: string;
    method: 'POST' | 'PATCH';
    suffix?: string;
    collection?: true;
  }
>;

export async function submitOperation(
  name: OperationName,
  id: string | undefined,
  payload: Record<string, unknown>,
) {
  if (
    !Object.hasOwn(map, name) ||
    !payload ||
    typeof payload !== 'object' ||
    Array.isArray(payload)
  )
    return { status: 'invalid' } as const;
  const {
    section,
    method,
    suffix = '',
    collection = false,
  } = map[name] as {
    section: string;
    method: 'POST' | 'PATCH';
    suffix?: string;
    collection?: boolean;
  };
  if (!collection && !inventoryId(id)) return { status: 'not-found' } as const;
  const base = section + (collection ? '' : '/' + id);
  const result = await inventoryWrite(base + suffix, method, payload);
  if (result.status === 'ok') {
    const data =
      result.response.status !== 204
        ? await result.response.json().catch(() => undefined)
        : undefined;
    for (const path of [
      '/ocorrencias-cobrancas',
      '/manutencao',
      '/equipamentos',
      '/reservas',
      '/devolucoes',
      '/orcamentos',
    ])
      revalidatePath(path);
    return {
      status: 'success',
      id: inventoryId(data?.id) ? data.id : undefined,
    } as const;
  }
  if (result.status === 'error' || result.status === 'unavailable') {
    const checked = await inventoryRead<{ status: 'ready' }>(base).catch(
      () => ({ status: 'error' as const }),
    );
    return {
      status: 'uncertain',
      rechecked: checked.status === 'ready',
    } as const;
  }
  return {
    status: result.status,
    code:
      'code' in result && typeof result.code === 'string'
        ? result.code
        : undefined,
  } as const;
}

export async function operationOptions(
  kind: 'reservation' | 'equipment',
  search: string,
) {
  if (typeof search !== 'string' || search.length > 150)
    return { status: 'error' } as const;
  if (kind === 'reservation') {
    const result = await readReservations({
      ...initialReservationQuery,
      search,
      status: 'rented',
      pageSize: 28,
    });
    return result.status === 'ready'
      ? {
          status: 'ready' as const,
          options: result.rows.map((row) => ({
            id: row.id,
            name: row.number + ' · ' + row.eventName + ' · ' + row.clientName,
          })),
        }
      : { status: result.status };
  }
  if (kind !== 'equipment') return { status: 'error' } as const;
  const result = await readEquipment({
    ...initialEquipmentQuery,
    search,
    status: 'active',
    pageSize: 30,
  });
  return result.status === 'ready'
    ? {
        status: 'ready' as const,
        options: result.equipment.map((row) => ({
          id: row.id,
          name: row.name,
        })),
      }
    : { status: result.status };
}

export async function preliminaryEquipment(id: string) {
  const result = await readReservationDetails(id);
  if (result.status !== 'ready') return { status: result.status };
  return {
    status: 'ready' as const,
    name:
      result.details.reservation.number +
      ' · ' +
      result.details.reservation.eventName,
    options: result.details.operational?.deliveredEquipment ?? [],
    canReport: result.details.reservation.permissions.receive,
  };
}
