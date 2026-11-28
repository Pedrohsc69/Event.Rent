import {
  BellRing,
  CalendarDays,
  ClipboardPaste,
  Clock3,
  TriangleAlert,
  Wrench,
} from 'lucide-react';
import type { AlertCategory, DashboardAlert } from '@/services/dashboard';
import { dashboardNumber, dashboardPanel } from './dashboard-value';

const alertCategories = {
  returns: {
    label: 'Devoluções atrasadas',
    Icon: ClipboardPaste,
    color: 'bg-red-50 text-red-800',
  },
  deliveries: {
    label: 'Entregas com período encerrado',
    Icon: CalendarDays,
    color: 'bg-red-50 text-red-800',
  },
  risk: {
    label: 'Reservas confirmadas em risco',
    Icon: TriangleAlert,
    color: 'bg-amber-100 text-amber-950',
  },
  incidents: {
    label: 'Ocorrências pendentes',
    Icon: ClipboardPaste,
    color: 'bg-amber-100 text-amber-950',
  },
  maintenance: {
    label: 'Manutenções em andamento',
    Icon: Wrench,
    color: 'bg-blue-50 text-blue-900',
  },
  quotes: {
    label: 'Orçamentos aguardando resposta',
    Icon: Clock3,
    color: 'bg-blue-50 text-blue-900',
  },
} satisfies Record<
  AlertCategory,
  { label: string; Icon: typeof Clock3; color: string }
>;

function AlertCard({ category, count, description }: DashboardAlert) {
  const { label, Icon, color } = alertCategories[category];
  return (
    <li className="flex min-w-0 gap-3 border-b border-slate-100 py-3 last:border-0">
      <span
        className={`grid size-9 shrink-0 place-items-center rounded-lg ${color}`}
      >
        <Icon aria-hidden="true" size={17} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <h4 className="text-sm/5 font-semibold text-landing-ink">{label}</h4>
          <span
            className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${color}`}
          >
            {dashboardNumber.format(count)}
          </span>
        </div>
        <p className="mt-0.5 text-xs/4 text-landing-muted">{description}</p>
      </div>
    </li>
  );
}

export function PendingAlerts({
  alerts,
  loading,
}: {
  alerts?: DashboardAlert[];
  loading: boolean;
}) {
  const count = alerts?.length ?? 0;
  const ordered =
    alerts &&
    Object.keys(alertCategories).flatMap((category) =>
      alerts.filter((alert) => alert.category === category),
    );
  return (
    <section
      aria-labelledby="pending-alerts-title"
      className={`${dashboardPanel} flex flex-col`}
    >
      <div className="flex min-h-[69px] items-center border-b border-slate-100 px-4 sm:px-5">
        <h3
          id="pending-alerts-title"
          className="flex items-center gap-2 text-base/6 font-semibold text-landing-ink"
        >
          <BellRing
            aria-hidden="true"
            size={18}
            className="text-landing-blue"
          />
          Pendências e Alertas
        </h3>
      </div>
      <div className="flex-1 px-4 sm:px-5">
        {loading ? (
          <div
            aria-hidden="true"
            className="space-y-3 py-3 motion-safe:animate-pulse"
          >
            {[1, 2, 3].map((row) => (
              <div key={row} className="h-10 rounded-lg bg-slate-100" />
            ))}
          </div>
        ) : count > 0 ? (
          <ul>
            {ordered?.map((alert) => (
              <AlertCard key={alert.category} {...alert} />
            ))}
          </ul>
        ) : (
          <p className="py-8 text-center text-sm text-landing-muted">
            {alerts
              ? 'Nenhuma pendência no momento.'
              : 'Alertas indisponíveis.'}
          </p>
        )}
      </div>
    </section>
  );
}
