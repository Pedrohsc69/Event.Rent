import type { EquipmentFailure } from '@/services/equipment-types';

export const equipmentFailureMessage: Record<
  EquipmentFailure['status'],
  string
> = {
  unavailable: 'O serviço de equipamentos está temporariamente indisponível.',
  'signed-out': 'Entre para acessar os equipamentos da sua empresa.',
  expired: 'Sua sessão expirou. Entre novamente para continuar.',
  forbidden: 'Você não possui permissão para acessar esta funcionalidade.',
  'not-found': 'Equipamento não encontrado.',
  conflict:
    'O equipamento não pode ser alterado nas condições atuais. Atualize a lista e tente novamente.',
  error: 'Não foi possível carregar os equipamentos.',
};

export type EquipmentAccessFailure = 'signed-out' | 'expired' | 'forbidden';

export function equipmentAccessLost(
  status: EquipmentFailure['status'],
): status is EquipmentAccessFailure {
  return (
    status === 'signed-out' || status === 'expired' || status === 'forbidden'
  );
}
