import { cn } from '@/lib/utils';

const number = new Intl.NumberFormat('pt-BR');
const percent = new Intl.NumberFormat('pt-BR', {
  style: 'percent',
  maximumFractionDigits: 2,
});
const stats = [
  {
    key: 'active',
    label: 'Ativo',
    color: 'bg-[#deefea] text-emerald-700',
  },
  { key: 'inactive', label: 'Inativo', color: 'bg-[#e5e7eb]' },
] as const;

export function RecordStats({
  totalLabel,
  label,
  counts,
  loading,
}: {
  totalLabel: string;
  label: string;
  counts?: { total: number; active: number; inactive: number };
  loading: boolean;
}) {
  return (
    <StatCards
      label={label}
      totalLabel={totalLabel}
      cards={stats}
      counts={counts}
      loading={loading}
      className="sm:grid-cols-3"
    />
  );
}

export function StatCards<Key extends string>({
  totalLabel,
  label,
  cards,
  counts,
  percentages,
  loading,
  className,
}: {
  totalLabel?: string;
  label: string;
  cards: readonly {
    key: Key;
    label: string;
    color: string;
    showProgress?: boolean;
  }[];
  counts?: { total?: number } & Partial<Record<Key, number>>;
  percentages?: Partial<Record<Key, { ratio: number; basisLabel: string }>>;
  loading: boolean;
  className?: string;
}) {
  const total = totalLabel
    ? [
        {
          key: 'total' as const,
          label: totalLabel,
          color: 'bg-white',
          showProgress: false,
          value: counts?.total,
          percentage: undefined,
        },
      ]
    : [];
  const metrics = cards.map((card) => ({
    ...card,
    value: counts?.[card.key],
    percentage: percentages?.[card.key],
  }));
  return (
    <ul aria-label={label} className={cn('grid gap-4', className)}>
      {[...total, ...metrics].map((stat) => {
        const { key, color, showProgress = true, value, percentage } = stat;
        const ratio =
          percentage?.ratio ??
          (totalLabel && value !== undefined
            ? counts?.total
              ? value / counts.total
              : 0
            : undefined);
        return (
          <li
            key={key}
            className={cn(
              'min-h-36 rounded-xl p-5 shadow-xs ring-1 ring-black/3',
              color,
            )}
          >
            <h2 className="text-xs/4 font-medium uppercase">{stat.label}</h2>
            <div className="mt-6 flex flex-wrap items-baseline justify-between gap-1">
              {loading ? (
                <span
                  aria-hidden="true"
                  className="my-1 h-8 w-16 rounded bg-slate-300/60 motion-safe:animate-pulse"
                />
              ) : (
                <p className="text-4xl/10 font-bold tracking-tight">
                  {value !== undefined ? (
                    number.format(value)
                  ) : (
                    <>
                      <span aria-hidden="true">—</span>
                      <span className="sr-only">Indisponível</span>
                    </>
                  )}
                </p>
              )}
              {value !== undefined && showProgress && ratio !== undefined && (
                <p className="text-xs">
                  {percent.format(ratio)} {percentage?.basisLabel ?? 'do total'}
                </p>
              )}
            </div>
            {showProgress && (
              <div
                aria-hidden="true"
                className="mt-5 h-1 overflow-hidden rounded-full bg-white/90"
              >
                <div
                  className={cn(
                    'h-full rounded-full bg-current',
                    loading && 'motion-safe:animate-pulse',
                  )}
                  style={{
                    width: `${Math.min(Math.max(ratio ?? 0, 0), 1) * 100}%`,
                  }}
                />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
