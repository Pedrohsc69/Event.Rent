import { useRef, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { QuoteDateRange } from '@/components/quotes/quotes-table';
import { formatQuoteUpdate } from '@/components/quotes/details/quote-details-display';
import { HandoffForm } from '@/components/handoffs/handoff-form';
import { ModalDialog } from '@/components/ui/modal-dialog';
import type {
  ReturnDetails,
  ReturnDetailsResult,
} from '@/services/return-types';
import {
  ReturnDate,
  returnFailures,
  ReturnStatusBadge,
} from './return-display';

const quantity = new Intl.NumberFormat('pt-BR');

function ReturnItemsInspection({ items }: Pick<ReturnDetails, 'items'>) {
  return (
    <section aria-label="Vistoria dos equipamentos e kits">
      <h3 className="font-semibold">Vistoria dos equipamentos e kits</h3>
      {items.length ? (
        <ul className="mt-2 divide-y divide-landing-border rounded-lg border border-landing-border">
          {items.map((item) => (
            <li key={item.id} className="space-y-2 p-3">
              <div>
                <p className="font-medium wrap-anywhere">{item.name}</p>
                <p className="text-xs wrap-anywhere">
                  {item.kindLabel}
                  {item.number && ` · ${item.number}`}
                </p>
              </div>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs [&_dt]:font-medium">
                {item.expectedQuantity !== undefined && (
                  <div>
                    <dt>Quantidade prevista</dt>
                    <dd>
                      {typeof item.expectedQuantity === 'number'
                        ? quantity.format(item.expectedQuantity)
                        : item.expectedQuantity}
                    </dd>
                  </div>
                )}
                {item.returnedQuantity !== undefined && (
                  <div>
                    <dt>Quantidade retornada</dt>
                    <dd>{quantity.format(item.returnedQuantity)}</dd>
                  </div>
                )}
                {item.fit !== undefined && (
                  <div>
                    <dt>Unidades aptas</dt>
                    <dd>{item.fit}</dd>
                  </div>
                )}
                {item.damaged !== undefined && (
                  <div>
                    <dt>Unidades avariadas</dt>
                    <dd>{item.damaged}</dd>
                    {item.damageDescription && (
                      <dd>{item.damageDescription}</dd>
                    )}
                  </div>
                )}
                {item.lost !== undefined && (
                  <div>
                    <dt>Unidades perdidas</dt>
                    <dd>{item.lost}</dd>
                    {item.lossDescription && <dd>{item.lossDescription}</dd>}
                  </div>
                )}
                {item.condition && (
                  <div className="col-span-full">
                    <dt>Condição registrada</dt>
                    <dd className="wrap-anywhere">{item.condition}</dd>
                  </div>
                )}
                {item.notes && (
                  <div className="col-span-full">
                    <dt>Observações da vistoria</dt>
                    <dd className="wrap-anywhere whitespace-pre-wrap">
                      {item.notes}
                    </dd>
                  </div>
                )}
              </dl>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2">Nenhum item disponível para consulta.</p>
      )}
    </section>
  );
}

function ReturnFacts({ details }: { details: ReturnDetails }) {
  const { record, reservationNumber, items, incidents, notes } = details;
  const { schedule } = record;
  return (
    <div className="space-y-5 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <ReturnStatusBadge situation={record.situation} />
        {schedule?.delayLabel && (
          <p className="text-xs text-amber-800">{schedule.delayLabel}</p>
        )}
      </div>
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
          <dd>{record.clientName}</dd>
          {record.clientDocument && (
            <dd className="wrap-anywhere">{record.clientDocument}</dd>
          )}
        </div>
        <div>
          <dt>Evento</dt>
          <dd>{record.eventName}</dd>
        </div>
        <div>
          <dt>Período da locação</dt>
          <dd>
            <QuoteDateRange startAt={record.startAt} endAt={record.endAt} />
          </dd>
        </div>
        {schedule?.expectedAt && (
          <div>
            <dt>Data prevista</dt>
            <dd>
              <ReturnDate value={schedule.expectedAt} />
            </dd>
          </div>
        )}
        {schedule?.completedAt && (
          <div>
            <dt>Data efetiva</dt>
            <dd>
              <ReturnDate value={schedule.completedAt} />
            </dd>
          </div>
        )}
        {schedule?.note && (
          <div>
            <dt>Informação de prazo</dt>
            <dd>{schedule.note}</dd>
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
        {details.deliveryId && (
          <div>
            <dt>Entrega</dt>
            <dd>
              <Link
                className="text-landing-link underline"
                href={'/entregas?registro=' + details.deliveryId}
              >
                {formatQuoteUpdate(details.deliveryAt)}
              </Link>
            </dd>
          </div>
        )}
      </dl>
      <ReturnItemsInspection items={items} />
      {incidents && incidents.length > 0 && (
        <section aria-label="Ocorrências vinculadas">
          <h3 className="font-semibold">Ocorrências vinculadas</h3>
          <ul className="mt-2 divide-y divide-landing-border rounded-lg border border-landing-border">
            {incidents.map(({ id, label, itemLabel, summary }) => (
              <li key={id} className="p-3 wrap-anywhere">
                <Link
                  className="font-medium text-landing-link underline"
                  href={'/ocorrencias-cobrancas?ocorrencia=' + id}
                >
                  {label}
                </Link>
                {itemLabel && <p className="text-xs">{itemLabel}</p>}
                {summary && (
                  <p className="mt-1 text-xs whitespace-pre-wrap">{summary}</p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {notes && (
        <div>
          <h3 className="font-semibold">Observações</h3>
          <p className="mt-1 wrap-anywhere whitespace-pre-wrap">{notes}</p>
        </div>
      )}
    </div>
  );
}

export function ReturnDetailsDialog({
  number,
  result,
  onClose,
  onSaved,
}: {
  number?: string;
  result: ReturnDetailsResult | { status: 'loading' };
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [form, setForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const displayNumber =
    result.status === 'ready' ? result.details.record.number : number;
  return (
    <ModalDialog
      dialogRef={dialogRef}
      title={
        displayNumber ? `Devolução ${displayNumber}` : 'Detalhes da devolução'
      }
      busy={busy}
      onClose={onClose}
    >
      {result.status === 'ready' ? (
        <>
          <ReturnFacts details={result.details} />
          {form ? (
            <HandoffForm
              kind="return"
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
                  ? 'Editar devolução'
                  : 'Registrar devolução'}
              </Button>
            )
          )}
        </>
      ) : (
        <p role="status" className="text-sm">
          {result.status === 'loading'
            ? 'Carregando os detalhes da devolução…'
            : result.status === 'error'
              ? 'Não foi possível carregar os detalhes da devolução.'
              : returnFailures[result.status]}
        </p>
      )}
    </ModalDialog>
  );
}
