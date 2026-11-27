'use client';

import { useEffect, useRef, useState } from 'react';
import {
  queryEvent,
  queryEventClients,
  submitEvent,
} from '@/app/(workspace)/eventos/actions';
import { Button } from '@/components/ui/button';
import { ModalDialog } from '@/components/ui/modal-dialog';
import { StatusBadge } from '@/components/ui/record-table';
import type {
  EventChange,
  EventClientsResult,
  EventDetailsResult,
  EventErrors,
  EventFields,
  EventRow,
} from '@/services/event-types';
import {
  eventAccessLost,
  eventFailureMessage,
  type EventAccessFailure,
} from './event-display';
import { EventForm, eventDraftFields } from './event-form';
import { EventDates, type EventAction } from './events-table';

export type EventSelection =
  { action: 'create' } | { action: EventAction; event: EventRow };

const titles = {
  create: 'Novo Evento',
  view: 'Dados do evento',
  edit: 'Editar evento',
  deactivate: 'Desativar evento?',
  activate: 'Reativar evento?',
};
const success = {
  create: 'Evento cadastrado com sucesso.',
  update: 'Evento atualizado com sucesso.',
  deactivate: 'Evento desativado com sucesso.',
  activate: 'Evento reativado com sucesso.',
};

function EventDetails({
  details,
}: {
  details: Extract<EventDetailsResult, { status: 'ready' }>;
}) {
  const { event, description } = details;
  return (
    <dl className="space-y-4 text-sm">
      <div>
        <dt className="font-semibold">Nome</dt>
        <dd className="mt-1 wrap-anywhere">{event.name}</dd>
      </div>
      <div>
        <dt className="font-semibold">Cliente</dt>
        <dd className="mt-1 wrap-anywhere">{event.client.name}</dd>
      </div>
      {event.location && (
        <div>
          <dt className="font-semibold">Local de realização</dt>
          <dd className="mt-1 wrap-anywhere">{event.location}</dd>
        </div>
      )}
      {(event.startAt || event.endAt) && (
        <div>
          <dt className="font-semibold">Período em São Paulo</dt>
          <dd className="mt-1">
            <EventDates startAt={event.startAt} endAt={event.endAt} />
          </dd>
        </div>
      )}
      {description && (
        <div>
          <dt className="font-semibold">Descrição</dt>
          <dd className="mt-1 whitespace-pre-line wrap-anywhere">
            {description}
          </dd>
        </div>
      )}
      <div>
        <dt className="font-semibold">Situação</dt>
        <dd className="mt-1">
          <StatusBadge status={event.status} />
        </dd>
      </div>
    </dl>
  );
}

export function EventDialog({
  selection,
  canQuery,
  canSave,
  onClose,
  onSaved,
  onAccessLost,
}: {
  selection: EventSelection;
  canQuery: boolean;
  canSave: boolean;
  onClose: () => void;
  onSaved: (message: string) => void;
  onAccessLost: (status: EventAccessFailure) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [details, setDetails] = useState<EventDetailsResult>();
  const [clients, setClients] = useState<EventClientsResult>();
  const [errors, setErrors] = useState<EventErrors>({});
  const [message, setMessage] = useState('');
  const { action } = selection;
  const id = 'event' in selection ? selection.event.id : undefined;
  const detailId = action === 'view' || action === 'edit' ? id : undefined;
  const close = () => dialog.current?.close();

  useEffect(() => {
    if (!canQuery || action !== 'create') return;
    let current = true;
    queryEventClients().then(
      (result) => {
        if (!current) return;
        if (eventAccessLost(result.status)) {
          dialog.current?.close();
          onAccessLost(result.status);
        } else setClients(result);
      },
      () => {
        if (current) setClients({ status: 'error' });
      },
    );
    return () => {
      current = false;
    };
  }, [action, canQuery, onAccessLost]);

  useEffect(() => {
    if (!canQuery || !detailId) return;
    let current = true;
    queryEvent(detailId).then(
      (result) => {
        if (!current) return;
        if (eventAccessLost(result.status)) {
          dialog.current?.close();
          onAccessLost(result.status);
        } else setDetails(result);
      },
      () => {
        if (current) setDetails({ status: 'error' });
      },
    );
    return () => {
      current = false;
    };
  }, [canQuery, detailId, onAccessLost]);

  async function save(change: EventChange) {
    if (saving.current) return;
    if (!canSave) {
      setMessage(eventFailureMessage.unavailable);
      return;
    }
    saving.current = true;
    setBusy(true);
    setErrors({});
    setMessage('');
    try {
      const result = await submitEvent(change);
      if (result.status === 'success') {
        onSaved(success[change.operation]);
        close();
      } else if (result.status === 'invalid') {
        setErrors(result.errors);
        setMessage(result.message ?? 'Revise os campos indicados.');
      } else if (eventAccessLost(result.status)) {
        close();
        onAccessLost(result.status);
      } else {
        setMessage(
          result.status === 'error'
            ? 'Não foi possível salvar a alteração.'
            : eventFailureMessage[result.status],
        );
      }
    } catch {
      setMessage('Não foi possível salvar a alteração.');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  const form = {
    busy,
    serverErrors: errors,
    clearServerError: (field: keyof EventFields) =>
      setErrors((current) => ({ ...current, [field]: undefined })),
    onCancel: close,
  };

  return (
    <ModalDialog
      dialogRef={dialog}
      title={titles[action]}
      busy={busy}
      onClose={onClose}
    >
      {action === 'create' && (
        <>
          {!canSave && !message && (
            <p className="mb-4 rounded-lg bg-slate-100 p-3 text-sm">
              {eventFailureMessage.unavailable}
            </p>
          )}
          <EventForm
            {...form}
            allowedFields={eventDraftFields}
            clients={
              clients ?? { status: canQuery ? 'loading' : 'unavailable' }
            }
            onSave={(fields) => void save({ operation: 'create', fields })}
          />
        </>
      )}
      {detailId && !details && (
        <p role="status" className="text-sm">
          Carregando dados do evento…
        </p>
      )}
      {details && details.status !== 'ready' && (
        <p role="alert" className="text-sm text-red-700">
          {eventFailureMessage[details.status]}
        </p>
      )}
      {action === 'view' && details?.status === 'ready' && (
        <EventDetails details={details} />
      )}
      {action === 'edit' &&
        details?.status === 'ready' &&
        (details.editableFields &&
        Object.keys(details.editableFields).length ? (
          <EventForm
            {...form}
            allowedFields={
              Object.keys(details.editableFields) as (keyof EventFields)[]
            }
            existing={details.editableFields}
            originalPeriod={details.event}
            clientName={details.event.client.name}
            onSave={(fields) =>
              void save({ operation: 'update', id: details.event.id, fields })
            }
          />
        ) : (
          <p className="text-sm">
            A edição está indisponível para este evento.
          </p>
        ))}
      {(action === 'deactivate' || action === 'activate') && id && (
        <>
          <p className="text-sm">
            {action === 'activate'
              ? 'Reativar este evento?'
              : 'Desativar este evento? Os dados serão preservados.'}
          </p>
          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              disabled={busy}
              onClick={close}
              className="border border-slate-300 bg-white text-landing-copy hover:bg-slate-100"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={!canSave || busy}
              aria-busy={busy}
              onClick={() => void save({ operation: action, id })}
              className={
                action === 'activate'
                  ? 'bg-landing-blue text-white hover:bg-landing-link'
                  : 'bg-red-700 text-white hover:bg-red-800'
              }
            >
              {busy
                ? 'Atualizando…'
                : action === 'activate'
                  ? 'Confirmar reativação'
                  : 'Confirmar desativação'}
            </Button>
          </div>
        </>
      )}
      {message && (
        <p
          role="alert"
          className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800"
        >
          {message}
        </p>
      )}
    </ModalDialog>
  );
}
