import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  HistoryLink,
  moment,
  RegularizationHistory,
} from '@/components/operations/operation-history';
import { OperationEditor } from '@/components/operations/operation-editor';
import {
  operationLabels,
  type OperationName,
} from '@/services/operations-types';
import { ModalDialog } from '@/components/ui/modal-dialog';
import { formatBrlCents } from '@/lib/brl';
import { formatWorkspaceDateTime } from '@/lib/calendar-date';
import type {
  MaintenanceDetails,
  MaintenanceDetailsResult,
} from '@/services/maintenance-types';
import { maintenanceFailures } from './maintenance-display';
import { MaintenanceStatusBadge } from './maintenance-table';

function MaintenanceDate({ label, value }: { label: string; value?: string }) {
  const moment = formatWorkspaceDateTime(value);
  if (!moment) return null;
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        <time dateTime={value}>
          {moment.date}
          {moment.time && ` ${moment.time}`}
        </time>
      </dd>
    </div>
  );
}

function MaintenanceFacts({ details }: { details: MaintenanceDetails }) {
  const row = details.operational;
  const {
    record,
    incident,
    reservationNumber,
    returnNumber,
    availabilityLabel,
    completedAt,
    costs,
    notes,
    problem,
  } = details;
  return (
    <div className="space-y-5 text-sm">
      <MaintenanceStatusBadge situation={record.situation} />
      <dl className="grid gap-3 sm:grid-cols-2 [&_dt]:font-semibold">
        <div>
          <dt>Equipamento</dt>
          <dd className="wrap-anywhere">{record.equipment.name}</dd>
          {record.equipment.assetReference && (
            <dd>Código {record.equipment.assetReference}</dd>
          )}
          {record.equipment.categoryName && (
            <dd>{record.equipment.categoryName}</dd>
          )}
        </div>
        <MaintenanceDate label="Data de registro" value={record.registeredAt} />
        <MaintenanceDate label="Data de conclusão" value={completedAt} />
        <div>
          <dt>Registrado por</dt>
          <dd>{row.registeredBy}</dd>
        </div>
        <div>
          <dt>Unidades encaminhadas</dt>
          <dd>{row.quantity}</dd>
        </div>
        {row.completedAt && (
          <>
            <div>
              <dt>Concluída por</dt>
              <dd>{row.completedBy}</dd>
            </div>
            <div>
              <dt>Unidades recuperadas</dt>
              <dd>{row.recovered}</dd>
            </div>
            <div>
              <dt>Irrecuperáveis pendentes</dt>
              <dd>{row.pending}</dd>
            </div>
            <div>
              <dt>Unidades baixadas</dt>
              <dd>{row.writtenOff}</dd>
            </div>
            {row.releasedAt && (
              <div>
                <dt>Liberação efetiva</dt>
                <dd>{moment(row.releasedAt)}</dd>
              </div>
            )}
          </>
        )}
        {availabilityLabel && (
          <div>
            <dt>Disponibilidade operacional</dt>
            <dd>{availabilityLabel}</dd>
          </div>
        )}
        {reservationNumber && (
          <div>
            <dt>Reserva relacionada</dt>
            <dd>
              <HistoryLink href={'/reservas?reserva=' + row.reservationId}>
                {reservationNumber}
              </HistoryLink>
            </dd>
          </div>
        )}
        {returnNumber && (
          <div>
            <dt>Devolução relacionada</dt>
            <dd>{returnNumber}</dd>
          </div>
        )}
      </dl>
      {problem && (
        <div>
          <h3 className="font-semibold">Descrição do problema</h3>
          <p className="mt-1 wrap-anywhere whitespace-pre-wrap">{problem}</p>
        </div>
      )}
      {incident && (
        <section aria-label="Ocorrência relacionada">
          <h3 className="font-semibold">Ocorrência relacionada</h3>
          <dl className="mt-2 space-y-2">
            <div>
              <dt className="font-medium">Identificação</dt>
              <dd>
                <HistoryLink
                  href={'/ocorrencias-cobrancas?ocorrencia=' + row.incidentId}
                >
                  {incident.number}
                </HistoryLink>
              </dd>
            </div>
            {incident.damageType && (
              <div>
                <dt className="font-medium">Tipo de avaria</dt>
                <dd>{incident.damageType}</dd>
              </div>
            )}
            {incident.description && (
              <div>
                <dt className="font-medium">Descrição da avaria</dt>
                <dd className="wrap-anywhere whitespace-pre-wrap">
                  {incident.description}
                </dd>
              </div>
            )}
            {incident.cost && (
              <div>
                <dt className="font-medium">
                  {incident.cost.label} na ocorrência
                </dt>
                <dd>{formatBrlCents(incident.cost.amountCents)}</dd>
              </div>
            )}
          </dl>
        </section>
      )}
      {costs && costs.length > 0 && (
        <section aria-label="Custos da manutenção">
          <h3 className="font-semibold">Custos da manutenção</h3>
          <dl className="mt-1 grid gap-2 sm:grid-cols-2">
            {costs.map(({ label, amountCents }) => (
              <div key={label}>
                <dt className="font-medium">{label}</dt>
                <dd>{formatBrlCents(amountCents)}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {notes && (
        <div>
          <h3 className="font-semibold">Observações</h3>
          <p className="mt-1 wrap-anywhere whitespace-pre-wrap">{notes}</p>
        </div>
      )}
      <RegularizationHistory records={row.regularizations} />
    </div>
  );
}

export function MaintenanceDetailsDialog({
  number,
  result,
  onClose,
  onChanged,
}: {
  number: string;
  result: MaintenanceDetailsResult | { status: 'loading' };
  onClose: () => void;
  onChanged: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [operation, setOperation] = useState<OperationName>();
  const row =
    result.status === 'ready' ? result.details.operational : undefined;
  const operations: [OperationName, boolean][] = row
    ? [
        ['maintenance-edit', row.permissions.edit],
        ['maintenance-complete', row.permissions.complete],
        ['maintenance-write-off', row.permissions.writeOff],
      ]
    : [];
  const refresh = () => {
    setOperation(undefined);
    onChanged();
  };
  const displayedNumber =
    result.status === 'ready' ? result.details.record.number : number;
  return (
    <ModalDialog
      dialogRef={dialogRef}
      title={`Manutenção ${displayedNumber}`}
      busy={busy}
      onClose={onClose}
    >
      {result.status === 'ready' ? (
        <>
          <MaintenanceFacts details={result.details} />
          {operation && row ? (
            <OperationEditor
              key={operation}
              config={{
                id: row.id,
                name: operation,
                equipment: { id: row.equipment.id, name: row.equipment.nome },
                original:
                  operation === 'maintenance-write-off'
                    ? (row.unrecoverable ?? 0)
                    : row.quantity,
                pending:
                  operation === 'maintenance-write-off'
                    ? row.pending
                    : undefined,
                stock: row.equipment.quantidadeTotal,
                affectedReservations: row.affectedReservations,
                initialDescription: row.description,
                initialNotes: row.notes ?? undefined,
              }}
              onBusy={setBusy}
              onSaved={refresh}
              onReview={refresh}
              onClose={() => setOperation(undefined)}
            />
          ) : (
            <div className="mt-4 flex flex-wrap gap-2">
              {operations
                .filter(([, allowed]) => allowed)
                .map(([name]) => (
                  <Button
                    type="button"
                    key={name}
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
            ? 'Carregando os detalhes da manutenção…'
            : result.status === 'error'
              ? 'Não foi possível carregar os detalhes da manutenção.'
              : maintenanceFailures[result.status]}
        </p>
      )}
    </ModalDialog>
  );
}
