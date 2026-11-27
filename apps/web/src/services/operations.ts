import 'server-only';
import { handoffQuery } from './handoffs';
import { inventoryId, inventoryRead } from './inventory-transport';
export type Section = 'incidents' | 'additional-charges' | 'maintenance';
export type ListResponse<Row> = {
  status: 'ready';
  rows: Row[];
  filteredTotal: number;
  counts: Record<string, number>;
  typeCounts?: Record<string, number>;
};
export function readOperationList<Row>(
  section: Section,
  input: {
    search: string;
    status: string;
    page: number;
    pageSize: number;
    kind?: string;
    origin?: string;
    confirmed?: string;
    period?: { startDate: string; endDate: string };
  },
) {
  const params = handoffQuery(input);
  if (!params) return Promise.resolve({ status: 'error' } as const);
  if (input.status === 'all') params.delete('status');
  if (input.kind && input.kind !== 'all') params.set('type', input.kind);
  if (input.origin && input.origin !== 'all')
    params.set('origin', input.origin);
  if (input.confirmed && input.confirmed !== 'all')
    params.set('confirmed', input.confirmed);
  return inventoryRead<ListResponse<Row>>(section + '?' + params);
}
export function readOperationDetail<T>(section: Section, id: string) {
  return inventoryId(id)
    ? inventoryRead<{ status: 'ready'; details: T }>(section + '/' + id)
    : Promise.resolve({ status: 'not-found' } as const);
}
