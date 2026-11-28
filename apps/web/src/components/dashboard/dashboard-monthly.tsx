import {
  CalendarDays,
  CircleDollarSign,
  FileText,
  ReceiptText,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { DashboardData } from '@/services/dashboard';
import {
  dashboardNumber,
  dashboardPanel,
  DashboardValue,
} from './dashboard-value';

const centsPerReal = BigInt(100);
const monthFormat = new Intl.DateTimeFormat('pt-BR', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});
const compactNumber = new Intl.NumberFormat('pt-BR', {
  notation: 'compact',
  maximumFractionDigits: 1,
});
const financialSummary = [
  ['contracted', 'Valor contratado', FileText],
  ['activeCharges', 'Cobranças adicionais ativas', ReceiptText],
  ['operationsTotal', 'Valor total das operações', CircleDollarSign],
] as const;
const complementaryValues = [
  [
    'cancelledCharges',
    'Cobranças adicionais canceladas',
    'Ficam fora do valor total das operações.',
  ],
  [
    'estimatedMaintenance',
    'Estimativas de manutenção',
    'Valores registrados em ocorrências de avaria confirmadas no mês.',
  ],
  [
    'actualMaintenance',
    'Custos efetivos de manutenção',
    'Valores registrados em manutenções concluídas no mês.',
  ],
] as const;

function reais(cents?: string | null) {
  if (cents === undefined) return undefined;
  if (cents === null) return 'Sem valor registrado';
  const value = BigInt(cents);
  return `R$ ${dashboardNumber.format(value / centsPerReal)},${String(value % centsPerReal).padStart(2, '0')}`;
}

function DashboardPeriodFilter({
  month,
  loading,
}: {
  month?: string;
  loading: boolean;
}) {
  return (
    <form
      action="/dashboard"
      method="get"
      className="flex max-w-full flex-wrap items-end gap-2"
    >
      <div className="min-w-0 space-y-1">
        <label htmlFor="dashboard-month" className="block text-xs font-medium">
          Mês de referência
        </label>
        <input
          id="dashboard-month"
          name="mes"
          type="month"
          required
          lang="pt-BR"
          min="1000-01"
          max="9999-12"
          pattern="[1-9][0-9]{3}-(0[1-9]|1[0-2])"
          placeholder="AAAA-MM"
          defaultValue={month}
          disabled={loading}
          className="h-10 w-44 max-w-full rounded-lg border border-landing-border bg-white px-2.5 text-sm tabular-nums focus-visible:outline-2 focus-visible:outline-landing-blue disabled:bg-slate-50"
        />
      </div>
      <Button
        type="submit"
        disabled={loading}
        className="h-10 bg-landing-blue hover:bg-landing-link"
      >
        Aplicar mês
      </Button>
    </form>
  );
}

function shortDate(date: string) {
  return `${date.slice(8)}/${date.slice(5, 7)}`;
}

function ReservationsChart({
  series,
  loading,
}: {
  series?: DashboardData['reservationsCreated'];
  loading: boolean;
}) {
  const points =
    series?.map((entry) => ({ ...entry, day: Number(entry.date.slice(8)) })) ??
    [];
  const peak = Math.max(0, ...points.map(({ count }) => count));
  const step = Math.ceil(peak / 4);
  const intervals = step > 0 ? Math.ceil(peak / step) : 0;
  const ceiling = intervals * step;
  const firstDay = points[0]?.day ?? 1;
  const lastDay = points.at(-1)?.day ?? firstDay;
  const columns = lastDay - firstDay + 1;
  const spacing = Math.max(Math.ceil(columns / 4), 1);
  const labels = points.reduce<number[]>((days, { day }) => {
    if (day - (days.at(-1) ?? -spacing) >= spacing) days.push(day);
    return days;
  }, []);

  return (
    <section
      aria-labelledby="reservation-activity"
      className={`${dashboardPanel} flex flex-col p-4 sm:p-5`}
    >
      <h3
        id="reservation-activity"
        className="text-base font-semibold text-landing-ink sm:text-lg"
      >
        Reservas criadas no mês
      </h3>
      {loading || !series || ceiling === 0 ? (
        <div className="grid min-h-52 flex-1 place-items-center text-center text-sm text-landing-muted">
          {loading ? (
            <span
              aria-hidden="true"
              className="h-32 w-full rounded-lg bg-slate-100 motion-safe:animate-pulse"
            />
          ) : series ? (
            <p>Nenhuma reserva criada no mês selecionado.</p>
          ) : (
            <p>Série de reservas indisponível.</p>
          )}
        </div>
      ) : (
        <>
          <div aria-hidden="true" className="mt-4 min-w-0">
            <div className="relative ml-10 h-40 border-b border-l border-slate-300">
              {Array.from({ length: intervals + 1 }, (_, index) => {
                const tick = index * step;
                return (
                  <div
                    key={tick}
                    className="absolute inset-x-0 border-t border-slate-200"
                    style={{ bottom: `${(tick / ceiling) * 100}%` }}
                  >
                    <span className="absolute right-full mr-2 -translate-y-1/2 text-xs tabular-nums text-landing-muted">
                      {tick < 10000
                        ? dashboardNumber.format(tick)
                        : compactNumber.format(tick)}
                    </span>
                  </div>
                );
              })}
              <div
                className="absolute inset-0 grid items-end"
                style={{
                  gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
                }}
              >
                {points.map(({ date, day, count }) => (
                  <div
                    key={date}
                    title={`${shortDate(date)} · ${dashboardNumber.format(count)}`}
                    className="z-0 mx-auto w-3/4 max-w-14 rounded-t bg-landing-blue"
                    style={{
                      gridColumn: day - firstDay + 1,
                      height: `${(count / ceiling) * 100}%`,
                    }}
                  />
                ))}
              </div>
            </div>
            <div className="relative ml-10 mt-1 h-5 text-xs tabular-nums text-landing-muted">
              {points
                .filter(({ day }) => labels.includes(day))
                .map(({ date, day }) => (
                  <time
                    key={date}
                    dateTime={date}
                    className="absolute"
                    style={{
                      left: `clamp(0px, ${((day - firstDay + 0.5) / columns) * 100}% - 1.1rem, 100% - 2.2rem)`,
                    }}
                  >
                    {shortDate(date)}
                  </time>
                ))}
            </div>
          </div>
          <details className="mt-2 rounded-lg border border-slate-200 px-3 py-2 text-sm">
            <summary className="cursor-pointer rounded-sm font-medium text-landing-link focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-landing-blue">
              Ver dados do gráfico
            </summary>
            <table className="mt-2 w-full text-left">
              <caption className="sr-only">
                Quantidade de reservas por dia de criação
              </caption>
              <thead>
                <tr>
                  <th scope="col">Data</th>
                  <th scope="col" className="text-right">
                    Reservas
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {points.map(({ date, count }) => (
                  <tr key={date}>
                    <th scope="row" className="py-1 font-normal">
                      <time dateTime={date}>{shortDate(date)}</time>
                    </th>
                    <td className="text-right tabular-nums">
                      {dashboardNumber.format(count)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        </>
      )}
    </section>
  );
}

export function DashboardMonthly({
  data,
  month,
  loading,
  canFilter,
}: {
  data?: DashboardData;
  month?: string;
  loading: boolean;
  canFilter: boolean;
}) {
  return (
    <section aria-labelledby="dashboard-monthly" className="min-w-0 space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h2
            id="dashboard-monthly"
            className="text-lg font-semibold text-landing-ink sm:text-xl"
          >
            Indicadores mensais
          </h2>
          <p className="mt-0.5 text-sm text-slate-600">
            {data ? (
              <>
                <span>
                  {monthFormat.format(new Date(`${data.month}-01T00:00:00Z`))}
                </span>
                {' · '}
              </>
            ) : null}
            Contratos, cobranças, custos e reservas do mês.
          </p>
        </div>
        {canFilter && <DashboardPeriodFilter month={month} loading={loading} />}
      </header>
      <dl className="grid gap-3 @min-[560px]/dashboard:grid-cols-3 sm:gap-4">
        {financialSummary.map(([key, label, Icon]) => {
          const value = reais(data?.moneyCents[key]);
          return (
            <div
              key={key}
              className={cn(
                dashboardPanel,
                'p-4 sm:p-5',
                key === 'operationsTotal' && 'border-blue-200 bg-blue-50',
              )}
            >
              <dt className="flex items-center gap-2 text-sm font-medium">
                <Icon
                  aria-hidden="true"
                  size={18}
                  className="shrink-0 text-landing-blue"
                />
                {label}
              </dt>
              <dd
                className={cn(
                  'mt-2 leading-tight font-semibold wrap-anywhere tabular-nums text-landing-ink',
                  (value?.length ?? 0) > 20
                    ? 'text-lg @min-[1000px]/dashboard:text-2xl'
                    : 'text-[clamp(1.5rem,3vw,1.875rem)]',
                )}
              >
                <DashboardValue value={value} loading={loading} />
              </dd>
            </div>
          );
        })}
      </dl>
      <p className="text-sm text-slate-600">
        Contratos e cobranças de reservas criadas no mês selecionado, excluídas
        as reservas canceladas.
      </p>
      <div className="grid min-w-0 gap-4 @min-[780px]/dashboard:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] sm:gap-5">
        <section
          aria-labelledby="dashboard-complementary"
          className={`${dashboardPanel} p-4 sm:p-5`}
        >
          <h3
            id="dashboard-complementary"
            className="flex items-center gap-2 text-base font-semibold text-landing-ink sm:text-lg"
          >
            <CalendarDays
              aria-hidden="true"
              size={18}
              className="shrink-0 text-landing-blue"
            />
            Custos e valores complementares
          </h3>
          <dl className="mt-3 divide-y divide-slate-100">
            {complementaryValues.map(([key, label, description]) => (
              <div
                key={key}
                className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-3 text-sm first:pt-0 last:pb-0"
              >
                <dt className="font-medium">{label}</dt>
                <dd className="max-w-full font-semibold wrap-anywhere tabular-nums">
                  <DashboardValue
                    value={reais(data?.moneyCents[key])}
                    loading={loading}
                  />
                </dd>
                <dd className="basis-full text-xs text-landing-muted">
                  {description}
                </dd>
              </div>
            ))}
          </dl>
        </section>
        <ReservationsChart
          series={data?.reservationsCreated}
          loading={loading}
        />
      </div>
    </section>
  );
}
