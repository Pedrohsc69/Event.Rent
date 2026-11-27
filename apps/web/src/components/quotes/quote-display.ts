import { eventLocalInstant } from '@/lib/event-date-time';
import type {
  QuoteFailure,
  QuoteInstants,
  QuotePeriod,
  QuoteRow,
  QuoteStatus,
} from '@/services/quote-types';

export const quoteStatuses = {
  draft: { label: 'Rascunho', badge: 'bg-slate-200 text-slate-700' },
  sent: { label: 'Enviado', badge: 'bg-amber-100 text-amber-900' },
  approved: { label: 'Aprovado', badge: 'bg-emerald-100 text-emerald-800' },
  declined: { label: 'Recusado', badge: 'bg-red-100 text-red-800' },
  cancelled: { label: 'Cancelado', badge: 'bg-slate-100 text-slate-600' },
} satisfies Record<QuoteStatus, { label: string; badge: string }>;

export const quoteStatusOptions = (
  Object.keys(quoteStatuses) as QuoteStatus[]
).map((value) => ({
  value,
  label: quoteStatuses[value].label,
}));

export const quoteCards = [
  { key: 'sent', label: 'Enviados', color: 'bg-[#f5ece0] text-amber-800' },
  {
    key: 'approved',
    label: 'Aprovados',
    color: 'bg-[#deefea] text-emerald-700',
  },
  { key: 'draft', label: 'Rascunhos', color: 'bg-[#e5e7eb]' },
] as const;

export const quoteFailureMessage: Record<QuoteFailure['status'], string> = {
  unavailable: 'O serviço de orçamentos está temporariamente indisponível.',
  'signed-out': 'Entre para acessar os orçamentos da sua empresa.',
  expired: 'Sua sessão expirou. Entre novamente para continuar.',
  forbidden: 'Você não possui permissão para acessar esta funcionalidade.',
  'not-found': 'Orçamento não encontrado.',
  conflict:
    'O orçamento foi alterado ou entrou em conflito com os dados atuais. Atualize e tente novamente.',
  error: 'Não foi possível carregar os orçamentos.',
};

export function quoteAccessLost(status: string) {
  return (
    status === 'signed-out' || status === 'expired' || status === 'forbidden'
  );
}

export function canEditQuote({ status, actions }: QuoteRow) {
  return (status === 'draft' || status === 'sent') && actions.edit;
}

export function quoteDetailsPath(id: string) {
  return `/orcamentos/${encodeURIComponent(id)}`;
}

export function quoteRentalPeriod(
  values: QuotePeriod,
  previous?: QuotePeriod & QuoteInstants,
) {
  function instant(value: string) {
    const [date, time] = value.split('T');
    return time ? eventLocalInstant(date, time) : undefined;
  }
  const startAt =
    previous && previous.startDate === values.startDate
      ? previous.startAt
      : instant(values.startDate);
  const endAt =
    previous && previous.endDate === values.endDate
      ? previous.endAt
      : instant(values.endDate);
  const duration = Date.parse(endAt ?? '') - Date.parse(startAt ?? '');
  const errors = {
    startDate: startAt
      ? undefined
      : 'Informe uma data e hora inicial válida em São Paulo.',
    endDate: !endAt
      ? 'Informe uma data e hora final válida em São Paulo.'
      : duration <= 0
        ? 'O término da locação deve ser posterior ao início.'
        : undefined,
  };
  return {
    startAt,
    endAt,
    duration,
    days: duration > 0 ? Math.ceil(duration / 86400000) : undefined,
    errors,
  };
}
