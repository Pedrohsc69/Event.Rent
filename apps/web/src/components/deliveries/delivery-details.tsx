import { useRef, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { QuoteDateRange } from '@/components/quotes/quotes-table';
import { formatQuoteUpdate } from '@/components/quotes/details/quote-details-display';
import { HandoffForm } from '@/components/handoffs/handoff-form';
import { ModalDialog } from '@/components/ui/modal-dialog';
import type {
  DeliveryDetails,
  DeliveryDetailsResult,
} from '@/services/delivery-types';
import { DeliveryStatusBadge } from './deliveries-table';
import { deliveryFailures, formatDeliveryDate } from './delivery-display';

function DeliveryFacts({ details }: { details: DeliveryDetails }) {
  const { delivery, reservationNumber, items, notes } = details;
  const expected = formatDeliveryDate(delivery.schedule?.expectedAt);
  const completed = formatDeliveryDate(delivery.schedule?.completedAt);
  return (
    <div className="space-y-5 text-sm">
      <DeliveryStatusBadge situation={delivery.situation} />
      <dl className="grid gap-3 sm:grid-cols-2 [&_dt]:font-semibold">
        {reservationNumber && (
          <div>
            <dt>Reserva associada</dt>
            <dd>
              <Link
                href={'/reservas?reserva=' + details.reservationId}
                className="text-landing-link underline"
              >
                {reservationNumber}
              </Link>
            </dd>
          </div>
        )}
        <div>
          <dt>Cliente</dt>
          <dd>{delivery.clientName}</dd>
          {delivery.clientDocument && (
            <dd className="wrap-anywhere">{delivery.clientDocument}</dd>
          )}
        </div>
        <div>
          <dt>Evento</dt>
          <dd>{delivery.eventName}</dd>
          {delivery.eventLocation && <dd>{delivery.eventLocation}</dd>}
        </div>
        <div>
          <dt>Período da locação</dt>
          <dd>
            <QuoteDateRange startAt={delivery.startAt} endAt={delivery.endAt} />
          </dd>
          {delivery.rentalPeriodNote && <dd>{delivery.rentalPeriodNote}</dd>}
        </div>
        {expected && (
          <div>
            <dt>Data prevista</dt>
            <dd>
              <time dateTime={delivery.schedule?.expectedAt}>{expected}</time>
            </dd>
          </div>
        )}
        {completed && (
          <div>
            <dt>Data efetiva</dt>
            <dd>
              <time dateTime={delivery.schedule?.completedAt}>{completed}</time>
            </dd>
          </div>
        )}
        {delivery.schedule?.receivedBy &&
          (completed || delivery.situation.tone === 'completed') && (
            <div>
              <dt>Responsável pelo recebimento</dt>
              <dd>{delivery.schedule.receivedBy}</dd>
            </div>
          )}
        {details.recordedBy && (
          <div>
            <dt>Registrado por</dt>
            <dd>{details.recordedBy}</dd>
          </div>
        )}
        {details.createdAt && (
          <div>
            <dt>Criado em</dt>
            <dd>{formatQuoteUpdate(details.createdAt)}</dd>
          </div>
        )}
        {details.updatedAt && (
          <div>
            <dt>Atualizado em</dt>
            <dd>{formatQuoteUpdate(details.updatedAt)}</dd>
          </div>
        )}
        {details.returnId && (
          <div>
            <dt>Devolução</dt>
            <dd>
              <Link
                className="text-landing-link underline"
                href={'/devolucoes?registro=' + details.returnId}
              >
                Consultar devolução
              </Link>
            </dd>
          </div>
        )}
      </dl>
      {Boolean(details.impediments?.length || details.shortages?.length) && (
        <section
          className="rounded-md bg-amber-50 p-3 text-amber-900"
          aria-label="Impedimentos operacionais"
        >
          <h3 className="font-semibold">Impedimentos operacionais</h3>
          <ul className="mt-1 list-disc pl-4">
            {details.impediments?.map((message) => (
              <li key={message}>{message}</li>
            ))}
            {details.shortages?.map((row) => (
              <li key={row.equipmentId}>
                {row.equipmentName} · faltam {row.shortageQuantity} na
                capacidade atual ou prevista
              </li>
            ))}
          </ul>
        </section>
      )}
      <section aria-label="Equipamentos e kits">
        <h3 className="font-semibold">Equipamentos e kits</h3>
        {items.length ? (
          <ul className="mt-2 divide-y divide-landing-border rounded-lg border border-landing-border">
            {items.map(({ id, name, kindLabel, quantity, components }) => (
              <li
                key={id}
                className="flex items-center justify-between gap-3 p-3"
              >
                <p className="min-w-0 wrap-anywhere">
                  {name}
                  <span className="block text-xs">{kindLabel}</span>
                  {components.map((part) => (
                    <span className="block text-xs" key={part.id}>
                      {part.name} · {part.quantity} por kit
                    </span>
                  ))}
                </p>
                <span className="shrink-0">
                  Qtd. {quantity.toLocaleString('pt-BR')}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2">Nenhum item disponível para consulta.</p>
        )}
      </section>
      {notes && (
        <div>
          <h3 className="font-semibold">Observações</h3>
          <p className="mt-1 wrap-anywhere whitespace-pre-wrap">{notes}</p>
        </div>
      )}
    </div>
  );
}

export function DeliveryDetailsDialog({
  number,
  result,
  onClose,
  onSaved,
}: {
  number?: string;
  result: DeliveryDetailsResult | { status: 'loading' };
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [form, setForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const displayNumber =
    result.status === 'ready' ? result.details.delivery.number : number;
  return (
    <ModalDialog
      dialogRef={dialogRef}
      title={displayNumber ? `Entrega ${displayNumber}` : 'Detalhes da entrega'}
      busy={busy}
      onClose={onClose}
    >
      {result.status === 'ready' ? (
        <>
          <DeliveryFacts details={result.details} />
          {form ? (
            <HandoffForm
              kind="delivery"
              details={result.details}
              onSaved={onSaved}
              onBusy={setBusy}
              onClose={() => setForm(false)}
            />
          ) : (
            (result.details.canRegister || result.details.canEdit) && (
              <Button
                type="button"
                className="mt-4 bg-landing-blue text-white"
                onClick={() => setForm(true)}
              >
                {result.details.canEdit
                  ? 'Editar entrega'
                  : 'Registrar entrega'}
              </Button>
            )
          )}
        </>
      ) : (
        <p role="status" className="text-sm">
          {result.status === 'loading'
            ? 'Carregando os detalhes da entrega…'
            : result.status === 'error'
              ? 'Não foi possível carregar os detalhes da entrega.'
              : deliveryFailures[result.status]}
        </p>
      )}
    </ModalDialog>
  );
}
