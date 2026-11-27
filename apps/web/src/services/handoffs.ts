import { eventLocalInstant } from '@/lib/event-date-time';
import {
  inventoryId,
  inventoryRead,
  inventoryWrite,
} from './inventory-transport';

export type HandoffMetadata = {
  reservationId: string;
  deliveryId?: string;
  returnId?: string;
  deliveryAt?: string;
  recordedBy?: string;
  createdAt?: string;
  updatedAt?: string;
  canRegister: boolean;
  canEdit: boolean;
  impediments?: string[];
  shortages?: {
    equipmentId: string;
    equipmentName: string;
    shortageQuantity: number | string;
  }[];
};
export type HandoffChange = {
  reservationId: string;
  effectiveAt?: string;
  receivedBy?: string;
  notes?: string;
  reconciliation?: {
    incidentId: string;
    decision: 'confirm' | 'discard';
    reason?: string;
  }[];
  items?: (
    | { itemId: string; quantity: number }
    | {
        equipmentId: string;
        returned: number;
        damaged: number;
        lost: number;
        damageDescription?: string;
        lossDescription?: string;
      }
  )[];
};

export function handoffQuery(query: {
  search: string;
  status: string;
  page: number;
  pageSize: number;
  period?: { startDate: string; endDate: string };
}) {
  const params = new URLSearchParams({
    search: query.search,
    status: query.status,
    page: String(query.page),
    pageSize: String(query.pageSize),
  });
  if (!query.period) return params;
  const last = new Date(query.period.endDate + 'T00:00:00Z');
  if (!Number.isFinite(last.getTime())) return undefined;
  last.setUTCDate(last.getUTCDate() + 1);
  const start = eventLocalInstant(query.period.startDate, '00:00');
  const end = eventLocalInstant(last.toISOString().slice(0, 10), '00:00');
  if (!start || !end) return undefined;
  params.set('start', start);
  params.set('end', end);
  return params;
}

export function readHandoff<T>(
  section: 'deliveries' | 'returns',
  ref: { id: string; kind: string },
) {
  if (!inventoryId(ref.id))
    return Promise.resolve({ status: 'not-found' } as const);
  return inventoryRead<T>(
    section + (ref.kind === 'reservation' ? '/reservations/' : '/') + ref.id,
  );
}

export async function writeHandoff(
  kind: 'deliveries' | 'returns',
  input: HandoffChange,
  id?: string,
) {
  if (
    !inventoryId(input?.reservationId) ||
    (id !== undefined && !inventoryId(id))
  )
    return { status: 'not-found' } as const;
  const { reservationId, items, ...fields } = input;
  const result = await inventoryWrite(
    kind + (id ? '/' + id : ''),
    id ? 'PATCH' : 'POST',
    id ? fields : { ...fields, reservationId, items },
  );
  if (result.status === 'ok') return { status: 'success' } as const;
  if (result.status === 'invalid' || result.status === 'conflict') {
    const details = result.details as
      | {
          equipment?: {
            equipmentName: string;
            shortageQuantity: number | string;
          }[];
        }
      | undefined;
    return {
      status: 'rejected',
      code: typeof result.code === 'string' ? result.code : undefined,
      equipment: details?.equipment,
    } as const;
  }
  return { status: result.status } as const;
}
export type HandoffResult = Awaited<ReturnType<typeof writeHandoff>>;
