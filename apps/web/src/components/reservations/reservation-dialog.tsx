import Link from 'next/link';
import { useRef, useState } from 'react';
import {
  queryReservationDetails,
  submitReservationCancellation,
  submitReservationNotes,
} from '@/app/(workspace)/reservas/actions';
import { quoteDetailsPath } from '@/components/quotes/quote-display';
import { Button } from '@/components/ui/button';
import { HistoryLink } from '@/components/operations/operation-history';
import { formatBrlCents } from '@/lib/brl';
import {
  incidentKinds,
  operationalStatus,
  operationRef,
} from '@/services/operations-types';
import { QuoteDateRange } from '@/components/quotes/quotes-table';
import { formatQuoteMoney } from '@/lib/quote-money';
import { formatQuoteUpdate } from '@/components/quotes/details/quote-details-display';
import { ModalDialog } from '@/components/ui/modal-dialog';
import type {
  ReservationDetails,
  ReservationDetailsResult,
} from '@/services/reservation-types';
import { reservationFailures } from './reservation-display';
import { ReservationStatusBadge } from './reservations-table';

function ReservationFacts({ details }: { details: ReservationDetails }) {
  const {
    sourceQuote,
    reservation,
    items,
    deliveryNote,
    returnNote,
    operational,
  } = details;
  return (
    <div className="space-y-5 text-sm">
      <ReservationStatusBadge situation={reservation.situation} />
      <dl className="grid gap-3 sm:grid-cols-2 [&_dt]:font-semibold">
        <div>
          <dt>Orçamento de origem</dt>
          <dd>
            {sourceQuote.canView ? (
              <Link
                href={quoteDetailsPath(sourceQuote.id)}
                className="font-medium text-landing-link underline"
              >
                {sourceQuote.number}
              </Link>
            ) : (
              sourceQuote.number
            )}
          </dd>
        </div>
        <div>
          <dt>Cliente</dt>
          <dd>{reservation.clientName}</dd>
          {reservation.clientDocument && <dd>{reservation.clientDocument}</dd>}
        </div>
        <div>
          <dt>Evento</dt>
          <dd>{reservation.eventName}</dd>
        </div>
        <div>
          <dt>Período da locação</dt>
          <dd>
            <QuoteDateRange {...reservation.period} />
          </dd>
          {reservation.periodNote && <dd>{reservation.periodNote}</dd>}
        </div>
        <div>
          <dt>Diárias</dt>
          <dd>{reservation.billingUnits}</dd>
        </div>
        <div>
          <dt>Valor contratado</dt>
          <dd>{formatQuoteMoney(reservation.totalCents)}</dd>
        </div>
        {operational && (
          <>
            <div>
              <dt>Cobranças adicionais ativas</dt>
              <dd>{formatBrlCents(operational.activeChargesCents)}</dd>
            </div>
            <div>
              <dt>Valor total da operação</dt>
              <dd>{formatBrlCents(operational.operationTotalCents)}</dd>
            </div>
          </>
        )}
        <div>
          <dt>Criação</dt>
          <dd>{formatQuoteUpdate(details.createdAt)}</dd>
        </div>
        <div>
          <dt>Última atualização</dt>
          <dd>{formatQuoteUpdate(details.updatedAt)}</dd>
        </div>
        {deliveryNote && (
          <div>
            <dt>Entrega</dt>
            <dd>{deliveryNote}</dd>
          </div>
        )}
        {returnNote && (
          <div>
            <dt>Devolução</dt>
            <dd>{returnNote}</dd>
          </div>
        )}
      </dl>
      <div className="flex flex-wrap gap-2">
        {reservation.permissions.deliver && (
          <Button asChild className="bg-landing-blue text-white">
            <Link href={'/entregas?reserva=' + reservation.id}>
              Registrar entrega
            </Link>
          </Button>
        )}
        {reservation.deliveryId && (
          <Button
            asChild
            className="border border-slate-300 bg-white text-landing-copy"
          >
            <Link href={'/entregas?registro=' + reservation.deliveryId}>
              Consultar entrega
            </Link>
          </Button>
        )}
        {reservation.permissions.receive && (
          <Button asChild className="bg-landing-blue text-white">
            <Link href={'/devolucoes?reserva=' + reservation.id}>
              Registrar devolução
            </Link>
          </Button>
        )}
        {reservation.permissions.receive && (
          <Button
            asChild
            className="border border-slate-300 bg-white text-landing-copy"
          >
            <Link href={'/ocorrencias-cobrancas?relato=' + reservation.id}>
              Registrar ocorrência preliminar
            </Link>
          </Button>
        )}
        {reservation.returnId && (
          <Button
            asChild
            className="border border-slate-300 bg-white text-landing-copy"
          >
            <Link href={'/devolucoes?registro=' + reservation.returnId}>
              Consultar devolução
            </Link>
          </Button>
        )}
      </div>
      {(reservation.returnLate ||
        Boolean(reservation.damaged) ||
        Boolean(reservation.lost)) && (
        <p className="text-amber-800">
          {reservation.returnLate && 'Devolução após o prazo. '}
          {Boolean(reservation.damaged) &&
            `${reservation.damaged} unidades avariadas. `}
          {Boolean(reservation.lost) &&
            `${reservation.lost} unidades perdidas.`}
        </p>
      )}
      {!!reservation.risk?.length && (
        <div className="rounded-lg bg-amber-50 p-2 text-amber-900">
          <p className="font-semibold">Risco operacional no período</p>
          <ul>
            {reservation.risk.map((item) => (
              <li key={item.equipmentId}>
                {item.equipmentName} · faltam {item.shortageQuantity}
                {item.availableQuantity !== undefined && (
                  <span>
                    {' '}
                    · {item.availableQuantity} disponíveis de{' '}
                    {item.requestedQuantity}
                  </span>
                )}
                {!!item.reasons?.length && (
                  <span> · {item.reasons.join(', ')}</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {!!operational?.incidents.length && (
        <section aria-label="Ocorrências e tratamento">
          <h3 className="font-semibold">Ocorrências e tratamento</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {operational.incidents.map((item) => (
              <li key={item.id}>
                <HistoryLink
                  href={'/ocorrencias-cobrancas?ocorrencia=' + item.id}
                >
                  {incidentKinds[item.type].label} {operationRef(item.id)}
                </HistoryLink>
                {' · '}
                {operationalStatus[item.status]}
                {!item.confirmedAt &&
                  item.status !== 'DESCARTADA' &&
                  ' · Preliminar'}
              </li>
            ))}
            {operational.charges.map((item) => (
              <li key={item.id}>
                <HistoryLink
                  href={'/ocorrencias-cobrancas?cobranca=' + item.id}
                >
                  {item.description}
                </HistoryLink>
                {' · '}
                {formatBrlCents(item.valueCents)} ·{' '}
                {operationalStatus[item.status]}
              </li>
            ))}
            {operational.maintenance.map((item) => (
              <li key={item.id}>
                <HistoryLink href={'/manutencao?registro=' + item.id}>
                  {item.description}
                </HistoryLink>
                {' · '}
                {operationalStatus[item.status]}
              </li>
            ))}
          </ul>
        </section>
      )}
      <section aria-label="Equipamentos e kits">
        <h3 className="font-semibold">Equipamentos e kits</h3>
        {items.length ? (
          <ul className="mt-2 divide-y divide-landing-border rounded-lg border border-landing-border">
            {items.map(
              ({
                id,
                name,
                kindLabel,
                quantity,
                unitPriceCents,
                totalCents,
                components,
              }) => (
                <li
                  key={id}
                  className="flex items-center justify-between gap-3 p-3"
                >
                  <div className="min-w-0 wrap-break-word">
                    {name}
                    <span className="block text-xs">{kindLabel}</span>
                    <span className="block text-xs">
                      Diária {formatQuoteMoney(unitPriceCents)} · Subtotal{' '}
                      {formatQuoteMoney(totalCents)}
                    </span>
                    {!!components.length && (
                      <ul className="mt-2 text-xs">
                        {components.map((part) => (
                          <li key={part.name + '-' + part.perKit}>
                            {part.name} · {part.perKit} por kit ·{' '}
                            {part.quantity} no total
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <span className="shrink-0">
                    Qtd. {quantity.toLocaleString('pt-BR')}
                  </span>
                </li>
              ),
            )}
          </ul>
        ) : (
          <p className="mt-2">Nenhum item disponível para consulta.</p>
        )}
      </section>
    </div>
  );
}

export function ReservationDetailsDialog({
  number,
  result,
  onClose,
  onUpdated,
}: {
  number?: string;
  result: ReservationDetailsResult | { status: 'loading' };
  onClose: () => void;
  onUpdated: (result: ReservationDetailsResult) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [editing, setEditing] = useState(false);
  const [notes, setNotes] = useState('');
  const details = result.status === 'ready' ? result.details : undefined;
  async function saveNotes() {
    if (!details || busy) return;
    setBusy(true);
    setMessage('');
    try {
      const result = await submitReservationNotes(
        details.reservation.id,
        notes,
      );
      if (result.status === 'success') {
        setEditing(false);
        setMessage('Observações atualizadas.');
        onUpdated(await queryReservationDetails(details.reservation.id));
      } else
        setMessage(
          result.status === 'conflict'
            ? 'A situação da reserva mudou. Reabra os detalhes.'
            : 'Não foi possível salvar as observações.',
        );
    } catch {
      setMessage('Não foi possível salvar as observações.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <ModalDialog
      dialogRef={dialogRef}
      title={number ? `Reserva ${number}` : 'Detalhes da reserva'}
      busy={busy}
      onClose={onClose}
    >
      {result.status === 'ready' ? (
        <>
          <ReservationFacts details={result.details} />
          <div className="mt-4 space-y-2 text-sm">
            <h3 className="font-semibold">Observações operacionais</h3>
            {editing ? (
              <>
                <textarea
                  aria-label="Observações operacionais"
                  value={notes}
                  onChange={(event) => setNotes(event.currentTarget.value)}
                  className="w-full rounded border p-2"
                  disabled={busy}
                />
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() => void saveNotes()}
                >
                  Salvar observações
                </Button>
              </>
            ) : (
              <>
                <p className="whitespace-pre-wrap">
                  {result.details.notes || 'Sem observações.'}
                </p>
                {result.details.reservation.permissions.edit && (
                  <Button
                    type="button"
                    className="border border-slate-300 bg-white text-landing-copy hover:bg-slate-100"
                    onClick={() => {
                      setNotes(result.details.notes);
                      setEditing(true);
                    }}
                  >
                    Editar observações
                  </Button>
                )}
              </>
            )}
            {message && <p role="status">{message}</p>}
          </div>
        </>
      ) : (
        <p role="status" className="text-sm">
          {result.status === 'loading'
            ? 'Carregando detalhes da reserva…'
            : result.status === 'error'
              ? 'Não foi possível carregar os detalhes da reserva.'
              : reservationFailures[result.status]}
        </p>
      )}
    </ModalDialog>
  );
}

export function ReservationCancelDialog({
  id,
  number,
  onClose,
  onSuccess,
  onRefresh,
}: {
  id: string;
  number: string;
  onClose: () => void;
  onSuccess: () => void;
  onRefresh: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [submitting, setSubmitting] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [message, setMessage] = useState<string>();

  async function confirmCancellation() {
    if (submitting || blocked) return;
    setSubmitting(true);
    setMessage(undefined);
    const result = await submitReservationCancellation(id).catch(
      () => ({ status: 'error' }) as const,
    );
    setSubmitting(false);
    if (result.status === 'success') {
      onSuccess();
      return;
    }
    if (result.status === 'delivery-recorded' || result.status === 'conflict') {
      setBlocked(true);
      setMessage(
        result.status === 'delivery-recorded'
          ? 'Esta reserva não pode ser cancelada após o registro da entrega.'
          : 'A operação entrou em conflito com os dados atuais da reserva. Consulte a listagem atualizada.',
      );
      onRefresh();
      return;
    }
    setMessage(
      result.status === 'error'
        ? 'Não foi possível concluir a operação.'
        : reservationFailures[result.status],
    );
    if (result.status !== 'error') {
      setBlocked(true);
      onRefresh();
    }
  }

  return (
    <ModalDialog
      dialogRef={dialogRef}
      title="Cancelar reserva?"
      busy={submitting}
      onClose={onClose}
    >
      <p className="text-sm">
        Esta operação cancelará a reserva <strong>{number}</strong> e o
        orçamento de origem, liberando o comprometimento dos equipamentos. Os
        registros permanecerão disponíveis para consulta histórica.
      </p>
      {message && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {message}
        </p>
      )}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          className="border border-landing-border bg-white text-landing-copy hover:bg-slate-50"
          disabled={submitting}
          onClick={() => dialogRef.current?.close()}
        >
          {blocked ? 'Fechar' : 'Manter reserva'}
        </Button>
        {!blocked && (
          <Button
            type="button"
            className="bg-red-700 text-white hover:bg-red-800"
            disabled={submitting}
            onClick={confirmCancellation}
          >
            {submitting ? 'Cancelando…' : 'Confirmar cancelamento'}
          </Button>
        )}
      </div>
    </ModalDialog>
  );
}
