import { CircleCheck, Hourglass, TriangleAlert } from 'lucide-react';
import { RecordBadge } from '@/components/ui/record-table';
import { formatWorkspaceDateTime } from '@/lib/calendar-date';
import type { ReturnFailure, ReturnRow } from '@/services/return-types';

export const returnCards = [
  {
    key: 'returned',
    label: 'Devolvidas',
    color: 'bg-[#deefea] text-emerald-700',
    showProgress: false,
  },
  { key: 'overdue', label: 'Atrasadas', color: 'bg-[#f4ede3] text-amber-700' },
  {
    key: 'pending',
    label: 'Pendentes',
    color: 'bg-[#e5edfc] text-landing-link',
  },
] as const;

const badgePresentation = {
  returned: { className: 'bg-[#e0f2ec] text-emerald-800', Icon: CircleCheck },
  overdue: { className: 'bg-[#f9eee1] text-amber-800', Icon: TriangleAlert },
  pending: { className: 'bg-[#e5edfc] text-landing-link', Icon: Hourglass },
  neutral: { className: 'bg-slate-100 text-landing-copy', Icon: undefined },
} satisfies Record<
  ReturnRow['situation']['tone'],
  { className: string; Icon?: typeof CircleCheck }
>;

export const returnFailures: Record<ReturnFailure['status'], string> = {
  unavailable: 'O serviço de devoluções está temporariamente indisponível.',
  'signed-out': 'Entre para consultar as devoluções da sua empresa.',
  expired: 'Sua sessão expirou. Entre novamente para continuar.',
  forbidden: 'Você não tem permissão para acessar este recurso.',
  'not-found': 'Devolução não encontrada.',
  error: 'Não foi possível carregar as devoluções.',
};

export function ReturnStatusBadge({ situation }: Pick<ReturnRow, 'situation'>) {
  const { className, Icon } = badgePresentation[situation.tone];
  return (
    <RecordBadge
      label={situation.label}
      className={className}
      icon={Icon && <Icon aria-hidden="true" size={12} />}
    />
  );
}

export function ReturnDate({
  value,
  separateTime,
}: {
  value?: string;
  separateTime?: boolean;
}) {
  const moment = formatWorkspaceDateTime(value);
  if (!moment) return <>Indisponível</>;
  return (
    <time dateTime={value}>
      {moment.date}
      {moment.time &&
        (separateTime ? (
          <span className="block text-xs">{moment.time}</span>
        ) : (
          ` ${moment.time}`
        ))}
    </time>
  );
}
