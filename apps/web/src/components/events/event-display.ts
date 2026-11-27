import type { EventFailure } from '@/services/event-types';

export const eventFailureMessage: Record<EventFailure['status'], string> = {
  unavailable: 'O serviço de eventos está temporariamente indisponível.',
  'signed-out': 'Entre para acessar os eventos da sua empresa.',
  expired: 'Sua sessão expirou. Entre novamente para continuar.',
  forbidden: 'Você não possui permissão para acessar esta funcionalidade.',
  'not-found': 'Evento não encontrado.',
  conflict:
    'A alteração está em conflito com os dados atuais. Atualize a lista e tente novamente.',
  error: 'Não foi possível carregar os eventos.',
};

export type EventAccessFailure = 'signed-out' | 'expired' | 'forbidden';

export function eventAccessLost(status: string): status is EventAccessFailure {
  return (
    status === 'signed-out' || status === 'expired' || status === 'forbidden'
  );
}
