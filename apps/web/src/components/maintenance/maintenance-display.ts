import type {
  MaintenanceFailure,
  MaintenanceResult,
  MaintenanceRow,
} from '@/services/maintenance-types';

export const maintenanceCards = [
  {
    key: 'inProgress',
    label: 'Em Manutenção',
    color: 'bg-[#e3ebfb] text-landing-link',
  },
  {
    key: 'completed',
    label: 'Concluídas',
    color: 'bg-[#deefea] text-emerald-700',
  },
] as const;

export const maintenanceBadgeColors = {
  inProgress: 'bg-[#fdf0c4] text-amber-800',
  completed: 'bg-emerald-100 text-emerald-800',
  neutral: 'bg-slate-100 text-landing-copy',
} satisfies Record<MaintenanceRow['situation']['tone'], string>;

export const maintenanceFailures: Record<MaintenanceFailure['status'], string> =
  {
    unavailable: 'O serviço de manutenção está temporariamente indisponível.',
    'signed-out': 'Entre para consultar as manutenções da sua empresa.',
    expired: 'Sua sessão expirou. Entre novamente para continuar.',
    forbidden: 'Você não tem permissão para acessar este recurso.',
    'not-found': 'Manutenção não encontrada.',
    error: 'Não foi possível carregar as manutenções.',
  };

type Metrics = Extract<MaintenanceResult, { status: 'ready' }>['metrics'];

export function maintenancePercentages(metrics: Metrics) {
  const denominator = metrics?.denominator;
  if (
    !denominator ||
    !Number.isSafeInteger(denominator.count) ||
    denominator.count <= 0
  )
    return undefined;
  const percentages: Partial<
    Record<
      (typeof maintenanceCards)[number]['key'],
      { ratio: number; basisLabel: string }
    >
  > = {};
  for (const { key } of maintenanceCards) {
    const count = metrics?.counts[key];
    if (
      count !== undefined &&
      Number.isSafeInteger(count) &&
      count >= 0 &&
      count <= denominator.count
    ) {
      percentages[key] = {
        ratio: count / denominator.count,
        basisLabel: denominator.label,
      };
    }
  }
  return percentages;
}
