import { Trash2, TriangleAlert, Wrench } from 'lucide-react';
import { RecordBadge } from '@/components/ui/record-table';
import type { ControlTab, IncidentRow } from '@/services/incident-charge-types';

export const controlTabs = {
  incidents: {
    label: 'Ocorrências',
    total: 'Total de Ocorrências',
    placeholder: 'Buscar ocorrência por número, reserva ou cliente...',
    cards: [
      {
        key: 'pending',
        label: 'Pendentes',
        color: 'bg-[#f5ece0] text-amber-700',
      },
      {
        key: 'inProgress',
        label: 'Em tratamento',
        color: 'bg-[#e3ebfb] text-landing-link',
      },
      {
        key: 'resolved',
        label: 'Resolvidas',
        color: 'bg-emerald-100 text-emerald-800',
      },
    ],
    empty: 'Nenhuma ocorrência registrada.',
    noMatch: 'Nenhuma ocorrência encontrada.',
    missing: 'Ocorrência não encontrada.',
  },
  charges: {
    label: 'Cobranças',
    total: 'Total de Cobranças',
    placeholder: 'Buscar cobrança por número, ocorrência ou reserva...',
    cards: [
      {
        key: 'active',
        label: 'Ativas',
        color: 'bg-[#e3ebfb] text-landing-link',
      },
      {
        key: 'canceled',
        label: 'Canceladas',
        color: 'bg-slate-200 text-landing-copy',
      },
    ],
    empty: 'Nenhuma cobrança adicional registrada.',
    noMatch: 'Nenhuma cobrança encontrada.',
    missing: 'Cobrança não encontrada.',
  },
} as const;

export function controlFailureMessage(status: string, tab: ControlTab) {
  switch (status) {
    case 'unavailable':
      return `O serviço de ${controlTabs[tab].label.toLowerCase()} está temporariamente indisponível.`;
    case 'signed-out':
      return 'Entre para consultar os registros da sua empresa.';
    case 'expired':
      return 'Sua sessão expirou. Entre novamente para continuar.';
    case 'forbidden':
      return 'Você não tem permissão para acessar este recurso.';
    case 'not-found':
      return controlTabs[tab].missing;
    default:
      return 'Não foi possível carregar os registros.';
  }
}

const kindPresentation = {
  damage: { className: 'bg-[#e8effd] text-landing-link', Icon: Wrench },
  delay: { className: 'bg-[#f9eee1] text-amber-800', Icon: TriangleAlert },
  loss: { className: 'bg-[#f8e5e5] text-red-700', Icon: Trash2 },
  neutral: { className: 'bg-slate-100 text-landing-copy', Icon: undefined },
};
const situationColors = {
  blue: 'bg-[#e8effd] text-landing-link',
  amber: 'bg-[#f9eee1] text-amber-800',
  green: 'bg-emerald-100 text-emerald-800',
  neutral: 'bg-slate-200 text-slate-700',
};

export function ControlKindBadge({ kind }: { kind: IncidentRow['kind'] }) {
  const { className, Icon } = kindPresentation[kind.tone];
  return (
    <RecordBadge
      label={kind.label}
      className={className}
      icon={Icon && <Icon aria-hidden="true" size={12} />}
    />
  );
}

export function IncidentSituationBadge({
  situation,
}: Pick<IncidentRow, 'situation'>) {
  if (!situation) return <>—</>;
  return (
    <RecordBadge
      label={situation.label}
      className={situationColors[situation.tone]}
    />
  );
}
