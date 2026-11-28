import {
  Archive,
  CalendarDays,
  ClipboardPlus,
  FileText,
  NotebookTabs,
  RefreshCw,
  UserRoundPlus,
  UsersRound,
} from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import type {
  DashboardAlert,
  DashboardResult,
  Metric,
} from '@/services/dashboard';
import type { WorkspaceSession } from '@/services/workspace-session';
import { PendingAlerts } from './pending-alerts';
import { UpcomingRentalsTable } from './upcoming-rentals';
import {
  DashboardInventoryStatus,
  DashboardReservationStatus,
} from './dashboard-details';
import { DashboardMonthly } from './dashboard-monthly';
import {
  dashboardNumber,
  dashboardPanel,
  DashboardValue,
} from './dashboard-value';

const metrics = [
  {
    id: 'clients',
    label: 'Clientes ativos',
    Icon: UsersRound,
    color: 'text-landing-link',
  },
  {
    id: 'equipment',
    label: 'Tipos de equipamento',
    Icon: Archive,
    color: 'text-blue-800',
  },
  {
    id: 'quotes',
    label: 'Orçamentos enviados',
    Icon: FileText,
    color: 'text-landing-blue',
  },
  {
    id: 'reservations',
    label: 'Reservas confirmadas',
    Icon: NotebookTabs,
    color: 'text-landing-copy',
  },
] satisfies {
  id: Metric;
  label: string;
  Icon: typeof Archive;
  color: string;
}[];

type QuickAction = {
  label: string;
  description: string;
  Icon: typeof CalendarDays;
  color: string;
  href: string;
};

const quickActions: QuickAction[] = [
  {
    label: 'Ver clientes',
    description: 'Consultar ou cadastrar clientes',
    Icon: UserRoundPlus,
    color: 'bg-indigo-100 text-landing-link',
    href: '/clientes',
  },
  {
    label: '+ Novo Orçamento',
    description: 'Calcular itens, datas e valores',
    Icon: ClipboardPlus,
    color: 'bg-blue-100 text-blue-800',
    href: '/orcamentos/novo',
  },
  {
    label: 'Ver Reservas',
    description: 'Consultar cronograma completo',
    Icon: CalendarDays,
    color: 'bg-slate-200 text-landing-copy',
    href: '/reservas',
  },
];

const timeZone = 'America/Sao_Paulo';
const dateLabel = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'short',
  timeZone,
});

function StatCard({
  metric: { label, Icon, color },
  value,
  loading,
}: {
  metric: (typeof metrics)[number];
  value?: number;
  loading: boolean;
}) {
  return (
    <li
      className={`${dashboardPanel} flex min-h-28 flex-col justify-between gap-3 p-3.5 sm:p-4`}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="min-w-0 text-sm/5 font-medium wrap-anywhere">{label}</h3>
        <span
          className={`grid size-8 shrink-0 place-items-center rounded-lg bg-slate-100 sm:size-9 ${color}`}
        >
          <Icon aria-hidden="true" size={18} />
        </span>
      </div>
      <p className="text-[clamp(1.75rem,4vw,2.125rem)] leading-none font-semibold tracking-tight wrap-anywhere tabular-nums text-landing-ink">
        <DashboardValue
          value={
            value === undefined ? undefined : dashboardNumber.format(value)
          }
          loading={loading}
        />
      </p>
    </li>
  );
}

function QuickActionCard({
  label,
  description,
  Icon,
  color,
  href,
}: QuickAction) {
  const content = (
    <>
      <span
        className={`grid size-10 shrink-0 place-items-center rounded-lg ${color}`}
      >
        <Icon aria-hidden="true" size={21} />
      </span>
      <span className="min-w-0">
        <span className="block text-sm/5 font-semibold">{label}</span>
        <span className="block text-xs/4 font-normal text-landing-muted">
          {description}
        </span>
      </span>
    </>
  );

  const className = `${dashboardPanel} h-auto min-h-16 w-full justify-start gap-3 p-3 text-left whitespace-normal text-landing-copy hover:border-blue-200 hover:bg-blue-50 focus-visible:ring-landing-blue focus-visible:ring-offset-2`;
  return (
    <li className="min-w-0">
      <Button asChild className={className}>
        <Link href={href}>{content}</Link>
      </Button>
    </li>
  );
}

type DashboardContentProps = {
  requestedMonth?: string;
  session?: WorkspaceSession;
  result: DashboardResult | { status: 'loading' };
};

export function DashboardContent({
  requestedMonth,
  session,
  result,
}: DashboardContentProps) {
  const loading = result.status === 'loading';
  const data =
    session?.status === 'authenticated' && result.status === 'ready'
      ? result
      : undefined;
  const user = session?.status === 'authenticated' ? session.user : undefined;
  const date = data ? new Date(data.referenceAt) : undefined;
  const month =
    data?.month ?? (result.status === 'invalid' ? undefined : requestedMonth);
  const loginRequired =
    result.status === 'signed-out' || result.status === 'expired';
  const message = {
    error: 'Não foi possível carregar o Dashboard.',
    unavailable: 'O serviço do Dashboard está temporariamente indisponível.',
    invalid: 'Selecione um mês válido para consultar o Dashboard.',
    forbidden: 'Consulte a situação da sua sessão para acessar o Dashboard.',
  };
  const alerts: DashboardAlert[] | undefined = data
    ? [
        {
          category: 'quotes' as const,
          count: data.counts.quotes,
          description: 'Enviados ao cliente e aguardando resposta.',
        },
        {
          category: 'returns' as const,
          count: data.pending.overdueReturns,
          description: 'Locações em andamento após o fim do período.',
        },
        {
          category: 'maintenance' as const,
          count: data.pending.ongoingMaintenance,
          description: `${data.stock.maintenance} unidades em manutenção.`,
        },
        {
          category: 'deliveries' as const,
          count: data.pending.missedDeliveries,
          description:
            'Reservas confirmadas sem entrega registrada até o fim do período.',
        },
        {
          category: 'incidents' as const,
          count:
            data.pending.preliminaryIncidents + data.pending.pendingIncidents,
          description: `${data.pending.preliminaryIncidents} preliminares e ${data.pending.pendingIncidents} confirmadas.`,
        },
        {
          category: 'risk' as const,
          count: data.pending.reservationsAtRisk,
          description:
            'A capacidade projetada pode ser insuficiente no período reservado.',
        },
      ].filter(({ count }) => count > 0)
    : undefined;

  return (
    <div
      aria-busy={loading || undefined}
      className="@container/dashboard mx-auto w-full max-w-[1720px] space-y-6 sm:space-y-7"
    >
      {loading && (
        <p role="status" className="sr-only">
          Carregando dashboard.
        </p>
      )}
      <header className="flex flex-col items-start justify-between gap-3 @min-[720px]/dashboard:flex-row @min-[720px]/dashboard:items-end">
        <div className="min-w-0">
          {loading && !user ? (
            <div
              aria-hidden="true"
              className="h-9 w-44 rounded bg-slate-200 motion-safe:animate-pulse"
            />
          ) : (
            <h1 className="landing-title text-2xl/8 font-semibold wrap-anywhere text-landing-ink sm:text-[28px]/9">
              {user ? `Olá, ${user.name}` : 'Olá!'}
            </h1>
          )}
          <p className="mt-1 text-sm/5 text-slate-600">
            Acompanhe a operação de locação da sua empresa.
          </p>
        </div>
        {user && !loginRequired && (
          <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2">
            {date ? (
              <time
                dateTime={data?.referenceAt}
                className="flex items-center gap-1.5 text-xs font-medium text-slate-600"
              >
                <CalendarDays aria-hidden="true" size={15} />
                Posição de {dateLabel.format(date)}
              </time>
            ) : loading ? (
              <DashboardValue loading />
            ) : null}
            <form action="/dashboard" method="get">
              {month && <input type="hidden" name="mes" value={month} />}
              <Button
                className="h-10 rounded-lg border border-landing-border bg-white text-landing-ink hover:bg-blue-50"
                type="submit"
                disabled={loading}
              >
                <RefreshCw
                  aria-hidden="true"
                  size={16}
                  className={
                    loading ? 'motion-safe:animate-spin' : 'text-landing-blue'
                  }
                />
                {loading
                  ? 'Atualizando indicadores…'
                  : data
                    ? 'Atualizar indicadores'
                    : 'Tentar novamente'}
              </Button>
            </form>
          </div>
        )}
      </header>

      {loginRequired && (
        <div className="rounded-xl border border-landing-border bg-white p-4 text-sm">
          {result.status === 'expired'
            ? 'Sua sessão expirou.'
            : 'Entre para consultar os dados da sua empresa.'}{' '}
          <Link
            href="/login"
            className="rounded-sm font-semibold text-landing-link underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-landing-blue"
          >
            Ir para o login
          </Link>
        </div>
      )}

      {result.status in message && (
        <p
          role="alert"
          className="rounded-xl border border-landing-border bg-white p-4 text-sm"
        >
          {message[result.status as keyof typeof message]}
        </p>
      )}

      <section
        aria-labelledby="operational-summary-title"
        className="space-y-3"
      >
        <h2
          id="operational-summary-title"
          className="text-lg font-semibold text-landing-ink sm:text-xl"
        >
          Visão geral da operação
        </h2>
        <ul className="grid grid-cols-2 gap-3 @min-[880px]/dashboard:grid-cols-4 sm:gap-4">
          {metrics.map((metric) => (
            <StatCard
              key={metric.id}
              metric={metric}
              value={data?.counts[metric.id]}
              loading={loading}
            />
          ))}
        </ul>
      </section>

      <section aria-labelledby="quick-actions-title" className="space-y-3">
        <h2
          id="quick-actions-title"
          className="text-lg font-semibold text-landing-ink sm:text-xl"
        >
          Ações rápidas
        </h2>
        <ul className="grid gap-2.5 @min-[620px]/dashboard:grid-cols-3 sm:gap-4">
          {quickActions.map((action) => (
            <QuickActionCard key={action.label} {...action} />
          ))}
        </ul>
      </section>

      <section aria-labelledby="dashboard-tracking" className="space-y-3">
        <h2
          id="dashboard-tracking"
          className="text-lg font-semibold text-landing-ink sm:text-xl"
        >
          Acompanhamento operacional
        </h2>
        <div className="grid min-w-0 gap-4 @min-[880px]/dashboard:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] sm:gap-5">
          <UpcomingRentalsTable
            rentals={data?.upcomingRentals}
            loading={loading}
            message={
              !data && !loading ? 'Dados de locação indisponíveis.' : undefined
            }
          />
          <PendingAlerts alerts={alerts} loading={loading} />
        </div>
      </section>
      <div className="grid min-w-0 gap-4 @min-[780px]/dashboard:grid-cols-2 sm:gap-5">
        <DashboardInventoryStatus stock={data?.stock} loading={loading} />
        <DashboardReservationStatus
          status={data?.reservationStatus}
          loading={loading}
        />
      </div>
      <DashboardMonthly
        data={data}
        month={month}
        loading={loading}
        canFilter={!!user && !loginRequired}
      />
    </div>
  );
}
