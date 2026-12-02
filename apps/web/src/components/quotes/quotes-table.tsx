import { Ellipsis, Eye, Filter, Pencil } from 'lucide-react';
import Link from 'next/link';
import { RecordBadge, RecordTable } from '@/components/ui/record-table';
import { IconAction } from '@/components/ui/record-toolbar';
import { formatWorkspaceDateTime } from '@/lib/calendar-date';
import { formatQuoteMoney } from '@/lib/quote-money';
import type {
  QuoteInstants,
  QuoteRow,
  QuoteStatus,
} from '@/services/quote-types';
import { canEditQuote, quoteDetailsPath, quoteStatuses } from './quote-display';
import { QuotePdfDownload } from './quote-pdf-download';

export function QuoteStatusBadge({ status }: { status: QuoteStatus }) {
  const { label, badge } = quoteStatuses[status];
  return <RecordBadge label={label} className={badge} />;
}

export function QuoteDateRange({
  startAt,
  endAt,
  separator = '–',
}: Partial<QuoteInstants> & { separator?: string }) {
  const start = formatWorkspaceDateTime(startAt);
  const end = formatWorkspaceDateTime(endAt);
  if (!start && !end) return '—';
  return (
    <>
      {start && (
        <time dateTime={startAt}>
          {start.date} {start.time}
        </time>
      )}
      {end && (
        <>
          {start && ` ${separator} `}
          <time dateTime={endAt}>
            {end.date} {end.time}
          </time>
        </>
      )}
    </>
  );
}

export function QuotesTable({
  quotes,
  loading,
  message,
}: {
  quotes: QuoteRow[];
  loading: boolean;
  message?: string;
}) {
  return (
    <RecordTable
      label="Tabela de orçamentos"
      className="min-w-[58rem]"
      empty={!quotes.length}
      loading={loading}
      message={message}
    >
      <thead className="bg-slate-100 text-xs font-semibold">
        <tr>
          <th scope="col" className="w-[11%] px-4 py-2 sm:pl-6">
            Nº / Identificação
          </th>
          <th scope="col" className="w-[19%] px-4 py-2">
            Cliente
          </th>
          <th scope="col" className="w-[23%] px-4 py-2">
            Evento
          </th>
          <th scope="col" className="px-4 py-2">
            Período
          </th>
          <th scope="col" className="px-4 py-2 text-right whitespace-nowrap">
            Valor Total
          </th>
          <th scope="col" className="px-4 py-2">
            <span className="inline-flex items-center gap-1">
              Situação <Filter aria-hidden="true" size={12} />
            </span>
          </th>
          <th scope="col" className="px-4 py-2 text-center sm:pr-6">
            Ações
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-200">
        {quotes.map((quote) => {
          const details = quoteDetailsPath(quote.id);
          const editable = canEditQuote(quote);
          return (
            <tr key={quote.id} className="even:bg-slate-50">
              <th
                scope="row"
                className="px-4 py-2.5 font-semibold break-all sm:pl-6"
              >
                {quote.actions.view ? (
                  <Link
                    href={details}
                    className="rounded-sm text-landing-link hover:underline focus-visible:outline-2 focus-visible:outline-landing-blue"
                  >
                    {quote.reference}
                  </Link>
                ) : (
                  quote.reference
                )}
              </th>
              <td className="px-4 py-2.5 text-xs/4 wrap-anywhere">
                <span className="block font-semibold">{quote.clientName}</span>
                {quote.clientDocumentLabel && (
                  <span>{quote.clientDocumentLabel}</span>
                )}
              </td>
              <td className="px-4 py-2.5 wrap-anywhere">{quote.eventName}</td>
              <td className="px-4 py-2.5 text-xs whitespace-nowrap">
                <QuoteDateRange {...quote.period} />
              </td>
              <td className="px-4 py-2.5 text-right font-semibold whitespace-nowrap">
                {formatQuoteMoney(quote.totalCents)}
              </td>
              <td className="px-4 py-2.5">
                <QuoteStatusBadge status={quote.status} />
              </td>
              <td className="min-w-36 px-4 py-2.5 sm:pr-6">
                <div className="flex justify-center">
                  <IconAction
                    label="Visualizar orçamento"
                    href={details}
                    disabled={!quote.actions.view}
                  >
                    <Eye size={16} aria-hidden="true" />
                  </IconAction>
                  <IconAction
                    label="Editar orçamento"
                    href={`${details}/editar`}
                    disabled={!editable}
                  >
                    <Pencil size={16} aria-hidden="true" />
                  </IconAction>
                </div>
                <details className="mx-auto w-fit text-center">
                  <summary className="relative inline-flex h-8 w-8 cursor-pointer list-none items-center justify-center rounded-md text-landing-copy hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-landing-blue [&::-webkit-details-marker]:hidden">
                    <Ellipsis size={17} aria-hidden="true" />
                    <span className="sr-only">Mais ações do orçamento</span>
                  </summary>
                  <QuotePdfDownload id={quote.id} />
                </details>
              </td>
            </tr>
          );
        })}
      </tbody>
    </RecordTable>
  );
}
