import { formatWorkspaceDateTime } from '@/lib/calendar-date';
import type { DeliveryFailure, DeliveryRow } from '@/services/delivery-types';

export const deliveryCards = [
  {
    key: 'completed',
    label: 'Entregues',
    color: 'bg-[#deefea] text-emerald-700',
  },
  { key: 'pending', label: 'Pendentes', color: 'bg-[#f3ecee] text-[#be1515]' },
] as const;

export const deliveryBadgeColors = {
  completed: 'bg-[#e0f2ec] text-emerald-800',
  pending: 'bg-[#f8eaea] text-red-700',
  neutral: 'bg-slate-100 text-landing-copy',
} satisfies Record<DeliveryRow['situation']['tone'], string>;

export const deliveryFailures: Record<DeliveryFailure['status'], string> = {
  unavailable: 'O serviço de entregas está temporariamente indisponível.',
  'signed-out': 'Entre para consultar as entregas da sua empresa.',
  expired: 'Sua sessão expirou. Entre novamente para continuar.',
  forbidden: 'Você não tem permissão para acessar este recurso.',
  'not-found': 'Entrega não encontrada.',
  error: 'Não foi possível carregar as entregas.',
};

export function formatDeliveryDate(value?: string) {
  const moment = formatWorkspaceDateTime(value);
  return moment?.time ? `${moment.date} ${moment.time}` : moment?.date;
}
