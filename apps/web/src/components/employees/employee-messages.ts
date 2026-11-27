import type { EmployeeFailure } from '@/services/employee-types';

export const employeeFailureMessage: Record<EmployeeFailure['status'], string> =
  {
    unavailable: 'A gestão de funcionários está temporariamente indisponível.',
    'signed-out':
      'Entre com uma conta de Administrador para acessar esta funcionalidade.',
    expired: 'Sua sessão expirou. Entre novamente para continuar.',
    forbidden: 'Você não possui permissão para acessar esta funcionalidade.',
    'not-found': 'Funcionário não encontrado.',
    conflict:
      'A alteração está em conflito com os dados atuais. Revise os campos e tente novamente.',
    error: 'Não foi possível carregar os funcionários.',
  };

export function employeeAccessLost(status: EmployeeFailure['status']) {
  return (
    status === 'signed-out' || status === 'expired' || status === 'forbidden'
  );
}
