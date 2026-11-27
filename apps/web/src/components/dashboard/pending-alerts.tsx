import {
  BellRing,
  CalendarDays,
  ClipboardPaste,
  Clock3,
  TriangleAlert,
  Wrench,
} from 'lucide-react';
import type { AlertCategory, DashboardAlert } from '@/services/dashboard';

const alertCategories = {
  quotes: {
    label: 'Orçamentos aguardando resposta',
    Icon: Clock3,
    color: 'bg-blue-100 text-blue-800',
  },
  returns: {
    label: 'Devoluções atrasadas',
    Icon: ClipboardPaste,
    color: 'bg-indigo-100 text-landing-link',
  },
  maintenance: {
    label: 'Manutenções em andamento',
    Icon: Wrench,
    color: 'bg-slate-200 text-landing-copy',
  },
  deliveries: {
    label: 'Entregas com período encerrado',
    Icon: CalendarDays,
    color: 'bg-slate-200 text-landing-copy',
  },
  incidents: {
    label: 'Ocorrências pendentes',
    Icon: ClipboardPaste,
    color: 'bg-indigo-100 text-landing-link',
  },
  risk: {
    label: 'Reservas confirmadas em risco',
    Icon: TriangleAlert,
    color: 'bg-amber-100 text-amber-950',
  },
} satisfies Record<
  AlertCategory,
  { label: string; Icon: typeof Clock3; color: string }
>;

function AlertCard({ category, count, description }: DashboardAlert) {
  const { label, Icon, color } = alertCategories[category];

  return (
    <li className="flex gap-3 rounded-lg bg-slate-100 p-3">
      <span
        className={`grid size-9 shrink-0 place-items-center rounded-full ${color}`}
      >
        <Icon aria-hidden="true" size={17} />
      </span>
      <div>
        <h3 className="text-sm/4 font-semibold">
          {count} · {label}
        </h3>
        <p className="mt-1.5 text-xs/4">{description}</p>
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
  let countLabel = 'Indisponível';
  if (alerts)
    countLabel =
      alerts.length === 1
        ? '1 tipo de alerta'
        : `${alerts.length} tipos de alerta`;

  return (
    <section
      aria-labelledby="pending-alerts-title"
      className="flex min-w-0 flex-col gap-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <h2
          id="pending-alerts-title"
          className="flex items-center gap-2 text-base/6 font-semibold"
        >
          <BellRing aria-hidden="true" size={17} />
          Pendências e Alertas
        </h2>
        {loading ? (
          <span
            aria-hidden="true"
            className="h-4 w-18 rounded-full bg-slate-200 motion-safe:animate-pulse"
          />
        ) : (
          <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px]/3.5 font-semibold">
            {countLabel}
          </span>
        )}
      </div>
      <div className="flex-1 rounded-xl bg-white p-4 shadow-xs ring-1 ring-black/3">
        {!loading && !alerts ? (
          <p className="py-4 text-center text-sm text-landing-muted">
            Alertas indisponíveis.
          </p>
        ) : alerts?.length === 0 ? (
          <p className="py-4 text-center text-sm text-landing-muted">
            Nenhuma pendência no momento.
          </p>
        ) : (
          <ul className="space-y-4" aria-hidden={loading || undefined}>
            {loading
              ? Object.keys(alertCategories).map((key) => (
                  <li
                    key={key}
                    className="h-22 rounded-lg bg-slate-100 motion-safe:animate-pulse"
                  />
                ))
              : alerts?.map((alert) => (
                  <AlertCard key={alert.category} {...alert} />
                ))}
          </ul>
        )}
      </div>
    </section>
  );
}
