import type { Metadata } from 'next';
import { connection } from 'next/server';
import { MaintenanceScreen } from '@/components/maintenance/maintenance-screen';
import {
  readMaintenance,
  readMaintenanceDetails,
} from '@/services/maintenance';
import { initialMaintenanceQuery } from '@/services/maintenance-types';
import { readWorkspaceSession } from '@/services/workspace-session';

export const metadata: Metadata = { title: 'Manutenção | EventRent' };

export default async function MaintenancePage({
  searchParams,
}: PageProps<'/manutencao'>) {
  await connection();
  const session = await readWorkspaceSession();
  if (session.status !== 'authenticated') {
    return (
      <MaintenanceScreen
        key={session.status}
        initial={{ status: session.status }}
      />
    );
  }
  const { registro } = await searchParams;
  const id = typeof registro === 'string' ? registro : undefined;
  const [initial, linked] = await Promise.all([
    readMaintenance(initialMaintenanceQuery).catch(
      () => ({ status: 'error' }) as const,
    ),
    id
      ? readMaintenanceDetails(id).catch(() => ({ status: 'error' }) as const)
      : undefined,
  ]);
  return (
    <MaintenanceScreen
      key={id ?? session.status}
      initial={initial}
      linked={id && linked ? { id, result: linked } : undefined}
      canQuery
    />
  );
}
