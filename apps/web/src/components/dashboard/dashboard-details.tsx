import { Boxes, ChartPie } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { DashboardData, Quantity } from '@/services/dashboard';
import {
  dashboardNumber,
  dashboardPanel,
  DashboardValue,
} from './dashboard-value';

const stockDetails = [
  ['external', 'Em posse externa', 'bg-blue-600'],
  ['damaged', 'Bloqueadas por avaria', 'bg-amber-600'],
  ['lost', 'Bloqueadas por perda', 'bg-red-700'],
  ['maintenance', 'Unidades em manutenção', 'bg-amber-600'],
  ['unrecoverable', 'Irrecuperáveis bloqueadas', 'bg-red-700'],
] as const;

const stockHeadlines = [
  ['registered', 'Unidades registradas', 'bg-slate-100 text-landing-ink'],
  ['available', 'Disponíveis agora', 'bg-emerald-50 text-emerald-950'],
] as const;

const reservationStatuses = [
  ['CONFIRMADA', 'Confirmadas', 'blue-700', 'bg-blue-700'],
  ['EM_ANDAMENTO', 'Em andamento', 'amber-600', 'bg-amber-600'],
  ['FINALIZADA', 'Finalizadas', 'emerald-700', 'bg-emerald-700'],
  ['CANCELADA', 'Canceladas', 'slate-400', 'bg-slate-400'],
] as const;

function quantity(value?: Quantity) {
  return value === undefined
    ? undefined
    : dashboardNumber.format(BigInt(value));
}

export function DashboardInventoryStatus({
  stock,
  loading,
}: {
  stock?: DashboardData['stock'];
  loading: boolean;
}) {
  return (
    <section
      aria-labelledby="dashboard-stock"
      className={`${dashboardPanel} p-4 sm:p-5`}
    >
      <h2
        id="dashboard-stock"
        className="flex items-center gap-2 text-lg font-semibold text-landing-ink"
      >
        <Boxes aria-hidden="true" size={20} className="text-landing-blue" />
        Situação do estoque
      </h2>
      <dl className="mt-4 grid grid-cols-2 gap-2.5 sm:gap-3">
        {stockHeadlines.map(([key, label, color]) => {
          const value = quantity(stock?.[key]);
          return (
            <div key={key} className={`min-w-0 rounded-lg p-3 sm:p-4 ${color}`}>
              <dt className="text-sm font-medium">{label}</dt>
              <dd
                className={cn(
                  'mt-1 leading-tight font-semibold wrap-anywhere tabular-nums',
                  (value?.length ?? 0) > 10
                    ? 'text-base @min-[1000px]/dashboard:text-2xl'
                    : 'text-[clamp(1.25rem,4vw,1.875rem)]',
                )}
              >
                <DashboardValue value={value} loading={loading} />
              </dd>
            </div>
          );
        })}
      </dl>
      {stock && BigInt(stock.registered) === BigInt(0) && (
        <p className="mt-3 text-sm text-landing-muted">
          Nenhuma unidade registrada.
        </p>
      )}
      <dl className="mt-3 divide-y divide-slate-100">
        {stockDetails.map(([key, label, color]) => (
          <div
            key={key}
            className="flex min-w-0 items-start justify-between gap-3 py-2 text-sm last:pb-0"
          >
            <dt className="flex min-w-0 items-baseline gap-2">
              <span
                aria-hidden="true"
                className={`size-2 shrink-0 rounded-full self-center ${color}`}
              />
              {label}
            </dt>
            <dd className="min-w-0 text-right font-semibold wrap-anywhere tabular-nums">
              <DashboardValue
                value={quantity(stock?.[key])}
                loading={loading}
              />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function DashboardReservationStatus({
  status,
  loading,
}: {
  status?: DashboardData['reservationStatus'];
  loading: boolean;
}) {
  const total = status
    ? Object.values(status).reduce((sum, count) => sum + count, 0)
    : undefined;
  let cumulative = 0;
  const stops =
    total && status
      ? reservationStatuses.flatMap(([key, , color]) => {
          const count = status[key];
          if (count === 0) return [];
          const from = (cumulative / total) * 100;
          cumulative += count;
          return `var(--color-${color}) ${from}% ${(cumulative / total) * 100}%`;
        })
      : [];
  return (
    <section
      aria-labelledby="dashboard-reservations"
      className={`${dashboardPanel} flex flex-col p-4 sm:p-5`}
    >
      <h2
        id="dashboard-reservations"
        className="flex items-center gap-2 text-lg font-semibold text-landing-ink"
      >
        <ChartPie aria-hidden="true" size={20} className="text-landing-blue" />
        Situação das reservas
      </h2>
      {total === 0 && (
        <p className="mt-2 text-sm text-landing-muted">
          Nenhuma reserva no momento.
        </p>
      )}
      <div className="mt-4 grid flex-1 items-center gap-4 min-[440px]:grid-cols-[auto_minmax(0,1fr)] sm:gap-5">
        <div className="relative mx-auto grid size-36 shrink-0 place-items-center rounded-full sm:size-40">
          <div
            aria-hidden="true"
            className="absolute inset-0 rounded-full bg-slate-100"
            style={
              stops.length
                ? { backgroundImage: `conic-gradient(${stops.join(', ')})` }
                : undefined
            }
          />
          <div className="absolute inset-3.5 flex flex-col items-center justify-center rounded-full bg-white p-1 text-center sm:inset-4">
            <p className="max-w-full text-xl leading-tight font-semibold wrap-anywhere tabular-nums text-landing-ink sm:text-2xl">
              <DashboardValue value={quantity(total)} loading={loading} />
            </p>
            <p className="text-xs font-medium text-landing-muted">
              Total de reservas
            </p>
          </div>
        </div>
        <dl className="min-w-0 divide-y divide-slate-100">
          {reservationStatuses.map(([key, label, , swatch]) => (
            <div
              key={key}
              className="flex items-start justify-between gap-3 py-2.5 text-sm"
            >
              <dt className="flex min-w-0 items-baseline gap-2">
                <span
                  aria-hidden="true"
                  className={`size-2.5 shrink-0 self-center rounded-full ${swatch}`}
                />
                {label}
              </dt>
              <dd className="min-w-0 text-right font-semibold wrap-anywhere tabular-nums">
                <DashboardValue
                  value={quantity(status?.[key])}
                  loading={loading}
                />
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
