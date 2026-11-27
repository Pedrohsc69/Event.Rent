import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  HistoryLink,
  moment,
  RegularizationHistory,
} from '@/components/operations/operation-history';
import { OperationEditor } from '@/components/operations/operation-editor';
import {
  operationalOrigin,
  operationalStatus,
  operationLabels,
  operationRef,
  type OperationName,
} from '@/services/operations-types';
import { ModalDialog } from '@/components/ui/modal-dialog';
import { formatBrlCents } from '@/lib/brl';
import { formatWorkspaceDateTime } from '@/lib/calendar-date';
import type {
  ControlDetailsResult,
  ControlTab,
} from '@/services/incident-charge-types';
import {
  controlFailureMessage,
  ControlKindBadge,
  IncidentSituationBadge,
} from './control-display';
import { ControlNumber, type OpenControlDetails } from './control-table';

function Facts({
  details,
  onOpen,
}: {
  details: Extract<ControlDetailsResult, { status: 'ready' }>['details'];
  onOpen: OpenControlDetails;
}) {
  const { record, registeredAt } = details;
  const registeredMoment = formatWorkspaceDateTime(registeredAt);
  return (
    <div className="space-y-5 text-sm">
      {details.tab === 'incidents' ? (
        <div className="flex flex-wrap items-center gap-2">
          <ControlKindBadge kind={details.record.kind} />
          {details.record.situation && (
            <IncidentSituationBadge situation={details.record.situation} />
          )}
        </div>
      ) : (
        <ControlKindBadge kind={details.record.reason} />
      )}
      <dl className="grid gap-3 sm:grid-cols-2 [&_dt]:font-semibold">
        <div>
          <dt>Reserva</dt>
          <dd>
            <HistoryLink
              href={'/reservas?reserva=' + details.operational.reservationId}
            >
              {record.reservationNumber}
            </HistoryLink>
          </dd>
        </div>
        <div>
          <dt>Cliente</dt>
          <dd>{record.clientName}</dd>
        </div>
        {registeredMoment && (
          <div>
            <dt>Data de registro</dt>
            <dd>
              <time dateTime={registeredAt}>
                {registeredMoment.date}
                {registeredMoment.time && ` ${registeredMoment.time}`}
              </time>
            </dd>
          </div>
        )}
        {details.tab === 'incidents' ? (
          <>
            {details.returnNumber && (
              <div>
                <dt>Devolução</dt>
                <dd>
                  <HistoryLink
                    href={
                      '/devolucoes?registro=' + details.operational.returnId
                    }
                  >
                    {details.returnNumber}
                  </HistoryLink>
                </dd>
              </div>
            )}
            {details.record.item && (
              <div>
                <dt>Equipamento / Kit</dt>
                <dd>{details.record.item.name}</dd>
                {details.record.item.reference && (
                  <dd>{details.record.item.reference}</dd>
                )}
                {details.record.item.quantity !== undefined && (
                  <dd>
                    Qtd. {details.record.item.quantity.toLocaleString('pt-BR')}
                  </dd>
                )}
              </div>
            )}
            {details.damageType && (
              <div>
                <dt>Tipo de avaria</dt>
                <dd>{details.damageType}</dd>
              </div>
            )}
            {details.maintenanceCost && (
              <div>
                <dt>{details.maintenanceCost.label}</dt>
                <dd>{formatBrlCents(details.maintenanceCost.amountCents)}</dd>
              </div>
            )}
          </>
        ) : (
          <>
            <div>
              <dt>Ocorrência vinculada</dt>
              <dd>
                <ControlNumber
                  number={details.record.incident.number}
                  reference={details.record.incident.viewReference}
                  onOpen={onOpen}
                  linked
                />
              </dd>
            </div>
            <div>
              <dt>Valor da cobrança</dt>
              <dd>{formatBrlCents(details.record.amountCents)}</dd>
            </div>
          </>
        )}
      </dl>
      {details.tab === 'incidents' && details.description && (
        <div>
          <h3 className="font-semibold">Descrição</h3>
          <p className="mt-1 wrap-anywhere whitespace-pre-wrap">
            {details.description}
          </p>
        </div>
      )}
      {details.tab === 'incidents' &&
        details.relatedCharges &&
        details.relatedCharges.length > 0 && (
          <section aria-label="Cobranças relacionadas">
            <h3 className="font-semibold">Cobranças relacionadas</h3>
            <ul className="mt-2 divide-y divide-landing-border rounded-lg border border-landing-border">
              {details.relatedCharges.map((charge) => (
                <li key={charge.key} className="flex justify-between gap-3 p-3">
                  <ControlNumber
                    number={charge.number}
                    reference={charge.viewReference}
                    onOpen={onOpen}
                    linked
                  />
                  {charge.amountCents !== undefined && (
                    <span className="shrink-0">
                      {formatBrlCents(charge.amountCents)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      {details.tab === 'charges' && details.notes && (
        <div>
          <h3 className="font-semibold">Informações complementares</h3>
          <p className="mt-1 wrap-anywhere whitespace-pre-wrap">
            {details.notes}
          </p>
        </div>
      )}
      {details.tab === 'incidents' ? (
        <IncidentHistory row={details.operational} />
      ) : (
        <dl className="grid gap-3 sm:grid-cols-2 [&_dt]:font-semibold">
          <div>
            <dt>Situação</dt>
            <dd>{operationalStatus[details.operational.status]}</dd>
          </div>
          <div>
            <dt>Registrado por</dt>
            <dd>{details.operational.registeredBy}</dd>
          </div>
          {details.operational.canceledAt && (
            <>
              <div>
                <dt>Cancelada em</dt>
                <dd>{moment(details.operational.canceledAt)}</dd>
              </div>
              <div>
                <dt>Cancelada por</dt>
                <dd>{details.operational.canceledBy}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt>Justificativa do cancelamento</dt>
                <dd className="wrap-anywhere">
                  {details.operational.cancellationReason}
                </dd>
              </div>
            </>
          )}
        </dl>
      )}
    </div>
  );
}

function IncidentHistory({
  row,
}: {
  row: Extract<
    Extract<ControlDetailsResult, { status: 'ready' }>['details'],
    { tab: 'incidents' }
  >['operational'];
}) {
  const rawAnnotations = Array.isArray(row.annotations) ? row.annotations : [];
  const annotations = rawAnnotations.filter(
    (item) =>
      item &&
      typeof item.registeredById === 'string' &&
      typeof item.createdAt === 'string' &&
      Number.isFinite(Date.parse(item.createdAt)) &&
      (item.text === undefined || typeof item.text === 'string') &&
      (item.estimatedCostCents == null ||
        Number.isSafeInteger(item.estimatedCostCents)),
  );
  const incomplete =
    row.annotationsIncomplete ||
    !Array.isArray(row.annotations) ||
    annotations.length !== rawAnnotations.length;
  const delay =
    row.delayMilliseconds === undefined
      ? undefined
      : Math.floor(row.delayMilliseconds / 1000);
  return (
    <>
      <dl className="grid gap-3 sm:grid-cols-2 [&_dt]:font-semibold">
        <div>
          <dt>Origem</dt>
          <dd>
            {operationalOrigin[row.origin]} ·{' '}
            {row.confirmedAt ? 'Confirmada' : 'Sem confirmação'}
          </dd>
        </div>
        <div>
          <dt>Registrado por</dt>
          <dd>{row.registeredBy}</dd>
        </div>
        <div>
          <dt>Evento</dt>
          <dd>{row.event}</dd>
        </div>
        {row.confirmedAt && (
          <div>
            <dt>Confirmação efetiva</dt>
            <dd>{moment(row.confirmedAt)}</dd>
          </div>
        )}
        {row.resolvedAt && (
          <div>
            <dt>Resolução</dt>
            <dd>
              {moment(row.resolvedAt)} · {row.resolvedBy}
            </dd>
          </div>
        )}
        {row.discardReason && (
          <div>
            <dt>Justificativa do descarte</dt>
            <dd>{row.discardReason}</dd>
          </div>
        )}
        {row.type === 'ATRASO' && (
          <>
            <div>
              <dt>Período contratado</dt>
              <dd>
                {moment(row.startAt)} a {moment(row.endAt)}
              </dd>
            </div>
            <div>
              <dt>Devolução efetiva</dt>
              <dd>{moment(row.returnedAt)}</dd>
            </div>
            {delay !== undefined && (
              <div>
                <dt>Duração do atraso</dt>
                <dd>
                  {Math.floor(delay / 3600)} h {Math.floor(delay / 60) % 60} min{' '}
                  {delay % 60} s
                </dd>
              </div>
            )}
          </>
        )}
        {row.type !== 'ATRASO' && (
          <>
            <div>
              <dt>Quantidade pendente</dt>
              <dd>{row.balance.pending}</dd>
            </div>
            <div>
              <dt>Unidades recuperadas</dt>
              <dd>{row.balance.recovered}</dd>
            </div>
            <div>
              <dt>Unidades baixadas</dt>
              <dd>{row.balance.writtenOff}</dd>
            </div>
            {row.type === 'AVARIA' ? (
              <>
                <div>
                  <dt>Aguardando manutenção</dt>
                  <dd>{row.balance.awaiting}</dd>
                </div>
                <div>
                  <dt>Em manutenção</dt>
                  <dd>{row.balance.maintenance}</dd>
                </div>
                <div>
                  <dt>Irrecuperáveis pendentes</dt>
                  <dd>{row.balance.unrecoverable}</dd>
                </div>
              </>
            ) : (
              <div>
                <dt>Transferidas para avaria</dt>
                <dd>{row.balance.transferred}</dd>
              </div>
            )}
          </>
        )}
        {row.inspectionDescription &&
          row.inspectionDescription !== row.description && (
            <div className="sm:col-span-2">
              <dt>Descrição original da vistoria</dt>
              <dd className="wrap-anywhere">{row.inspectionDescription}</dd>
            </div>
          )}
        {row.transferFrom && (
          <div>
            <dt>Perda de origem</dt>
            <dd>
              <HistoryLink
                href={'/ocorrencias-cobrancas?ocorrencia=' + row.transferFrom}
              >
                {operationRef(row.transferFrom)}
              </HistoryLink>
            </dd>
          </div>
        )}
      </dl>
      {(annotations.length > 0 || incomplete) && (
        <section aria-label="Anotações">
          <h3 className="font-semibold">Anotações</h3>
          {incomplete && (
            <p className="text-xs text-landing-muted" role="status">
              Parte do histórico de anotações está indisponível.
            </p>
          )}
          {annotations.length > 0 && (
            <ul className="list-disc pl-5">
              {annotations.map((item, index) => (
                <li key={item.createdAt + '-' + index}>
                  {moment(item.createdAt)} ·{' '}
                  {item.text || 'Estimativa atualizada'}
                  {typeof item.estimatedCostCents === 'number' &&
                    ' · ' + formatBrlCents(item.estimatedCostCents)}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {!!row.maintenance.length && (
        <section aria-label="Manutenções vinculadas">
          <h3 className="font-semibold">Manutenções vinculadas</h3>
          <ul className="list-disc pl-5">
            {row.maintenance.map((item) => (
              <li key={item.id}>
                <HistoryLink href={'/manutencao?registro=' + item.id}>
                  {item.description}
                </HistoryLink>{' '}
                · {operationalStatus[item.status]} · {item.quantity} un.
              </li>
            ))}
          </ul>
        </section>
      )}
      <RegularizationHistory records={row.regularizations} />
    </>
  );
}

export function ControlDetailsDialog({
  tab,
  number,
  result,
  onClose,
  onOpen,
  onChanged,
}: {
  tab: ControlTab;
  number: string;
  result: ControlDetailsResult | { status: 'loading' };
  onClose: () => void;
  onOpen: OpenControlDetails;
  onChanged: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [operation, setOperation] = useState<OperationName>();
  const details = result.status === 'ready' ? result.details : undefined;
  const record = details?.operational;
  const incident =
    details?.tab === 'incidents' ? details.operational : undefined;
  const charge = details?.tab === 'charges' ? details.operational : undefined;
  const actions: [OperationName, boolean][] = incident
    ? [
        ['complement', incident.permissions.complement],
        ['charge', incident.permissions.charge],
        ['resolve', incident.permissions.resolve],
        ['maintenance-create', incident.permissions.maintenance],
        ['recover', incident.permissions.recover],
        ['incident-write-off', incident.permissions.writeOff],
      ]
    : charge
      ? [['cancel-charge', charge.permissions.cancel]]
      : [];
  function refresh() {
    setOperation(undefined);
    onChanged();
  }
  const displayNumber =
    result.status === 'ready' ? result.details.record.number : number;
  const label = tab === 'incidents' ? 'Ocorrência' : 'Cobrança';
  return (
    <ModalDialog
      dialogRef={dialogRef}
      title={`${label} ${displayNumber}`}
      busy={busy}
      onClose={onClose}
    >
      {result.status === 'ready' ? (
        <>
          <Facts details={result.details} onOpen={onOpen} />
          {operation && record ? (
            <OperationEditor
              key={record.id + operation}
              config={{
                id: record.id,
                name: operation,
                incidentId: incident?.id,
                incidentType: incident?.type,
                equipment: incident?.equipment
                  ? { id: incident.equipment.id, name: incident.equipment.nome }
                  : undefined,
                original: incident?.balance.original,
                pending:
                  operation === 'maintenance-create'
                    ? incident?.balance.awaiting
                    : incident?.balance.pending,
                stock: incident?.equipment?.quantidadeTotal,
                affectedReservations: incident?.affectedReservations,
                estimatedCostCents: incident?.estimatedCostCents,
              }}
              onBusy={setBusy}
              onClose={() => setOperation(undefined)}
              onSaved={refresh}
              onReview={refresh}
            />
          ) : (
            <div className="mt-4 flex flex-wrap gap-2">
              {actions
                .filter(([, allowed]) => allowed)
                .map(([name]) => (
                  <Button
                    key={name}
                    type="button"
                    className="bg-landing-blue text-white"
                    onClick={() => setOperation(name)}
                  >
                    {operationLabels[name]}
                  </Button>
                ))}
            </div>
          )}
        </>
      ) : (
        <p role="status" className="text-sm">
          {result.status === 'loading'
            ? 'Carregando detalhes…'
            : controlFailureMessage(result.status, tab)}
        </p>
      )}
    </ModalDialog>
  );
}
