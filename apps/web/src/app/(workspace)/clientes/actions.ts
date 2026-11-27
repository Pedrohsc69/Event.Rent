'use server';

import type { ClientMutation, ClientQuery } from '@/services/client-types';
import { changeClient, readClient, readClients } from '@/services/clients';

export async function queryClients({
  search,
  status,
  page,
  pageSize,
  nameOrder,
}: ClientQuery) {
  return readClients({
    search: typeof search === 'string' ? search.trim() : '',
    status,
    page,
    pageSize,
    nameOrder,
  });
}

export async function queryClient(id: string) {
  return readClient(id);
}

export async function submitClient(change: ClientMutation) {
  return changeClient(change);
}
