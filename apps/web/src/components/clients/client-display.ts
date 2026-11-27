import type {
  ClientKind,
  ClientRow,
  ClientsFailure,
} from '@/services/client-types';
import { formatCnpj } from '@/lib/cnpj';
import { formatCpf } from '@/lib/cpf';

export const clientKindLabel: Record<ClientKind, string> = {
  individual: 'Pessoa Física',
  company: 'Pessoa Jurídica',
};

export const clientFailureMessage: Record<ClientsFailure['status'], string> = {
  unavailable: 'O serviço de clientes está temporariamente indisponível.',
  'signed-out': 'Entre para consultar os clientes da sua empresa.',
  expired: 'Sua sessão expirou. Entre novamente para continuar.',
  forbidden: 'Você não possui permissão para acessar esta funcionalidade.',
  'not-found': 'Cliente não encontrado.',
  conflict:
    'Os dados do cliente foram alterados. Atualize a lista e tente novamente.',
  error: 'Não foi possível carregar os clientes.',
};

export function clientLocation(client: ClientRow) {
  return [client.city, client.state].filter(Boolean).join(', ');
}

export function clientDocumentLabel({ kind, documentLabel }: ClientRow) {
  if (!documentLabel) return '—';
  if (kind === 'company' && /^[A-Z0-9]{12}[0-9]{2}$/i.test(documentLabel)) {
    return formatCnpj(documentLabel);
  }
  return kind === 'individual' ? formatCpf(documentLabel) : documentLabel;
}

export function formatClientPhone(value: string) {
  const digits = value.replace(/[()\s-]/g, '');
  return /^\d{10,11}$/.test(digits)
    ? digits.replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3')
    : value;
}
