import { ArrowUpRight, CalendarDays } from 'lucide-react';
import Link from 'next/link';
import type { UpcomingRental } from '@/services/dashboard';
import { dashboardPanel } from './dashboard-value';

const dateFormat = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'America/Sao_Paulo',
});

function StatusBadge({ atRisk }: { atRisk: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${atRisk ? 'bg-amber-100 text-amber-950' : 'bg-blue-50 text-blue-900'}`}
    >
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {atRisk ? 'Confirmada em risco' : 'Confirmada'}
    </span>
  );
}

export function UpcomingRentalsTable({
  rentals = [],
  loading = false,
  message,
}: {
  rentals?: UpcomingRental[];
  loading?: boolean;
  message?: string;
}) {
  return (
    <section
      aria-labelledby="upcoming-rentals-title"
      className={`${dashboardPanel} @container/rentals flex flex-col`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 p-4 sm:px-5">
        <h3
          id="upcoming-rentals-title"
          className="flex items-center gap-2 text-base/6 font-semibold text-landing-ink"
        >
          <CalendarDays
            aria-hidden="true"
            size={18}
            className="text-landing-blue"
          />
          Próximas Locações
        </h3>
        <Link
          href="/reservas"
          className="inline-flex min-h-9 items-center gap-1 rounded text-xs font-semibold text-landing-link hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-landing-blue"
        >
          Todas as reservas <ArrowUpRight aria-hidden="true" size={14} />
        </Link>
      </div>
      {rentals.length > 0 && (
        <p className="px-4 pb-3 text-xs text-landing-muted @min-[640px]/rentals:hidden sm:px-5">
          Role a tabela para ver todas as colunas.
        </p>
      )}
      <div className="flex flex-1 flex-col">
        <div
          role="region"
          aria-label="Tabela de próximas locações"
          tabIndex={rentals.length ? 0 : undefined}
          className="overflow-x-auto border-y border-slate-100 focus-visible:outline-2 focus-visible:outline-landing-blue"
        >
          <table className="w-full border-collapse text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-landing-muted">
              <tr>
                <th scope="col" className="px-3 py-3 sm:px-4">
                  Cliente
                </th>
                <th scope="col" className="px-3 py-3 sm:px-4">
                  Evento
                </th>
                <th scope="col" className="px-3 py-3 sm:px-4">
                  Período
                </th>
                <th scope="col" className="px-3 py-3 text-right sm:px-4">
                  Situação
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70">
              {rentals.map((rental) => (
                <tr key={rental.id} className="even:bg-slate-50">
                  <th
                    scope="row"
                    className="min-w-36 px-3 py-4 text-left font-semibold sm:px-4"
                  >
                    {rental.client}
                    {rental.venue && (
                      <span className="mt-0.5 block text-xs font-normal text-landing-muted">
                        {rental.venue}
                      </span>
                    )}
                  </th>
                  <td className="min-w-32 px-3 py-4 sm:px-4">{rental.event}</td>
                  <td className="px-3 py-4 whitespace-nowrap sm:px-4">
                    <time dateTime={rental.startDate}>
                      {dateFormat.format(new Date(rental.startDate))}
                    </time>
                    {' – '}
                    <time dateTime={rental.endDate}>
                      {dateFormat.format(new Date(rental.endDate))}
                    </time>
                  </td>
                  <td className="px-3 py-4 text-right sm:px-4">
                    <StatusBadge atRisk={rental.atRisk} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rentals.length === 0 && (
          <div className="grid min-h-40 flex-1 place-items-center px-4 py-8 text-center text-sm text-landing-muted">
            {loading ? (
              <div
                aria-hidden="true"
                className="w-full space-y-5 motion-safe:animate-pulse"
              >
                {[1, 2, 3].map((row) => (
                  <div key={row} className="h-4 rounded bg-slate-100" />
                ))}
              </div>
            ) : (
              <p>
                {message ?? 'Nenhuma reserva confirmada com período em aberto.'}
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
