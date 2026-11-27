import { ReservationsScreen } from '@/components/reservations/reservations-screen';

export default function LoadingReservations() {
  return <ReservationsScreen initial={{ status: 'loading' }} />;
}
