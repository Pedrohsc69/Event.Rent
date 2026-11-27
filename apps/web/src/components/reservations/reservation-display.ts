import type {
  ReservationFailure,
  ReservationRow,
} from '@/services/reservation-types';

export const reservationCards = [
  {
    key: 'reserved',
    label: 'Reservadas',
    color: 'bg-[#e2e7ec] text-[#294568]',
  },
  { key: 'rented', label: 'Em Locação', color: 'bg-[#dde6f4] text-[#003eaa]' },
  { key: 'returned', label: 'Devolvidas', color: 'bg-[#e5e7eb]' },
  {
    key: 'cancelled',
    label: 'Canceladas',
    color: 'bg-[#f3ecee] text-[#be1515]',
  },
] as const;

// These are presentation tones. They do not define states or transitions.
export const reservationBadgeColors = {
  reserved: 'bg-[#e8ecf0] text-[#294568]',
  delivered: 'bg-[#e0f2ec] text-emerald-800',
  rented: 'bg-[#dde6f4] text-[#003eaa]',
  returned: 'bg-[#e5e7eb] text-landing-copy',
  cancelled: 'bg-[#f8eaea] text-red-700',
  neutral: 'bg-slate-100 text-landing-copy',
} satisfies Record<ReservationRow['situation']['tone'], string>;

export const reservationFailures: Record<ReservationFailure['status'], string> =
  {
    unavailable: 'O serviço de reservas está temporariamente indisponível.',
    'signed-out': 'Entre para consultar as reservas da sua empresa.',
    expired: 'Sua sessão expirou. Entre novamente para continuar.',
    forbidden: 'Você não tem permissão para acessar este recurso.',
    'not-found': 'Reserva não encontrada.',
    error: 'Não foi possível carregar as reservas.',
  };

export function reservationAccessLost(status: string) {
  return (
    status === 'signed-out' || status === 'expired' || status === 'forbidden'
  );
}

export function canCancelReservation(row: ReservationRow, available: boolean) {
  return available && row.permissions.cancel && row.deliveryRecorded === false;
}
