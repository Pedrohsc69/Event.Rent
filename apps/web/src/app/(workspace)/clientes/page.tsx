import type { Metadata } from 'next';
import { connection } from 'next/server';
import { ClientsScreen } from '@/components/clients/clients-screen';
import {
  initialClientQuery,
  type ClientsResult,
} from '@/services/client-types';
import { readClients } from '@/services/clients';
import { readWorkspaceSession } from '@/services/workspace-session';

export const metadata: Metadata = { title: 'Clientes | EventRent' };

export default async function ClientsPage() {
  await connection();
  const session = await readWorkspaceSession();
  let initial: ClientsResult;
  try {
    initial = await readClients(initialClientQuery);
  } catch {
    initial = { status: 'error' };
  }
  return (
    <ClientsScreen
      initial={initial}
      canQuery={
        session.status === 'authenticated' && !session.mustChangePassword
      }
    />
  );
}
