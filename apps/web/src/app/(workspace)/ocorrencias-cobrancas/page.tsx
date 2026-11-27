import type { Metadata } from 'next';
import { connection } from 'next/server';
import { IncidentChargesScreen } from '@/components/incident-charges/incident-charges-screen';
import {
  readCharges,
  readControlDetails,
  readIncidents,
} from '@/services/incident-charges';
import {
  initialControlQueries,
  type ControlReference,
} from '@/services/incident-charge-types';
import { readWorkspaceSession } from '@/services/workspace-session';

export const metadata: Metadata = {
  title: 'Ocorrências e Cobranças | EventRent',
};

export default async function IncidentChargesPage({
  searchParams,
}: PageProps<'/ocorrencias-cobrancas'>) {
  await connection();
  const session = await readWorkspaceSession();
  if (session.status !== 'authenticated') {
    const initial = { status: session.status };
    return (
      <IncidentChargesScreen
        key={session.status}
        initialIncidents={initial}
        initialCharges={initial}
      />
    );
  }
  const { ocorrencia, cobranca, relato } = await searchParams;
  const reference: ControlReference | undefined =
    typeof ocorrencia === 'string'
      ? { tab: 'incidents', id: ocorrencia }
      : typeof cobranca === 'string'
        ? { tab: 'charges', id: cobranca }
        : undefined;
  const [incidents, charges, linked] = await Promise.all([
    readIncidents(initialControlQueries.incidents).catch(
      () => ({ status: 'error' }) as const,
    ),
    readCharges(initialControlQueries.charges).catch(
      () => ({ status: 'error' }) as const,
    ),
    reference
      ? readControlDetails(reference).catch(
          () => ({ status: 'error' }) as const,
        )
      : undefined,
  ]);
  return (
    <IncidentChargesScreen
      key={
        reference?.id ?? (typeof relato === 'string' ? relato : session.status)
      }
      initialIncidents={incidents}
      initialCharges={charges}
      canQuery
      linked={reference && linked ? { reference, result: linked } : undefined}
      preliminaryReservation={typeof relato === 'string' ? relato : undefined}
    />
  );
}
