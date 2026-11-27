import type { Metadata } from 'next';
import { connection } from 'next/server';
import { DeliveriesScreen } from '@/components/deliveries/deliveries-screen';
import { readDeliveries, readDeliveryDetails } from '@/services/deliveries';
import { initialDeliveryQuery } from '@/services/delivery-types';
import { readWorkspaceSession } from '@/services/workspace-session';

export const metadata: Metadata = { title: 'Entregas | EventRent' };

export default async function DeliveriesPage({
  searchParams,
}: PageProps<'/entregas'>) {
  await connection();
  const session = await readWorkspaceSession();
  if (session.status !== 'authenticated') {
    return (
      <DeliveriesScreen
        key={session.status}
        initial={{ status: session.status }}
      />
    );
  }
  const initial = await readDeliveries(initialDeliveryQuery).catch(
    () => ({ status: 'error' }) as const,
  );
  const { reserva, registro } = await searchParams;
  const ref =
    typeof registro === 'string'
      ? { kind: 'delivery' as const, id: registro }
      : typeof reserva === 'string'
        ? { kind: 'reservation' as const, id: reserva }
        : undefined;
  const linked = ref
    ? await readDeliveryDetails(ref).catch(() => ({ status: 'error' }) as const)
    : undefined;
  return (
    <DeliveriesScreen
      key={ref?.id ?? session.status}
      initial={initial}
      linked={linked}
      canQuery
    />
  );
}
