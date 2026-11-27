import type { Metadata } from 'next';
import { connection } from 'next/server';
import { ReservationsScreen } from '@/components/reservations/reservations-screen';
import { initialReservationQuery } from '@/services/reservation-types';
import {
  readReservationDetails,
  readReservations,
} from '@/services/reservations';
import { readWorkspaceSession } from '@/services/workspace-session';

export const metadata: Metadata = { title: 'Reservas / Locações | EventRent' };

export default async function ReservationsPage({
  searchParams,
}: PageProps<'/reservas'>) {
  await connection();
  const session = await readWorkspaceSession();
  if (session.status !== 'authenticated') {
    return (
      <ReservationsScreen
        key={session.status}
        initial={{ status: session.status }}
      />
    );
  }
  const initial = await readReservations(initialReservationQuery).catch(
    () => ({ status: 'error' }) as const,
  );
  const { reserva } = await searchParams;
  const linked =
    typeof reserva === 'string'
      ? await readReservationDetails(reserva).catch(
          () => ({ status: 'error' }) as const,
        )
      : undefined;
  return (
    <ReservationsScreen
      key={typeof reserva === 'string' ? reserva : session.status}
      initial={initial}
      linked={linked}
      canQuery
    />
  );
}
