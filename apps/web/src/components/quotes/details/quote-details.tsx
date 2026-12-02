import { ArrowLeft, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import type {
  QuoteDetails as QuoteData,
  QuoteDetailsResult,
} from '@/services/quote-types';
import { quoteFailureMessage } from '../quote-display';
import { QuotePdfDownload } from '../quote-pdf-download';
import { QuoteDateRange, QuoteStatusBadge } from '../quotes-table';
import { formatQuoteUpdate } from './quote-details-display';
import { QuoteReservationPanel } from './quote-reservation-panel';
import { QuoteActions } from './quote-actions';
import { QuoteDetailsItems } from './quote-details-items';

const cardStyle = 'rounded-xl bg-white shadow-xs ring-1 ring-black/3';
const linkStyle =
  'inline-flex items-center gap-2 rounded-sm text-sm font-medium hover:text-landing-link hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-landing-blue';

function QuoteDetailsHeader({ details }: { details?: QuoteData }) {
  const quote = details?.quote;
  const updated = formatQuoteUpdate(details?.updatedAt);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Link href="/orcamentos" className={linkStyle}>
          <ArrowLeft aria-hidden="true" size={16} />
          Voltar para Orçamentos
        </Link>
        {updated && (
          <p className="flex flex-wrap gap-x-2 text-xs">
            <span>Última atualização</span>
            <span className="font-semibold">
              <time dateTime={details?.updatedAt}>{updated}</time>
              {details?.updatedBy && ` por ${details.updatedBy}`}
            </span>
          </p>
        )}
      </div>
      <header
        className={`${cardStyle} mt-4 flex flex-wrap items-start justify-between gap-x-6 gap-y-4 p-5 sm:p-6`}
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <h1 className="landing-title text-[28px]/9 font-bold text-landing-ink wrap-anywhere sm:text-4xl/10">
              {quote?.reference
                ? `Orçamento ${quote.reference}`
                : 'Detalhes do Orçamento'}
            </h1>
            {quote && <QuoteStatusBadge status={quote.status} />}
          </div>
          {details?.versionLabel && (
            <p className="mt-4 inline-block rounded-sm bg-slate-200 px-2.5 py-0.5 text-xs font-medium">
              {details.versionLabel}
            </p>
          )}
        </div>
        {quote && (
          <div className="flex min-w-0 flex-wrap items-start gap-3">
            <QuoteReservationPanel quote={quote} />
            <QuotePdfDownload id={quote.id} />
          </div>
        )}
      </header>
    </>
  );
}

function InformationCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section
      className={`${cardStyle} flex min-h-[170px] min-w-0 flex-col justify-center p-5`}
    >
      <h2 className="text-[11px]/4 font-semibold tracking-[0.04em] uppercase">
        {title}
      </h2>
      {children}
    </section>
  );
}

function QuoteInformationCards({ details }: { details?: QuoteData }) {
  const quote = details?.quote;
  return (
    <div className="grid gap-4 md:grid-cols-3">
      <InformationCard title="Cliente">
        <p className="mt-2 text-base/6 font-semibold wrap-anywhere">
          {quote?.clientName || '—'}
        </p>
        {quote?.clientDocumentLabel && (
          <p className="mt-1 text-xs wrap-anywhere">
            {quote.clientDocumentLabel}
          </p>
        )}
        {details?.clientContact && (
          <p className="mt-5 flex flex-wrap justify-between gap-2 rounded-lg bg-slate-100 px-3 py-2.5 text-xs">
            <span className="font-semibold">Contato</span>
            <span className="wrap-anywhere">{details.clientContact}</span>
          </p>
        )}
      </InformationCard>
      <InformationCard title="Evento">
        <p className="mt-2 text-base/6 font-semibold wrap-anywhere">
          {quote?.eventName || '—'}
        </p>
        {details?.eventLocation && (
          <p className="mt-1 text-xs wrap-anywhere">{details.eventLocation}</p>
        )}
      </InformationCard>
      <InformationCard title="Período de Locação">
        <p className="mt-2 text-base/6 font-semibold">
          <QuoteDateRange {...quote?.period} separator="→" />
        </p>
      </InformationCard>
    </div>
  );
}

export function QuoteDetails({
  result,
  financialMismatch,
}: {
  result: QuoteDetailsResult | { status: 'loading' };
  financialMismatch?: boolean;
}) {
  const details = result.status === 'ready' ? result.details : undefined;
  const loading = result.status === 'loading';
  if (
    result.status !== 'ready' &&
    result.status !== 'unavailable' &&
    result.status !== 'loading'
  ) {
    const message =
      result.status === 'forbidden'
        ? 'Você não possui permissão para visualizar este orçamento.'
        : result.status === 'error'
          ? 'Não foi possível carregar os detalhes.'
          : quoteFailureMessage[result.status];
    return (
      <div className="mx-auto max-w-[1440px] lg:-mt-4">
        <Link href="/orcamentos" className={linkStyle}>
          <ArrowLeft aria-hidden="true" size={16} />
          Voltar para Orçamentos
        </Link>
        <h1 className="landing-title mt-3 text-[28px]/9 font-bold text-landing-ink">
          Detalhes do Orçamento
        </h1>
        <div className={`${cardStyle} mt-5 p-5 text-sm`}>
          <p role="status">{message}</p>
          {(result.status === 'signed-out' || result.status === 'expired') && (
            <Link
              href="/login"
              className={`${linkStyle} mt-3 text-landing-link`}
            >
              Ir para o login
            </Link>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className="mx-auto max-w-[1440px] space-y-6 lg:-mt-4"
      aria-busy={loading || undefined}
    >
      <div>
        <QuoteDetailsHeader details={details} />
        {loading && (
          <p role="status" className="sr-only">
            Carregando orçamento…
          </p>
        )}
        {result.status === 'unavailable' && (
          <p
            role="status"
            className="mt-4 rounded-lg border border-landing-border bg-white px-4 py-3 text-sm text-landing-muted"
          >
            {quoteFailureMessage.unavailable}
          </p>
        )}
      </div>
      <QuoteInformationCards details={details} />
      <QuoteDetailsItems
        details={details}
        loading={loading}
        financialMismatch={financialMismatch}
      />
      <aside className="flex items-start gap-3 rounded-xl bg-[#e5edfc] p-4 text-sm">
        <ShieldCheck
          aria-hidden="true"
          size={19}
          className="mt-0.5 shrink-0 text-blue-900"
        />
        <div>
          <h2 className="font-semibold">Regra Operacional Crítica</h2>
          <p className="mt-0.5 text-xs/4">
            Apenas orçamentos aprovados podem ser convertidos em reservas. A
            conversão verifica a disponibilidade dos equipamentos no período.
          </p>
        </div>
      </aside>
      {details && <QuoteActions quote={details.quote} />}
    </div>
  );
}
