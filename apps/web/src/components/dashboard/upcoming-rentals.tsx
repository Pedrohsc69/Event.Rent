import { CalendarDays } from 'lucide-react';
import type { UpcomingRental } from '@/services/dashboard';

const dateFormat = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'America/Sao_Paulo',
});

function StatusBadge({ atRisk }: { atRisk: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px]/3 font-semibold ${atRisk ? 'bg-amber-100 text-amber-950' : 'bg-slate-200/80 text-slate-700'}`}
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
      className="flex min-w-0 flex-col gap-2"
    >
      <h2
        id="upcoming-rentals-title"
        className="flex items-center gap-2 text-base/6 font-semibold"
      >
        <CalendarDays
          aria-hidden="true"
          size={17}
          className="text-landing-link"
        />
        Próximas Locações
      </h2>
      <div className="flex flex-1 flex-col rounded-xl bg-white shadow-xs ring-1 ring-black/3">
        <div
          role="region"
          aria-label="Tabela de próximas locações"
          tabIndex={rentals.length ? 0 : undefined}
          className="overflow-x-auto rounded-xl focus-visible:outline-2 focus-visible:outline-landing-blue"
        >
          <table className="w-full border-collapse text-left text-sm">
            <thead className="bg-slate-100 text-xs font-semibold">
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
                    <span className="block text-xs font-normal text-landing-muted">
                      {rental.venue}
                    </span>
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
                className="h-4 w-2/3 max-w-56 rounded bg-slate-200 motion-safe:animate-pulse"
              />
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
