'use client';

import { useEffect, useRef, useState } from 'react';
import { queryClient, submitClient } from '@/app/(workspace)/clientes/actions';
import { Button } from '@/components/ui/button';
import { ModalDialog } from '@/components/ui/modal-dialog';
import { StatusBadge, type RecordAction } from '@/components/ui/record-table';
import type {
  ClientDetailsResult,
  ClientFields,
  ClientMutation,
  ClientRow,
} from '@/services/client-types';
import {
  clientDocumentLabel,
  clientFailureMessage,
  clientKindLabel,
  clientLocation,
  formatClientPhone,
} from './client-display';
import { ClientForm } from './client-form';

export type ClientSelection =
  { action: 'create' } | { action: RecordAction; client: ClientRow };

const titles = {
  create: 'Novo Cliente',
  view: 'Dados do cliente',
  edit: 'Editar cliente',
  activate: 'Ativar cliente?',
  deactivate: 'Desativar cliente?',
};

const successMessage = {
  create: 'Cliente cadastrado com sucesso.',
  update: 'Cliente atualizado com sucesso.',
  activate: 'Cliente ativado com sucesso.',
  deactivate: 'Cliente desativado com sucesso.',
};

function ClientDetails({ client }: { client: ClientRow }) {
  const entries = [
    ['Nome / Razão Social', client.name],
    ['Tipo de pessoa', clientKindLabel[client.kind]],
    ['Documento', clientDocumentLabel(client)],
    ['Telefone', client.phone && formatClientPhone(client.phone)],
    ['E-mail', client.email],
    ['Localização', clientLocation(client)],
  ];
  return (
    <dl className="grid gap-4 text-sm sm:grid-cols-2">
      {entries.map(([label, value]) => (
        <div key={label}>
          <dt className="font-semibold">{label}</dt>
          <dd className="mt-1 wrap-anywhere">{value || '—'}</dd>
        </div>
      ))}
      <div>
        <dt className="font-semibold">Situação</dt>
        <dd className="mt-1">
          <StatusBadge status={client.status} />
        </dd>
      </div>
    </dl>
  );
}

export function ClientDialog({
  selection,
  available,
  onClose,
  onSaved,
}: {
  selection: ClientSelection;
  available: boolean;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [details, setDetails] = useState<ClientDetailsResult>();
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<ClientFields>({});
  const { action } = selection;
  const selectedId = 'client' in selection ? selection.client.id : undefined;
  const detailId =
    action === 'view' || action === 'edit' ? selectedId : undefined;
  const close = () => dialog.current?.close();

  useEffect(() => {
    if (!detailId) return;
    let current = true;
    queryClient(detailId).then(
      (response) => {
        if (current) setDetails(response);
      },
      () => {
        if (current) setDetails({ status: 'error' });
      },
    );
    return () => {
      current = false;
    };
  }, [detailId]);

  async function save(change: ClientMutation) {
    if (saving.current) return;
    setErrors({});
    if (!available) {
      setMessage(clientFailureMessage.unavailable);
      return;
    }
    saving.current = true;
    setBusy(true);
    setMessage('');
    try {
      const response = await submitClient(change);
      if (response.status === 'success') {
        onSaved(successMessage[change.operation]);
        close();
      } else if (response.status === 'invalid') {
        setErrors(response.errors);
        setMessage(response.message ?? 'Revise os campos indicados.');
      } else {
        setMessage(
          response.status === 'error'
            ? 'Não foi possível salvar a alteração.'
            : clientFailureMessage[response.status],
        );
      }
    } catch {
      setMessage('Não foi possível salvar a alteração.');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  const formCallbacks = {
    busy,
    serverErrors: errors,
    onEditField: (field: keyof ClientFields) =>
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
          {!available && !message && (
            <p className="mb-4 rounded-lg bg-slate-100 p-3 text-sm">
              {clientFailureMessage.unavailable}
            </p>
          )}
          <ClientForm
            {...formCallbacks}
            onSave={(kind, fields) =>
              void save({ operation: 'create', kind, fields })
            }
          />
        </>
      )}
      {detailId && !details && (
        <p role="status" className="text-sm">
          Carregando dados do cliente…
        </p>
      )}
      {details && details.status !== 'ready' && (
        <p role="alert" className="text-sm text-red-700">
          {clientFailureMessage[details.status]}
        </p>
      )}
      {details?.status === 'ready' && action === 'view' && (
        <ClientDetails client={details.client} />
      )}
      {details?.status === 'ready' &&
        action === 'edit' &&
        (details.editableFields ? (
          <ClientForm
            {...formCallbacks}
            existing={{
              kind: details.client.kind,
              fields: details.editableFields,
            }}
            onSave={(_, fields) =>
              void save({ operation: 'update', id: details.client.id, fields })
            }
          />
        ) : (
          <p className="text-sm">
            A edição está indisponível para este cliente.
          </p>
        ))}
      {(action === 'activate' || action === 'deactivate') && selectedId && (
        <>
          <p className="text-sm">
            Tem certeza de que deseja{' '}
            {action === 'deactivate' ? 'desativar' : 'ativar'}{' '}
            <strong>{selection.client.name}</strong>?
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
              disabled={busy}
              aria-busy={busy}
              onClick={() => void save({ operation: action, id: selectedId })}
              className={
                action === 'deactivate'
                  ? 'bg-red-700 text-white hover:bg-red-800'
                  : 'bg-landing-blue text-white hover:bg-landing-link'
              }
            >
              {busy
                ? 'Atualizando…'
                : action === 'deactivate'
                  ? 'Confirmar desativação'
                  : 'Confirmar ativação'}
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
