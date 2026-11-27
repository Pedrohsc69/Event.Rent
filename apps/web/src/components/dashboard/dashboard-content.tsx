import {
  Archive,
  CalendarDays,
  ClipboardPlus,
  FileText,
  NotebookTabs,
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
import { DashboardDetails, DashboardPeriodFilter } from './dashboard-details';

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

const countFormat = new Intl.NumberFormat('pt-BR');
const timeZone = 'America/Sao_Paulo';
const dateLabel = new Intl.DateTimeFormat('pt-BR', {
  day: 'numeric',
  month: 'short',
  timeZone,
});
const machineDate = new Intl.DateTimeFormat('sv-SE', {
  dateStyle: 'short',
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
    <li className="flex min-h-32 flex-col justify-between rounded-xl bg-white p-4 shadow-xs ring-1 ring-black/3">
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-xs/4 font-medium">{label}</h3>
        <span
          className={`grid size-9 shrink-0 place-items-center rounded-lg bg-slate-100 ${color}`}
        >
          <Icon aria-hidden="true" size={18} />
        </span>
      </div>
      {loading ? (
        <span
          aria-hidden="true"
          className="h-8 w-14 rounded-md bg-slate-200 motion-safe:animate-pulse"
        />
      ) : (
        <p className="text-4xl/10 font-bold tracking-tight">
          {value === undefined ? (
            <>
              <span aria-hidden="true">—</span>
              <span className="sr-only">Indisponível</span>
            </>
          ) : (
            countFormat.format(value)
          )}
        </p>
      )}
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
        className={`grid size-12 shrink-0 place-items-center rounded-xl ${color}`}
      >
        <Icon aria-hidden="true" size={21} />
      </span>
      <span className="min-w-0">
        <span className="block text-sm/5 font-semibold">{label}</span>
        <span className="block text-xs/4 font-normal">{description}</span>
      </span>
    </>
  );

  const className =
    'h-auto min-h-20 w-full justify-start gap-4 rounded-xl bg-white p-4 text-left whitespace-normal text-landing-copy shadow-xs ring-1 ring-black/3 hover:bg-blue-50 focus-visible:ring-landing-blue focus-visible:ring-offset-2 disabled:opacity-100';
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
      className="mx-auto max-w-[1440px] space-y-6"
    >
      {loading && (
        <p role="status" className="sr-only">
          Carregando dashboard.
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div>
          <h1 className="landing-title text-[28px]/9 font-semibold text-landing-ink">
            {user ? `Olá, ${user.name}` : 'Olá!'}
          </h1>
          <p className="text-sm/5">
            Acompanhe a operação de locação da sua empresa.
          </p>
        </div>
        {date && (
          <time
            dateTime={machineDate.format(date)}
            className="text-xs font-medium"
          >
            Posição de {dateLabel.format(date)}
          </time>
        )}
      </div>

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

      {!loading && user && !loginRequired && (
        <div className="flex flex-wrap items-end justify-between gap-3">
          <DashboardPeriodFilter month={month} />
          <form action="/dashboard" method="get">
            {month && <input type="hidden" name="mes" value={month} />}
            <Button
              className="border border-landing-border bg-white text-landing-copy hover:bg-blue-50"
              type="submit"
            >
              {data ? 'Atualizar indicadores' : 'Tentar novamente'}
            </Button>
          </form>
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
        className="space-y-2"
      >
        <h2
          id="operational-summary-title"
          className="text-[11px]/4 font-semibold tracking-[0.035em] uppercase"
        >
          Resumo operacional
        </h2>
        <ul className="grid gap-4 min-[420px]:grid-cols-2 xl:grid-cols-4">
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

      <section aria-labelledby="quick-actions-title" className="space-y-2">
        <h2
          id="quick-actions-title"
          className="text-[11px]/4 font-semibold tracking-[0.035em] uppercase"
        >
          Ações rápidas
        </h2>
        <ul className="grid gap-4 md:grid-cols-3">
          {quickActions.map((action) => (
            <QuickActionCard key={action.label} {...action} />
          ))}
        </ul>
      </section>

      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,2.08fr)_minmax(0,1fr)]">
        <UpcomingRentalsTable
          rentals={data?.upcomingRentals}
          loading={loading}
          message={
            !data && !loading ? 'Dados de locação indisponíveis.' : undefined
          }
        />
        <PendingAlerts alerts={alerts} loading={loading} />
      </div>
      {data && <DashboardDetails data={data} />}
    </div>
  );
}
