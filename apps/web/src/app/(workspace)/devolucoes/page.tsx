import type { Metadata } from 'next';
import { connection } from 'next/server';
import { ReturnsScreen } from '@/components/returns/returns-screen';
import { initialReturnQuery } from '@/services/return-types';
import { readReturns, readReturnDetails } from '@/services/returns';
import { readWorkspaceSession } from '@/services/workspace-session';

export const metadata: Metadata = { title: 'Devoluções | EventRent' };

export default async function ReturnsPage({
  searchParams,
}: PageProps<'/devolucoes'>) {
  await connection();
  const session = await readWorkspaceSession();
  if (session.status !== 'authenticated') {
    return (
      <ReturnsScreen
        key={session.status}
        initial={{ status: session.status }}
      />
    );
  }
  const initial = await readReturns(initialReturnQuery).catch(
    () => ({ status: 'error' }) as const,
  );
  const { reserva, registro } = await searchParams;
  const ref =
    typeof registro === 'string'
      ? { kind: 'return' as const, id: registro }
      : typeof reserva === 'string'
        ? { kind: 'reservation' as const, id: reserva }
        : undefined;
  const linked = ref
    ? await readReturnDetails(ref).catch(() => ({ status: 'error' }) as const)
    : undefined;
  return (
    <ReturnsScreen
      key={ref?.id ?? session.status}
      initial={initial}
      linked={linked}
      canQuery
    />
  );
}
