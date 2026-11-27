import { Button } from '@/components/ui/button';
import type { DashboardData } from '@/services/dashboard';

const integerFormat = new Intl.NumberFormat('pt-BR');
const centsPerReal = BigInt(100);

function reais(cents: string | null) {
  if (cents === null) return 'Sem valor registrado';
  const value = BigInt(cents);
  return `R$ ${integerFormat.format(value / centsPerReal)},${String(value % centsPerReal).padStart(2, '0')}`;
}

export function DashboardPeriodFilter({ month }: { month?: string }) {
  return (
    <form
      action="/dashboard"
      method="get"
      className="flex flex-wrap items-end gap-2"
    >
      <div className="space-y-1">
        <label htmlFor="dashboard-month" className="block text-xs font-medium">
          Mês dos valores e das reservas criadas
        </label>
        <input
          id="dashboard-month"
          name="mes"
          type="month"
          required
          min="1000-01"
          max="9999-12"
          defaultValue={month}
          className="h-9 rounded-md border border-landing-border bg-white px-2 text-sm focus-visible:outline-2 focus-visible:outline-landing-blue"
        />
      </div>
      <Button type="submit" className="bg-landing-blue hover:bg-landing-link">
        Aplicar mês
      </Button>
    </form>
  );
}

export function DashboardDetails({ data }: { data: DashboardData }) {
  const { stock, reservationStatus, moneyCents, reservationsCreated } = data;
  const peak = Math.max(1, ...reservationsCreated.map(({ count }) => count));
  const operational = [
    ['Unidades registradas', stock.registered],
    ['Disponíveis agora', stock.available],
    ['Em posse externa', stock.external],
    ['Bloqueadas por avaria', stock.damaged],
    ['Bloqueadas por perda', stock.lost],
    ['Unidades em manutenção', stock.maintenance],
    ['Irrecuperáveis bloqueadas', stock.unrecoverable],
    ['Locações em andamento', reservationStatus.EM_ANDAMENTO],
    ['Reservas finalizadas', reservationStatus.FINALIZADA],
    ['Reservas canceladas', reservationStatus.CANCELADA],
  ] as const;
  const monetary = [
    ['Valor contratado', moneyCents.contracted],
    ['Cobranças adicionais ativas', moneyCents.activeCharges],
    ['Cobranças adicionais canceladas', moneyCents.cancelledCharges],
    ['Valor total das operações', moneyCents.operationsTotal],
    [
      'Estimativas registradas em ocorrências de avaria confirmadas no mês',
      moneyCents.estimatedMaintenance,
    ],
    [
      'Custos efetivos de manutenções concluídas no mês',
      moneyCents.actualMaintenance,
    ],
  ] as const;
  return (
    <>
      <section aria-labelledby="stock-and-rentals" className="space-y-2">
        <h2 id="stock-and-rentals" className="font-semibold">
          Estoque e situação das reservas
        </h2>
        <dl className="grid gap-3 rounded-xl bg-white p-4 shadow-xs ring-1 ring-black/3 sm:grid-cols-2 lg:grid-cols-3">
          {operational.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-2">
              <dt className="text-sm">{label}</dt>
              <dd className="font-semibold">
                {integerFormat.format(BigInt(value))}
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <div className="grid min-w-0 gap-6 xl:grid-cols-2">
        <section aria-labelledby="dashboard-money" className="space-y-2">
          <h2 id="dashboard-money" className="font-semibold">
            Valores do mês
          </h2>
          <div className="space-y-3 rounded-xl bg-white p-4 shadow-xs ring-1 ring-black/3">
            <p className="text-xs text-landing-muted">
              Contratos e cobranças das reservas criadas no mês selecionado,
              excluídas as reservas canceladas.
            </p>
            <dl className="space-y-2">
              {monetary.map(([label, value]) => (
                <div
                  key={label}
                  className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 text-sm"
                >
                  <dt>{label}</dt>
                  <dd className="max-w-full font-semibold break-words">
                    {reais(value)}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
        <section
          aria-labelledby="reservation-activity"
          className="min-w-0 space-y-2"
        >
          <h2 id="reservation-activity" className="font-semibold">
            Reservas criadas no mês
          </h2>
          <div className="rounded-xl bg-white p-4 shadow-xs ring-1 ring-black/3">
            {reservationsCreated.length === 0 ? (
              <p className="text-sm text-landing-muted">
                Nenhuma reserva criada no mês selecionado.
              </p>
            ) : (
              <ul className="space-y-2">
                {reservationsCreated.map(({ date, count }) => (
                  <li
                    key={date}
                    className="grid grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-2 text-sm"
                  >
                    <time dateTime={date}>
                      {date.slice(8)}/{date.slice(5, 7)}
                    </time>
                    <div
                      aria-hidden="true"
                      className="h-2 rounded-full bg-slate-100"
                    >
                      <div
                        className="h-full rounded-full bg-landing-blue"
                        style={{ width: `${(count / peak) * 100}%` }}
                      />
                    </div>
                    <span>{integerFormat.format(count)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
