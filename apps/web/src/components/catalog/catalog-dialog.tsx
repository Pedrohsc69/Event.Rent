'use client';

import { useEffect, useRef, useState } from 'react';
import {
  queryCatalogDetails,
  queryKitEquipment,
  submitCatalog,
} from '@/app/(workspace)/categorias-kits/actions';
import { Button } from '@/components/ui/button';
import { ModalDialog } from '@/components/ui/modal-dialog';
import { StatusBadge } from '@/components/ui/record-table';
import { formatBrlCents } from '@/lib/brl';
import type {
  CatalogChange,
  CatalogDetailsResult,
  CatalogErrors,
  CatalogKind,
  CatalogRow,
  KitEquipmentResult,
} from '@/services/catalog-types';
import {
  catalogAccessLost,
  catalogFailureMessage,
  catalogLabels,
  type CatalogAccessFailure,
} from './catalog-display';
import { CatalogForm } from './catalog-form';
import type { CatalogAction } from './catalog-table';

export type CatalogSelection = { kind: CatalogKind } & (
  { action: 'create' } | { action: CatalogAction; record: CatalogRow }
);
const number = new Intl.NumberFormat('pt-BR');

function CatalogDetails({
  kind,
  details,
}: {
  kind: CatalogKind;
  details: Extract<CatalogDetailsResult, { status: 'ready' }>;
}) {
  return (
    <div className="space-y-5">
      <dl className="grid gap-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="font-semibold">Nome</dt>
          <dd className="mt-1 wrap-anywhere">{details.record.name}</dd>
        </div>
        <div>
          <dt className="font-semibold">Situação</dt>
          <dd className="mt-1">
            <StatusBadge status={details.record.status} />
          </dd>
        </div>
        {details.record.description && (
          <div className="sm:col-span-2">
            <dt className="font-semibold">Descrição</dt>
            <dd className="mt-1 whitespace-pre-line wrap-anywhere">
              {details.record.description}
            </dd>
          </div>
        )}
        {kind === 'kits' && (
          <div>
            <dt className="font-semibold">Diária do kit</dt>
            <dd className="mt-1">
              {formatBrlCents(details.record.dailyRateCents)}
            </dd>
          </div>
        )}
        {kind === 'categories' && details.equipmentCount !== undefined && (
          <div>
            <dt className="font-semibold">Equipamentos associados</dt>
            <dd className="mt-1">{number.format(details.equipmentCount)}</dd>
          </div>
        )}
      </dl>
      {kind === 'kits' && details.composition && (
        <div>
          <h3 className="text-sm font-semibold">Composição do kit</h3>
          {details.composition.length ? (
            <ul className="mt-2 divide-y divide-landing-border text-sm">
              {details.composition.map(
                ({ equipmentId, name, active, quantity }) => (
                  <li
                    key={equipmentId}
                    className="flex items-start justify-between gap-3 py-2"
                  >
                    <span className="wrap-anywhere">
                      {name}
                      {!active && (
                        <span className="block text-xs text-landing-muted">
                          Inativo
                        </span>
                      )}
                    </span>
                    <span className="shrink-0">
                      {number.format(quantity)} un.
                    </span>
                  </li>
                ),
              )}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-landing-muted">
              Nenhum equipamento associado.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function CatalogDialog({
  selection,
  canQuery,
  canSave,
  hasDescriptionField,
  onClose,
  onSaved,
  onAccessLost,
}: {
  selection: CatalogSelection;
  canQuery: boolean;
  canSave: boolean;
  hasDescriptionField: boolean;
  onClose: () => void;
  onSaved: (message: string, kind: CatalogKind) => void;
  onAccessLost: (status: CatalogAccessFailure) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [details, setDetails] = useState<CatalogDetailsResult>();
  const [equipment, setEquipment] = useState<KitEquipmentResult>();
  const [errors, setErrors] = useState<CatalogErrors>({});
  const [message, setMessage] = useState('');
  const { kind, action } = selection;
  const labels = catalogLabels[kind];
  const id = 'record' in selection ? selection.record.id : undefined;
  const detailId = action === 'view' || action === 'edit' ? id : undefined;
  const needsEquipment =
    kind === 'kits' &&
    (action === 'create' ||
      (action === 'edit' &&
        details?.status === 'ready' &&
        details.editableFields?.items !== undefined));
  const titles = {
    create: labels.create,
    view: `Detalhes — ${labels.tab}`,
    edit: `Editar ${labels.item}`,
    deactivate: `Desativar ${labels.item}?`,
    activate: `Reativar ${labels.item}?`,
  };
  const success = {
    create: labels.created,
    update: labels.updated,
    deactivate: labels.deactivated,
    activate:
      kind === 'kits'
        ? 'Kit reativado com sucesso.'
        : 'Categoria reativada com sucesso.',
  };
  const close = () => dialog.current?.close();

  useEffect(() => {
    if (!canQuery || !detailId) return;
    let current = true;
    queryCatalogDetails(kind, detailId).then(
      (result) => {
        if (!current) return;
        if (catalogAccessLost(result.status)) {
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
  }, [canQuery, detailId, kind, onAccessLost]);

  useEffect(() => {
    if (!canQuery || !needsEquipment) return;
    let current = true;
    queryKitEquipment().then(
      (result) => {
        if (!current) return;
        if (catalogAccessLost(result.status)) {
          dialog.current?.close();
          onAccessLost(result.status);
        } else setEquipment(result);
      },
      () => {
        if (current) setEquipment({ status: 'error' });
      },
    );
    return () => {
      current = false;
    };
  }, [canQuery, needsEquipment, onAccessLost]);

  async function save(change: CatalogChange) {
    if (saving.current) return;
    if (!canSave) {
      setMessage(catalogFailureMessage.unavailable);
      return;
    }
    saving.current = true;
    setBusy(true);
    setErrors({});
    setMessage('');
    try {
      const result = await submitCatalog(change);
      if (result.status === 'success') {
        onSaved(success[change.operation], kind);
        close();
      } else if (result.status === 'invalid') {
        setErrors(result.errors);
        setMessage(result.message ?? 'Revise os campos indicados.');
      } else if (catalogAccessLost(result.status)) {
        close();
        onAccessLost(result.status);
      } else {
        setMessage(
          result.status === 'error'
            ? 'Não foi possível salvar a alteração.'
            : catalogFailureMessage[result.status],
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
    kind,
    equipment: canQuery ? equipment : { status: 'unavailable' as const },
    busy,
    hasDescriptionField,
    canSave:
      canSave || (action === 'create' && kind === 'categories' && !canQuery),
    serverErrors: errors,
    clearServerError: (field: keyof CatalogErrors) =>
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
              {catalogFailureMessage.unavailable}
            </p>
          )}
          <CatalogForm
            {...form}
            onSave={(fields) =>
              void save({ kind, operation: 'create', fields })
            }
          />
        </>
      )}
      {detailId && !details && (
        <p role="status" className="text-sm">
          Carregando dados…
        </p>
      )}
      {details && details.status !== 'ready' && (
        <p role="alert" className="text-sm text-red-700">
          {catalogFailureMessage[details.status]}
        </p>
      )}
      {action === 'view' && details?.status === 'ready' && (
        <CatalogDetails kind={kind} details={details} />
      )}
      {action === 'edit' &&
        details?.status === 'ready' &&
        (details.editableFields &&
        Object.keys(details.editableFields).length ? (
          <CatalogForm
            {...form}
            existing={details.editableFields}
            onSave={(fields) =>
              void save({
                kind,
                operation: 'update',
                id: details.record.id,
                fields,
              })
            }
          />
        ) : (
          <p className="text-sm">
            A edição está indisponível para este registro.
          </p>
        ))}
      {(action === 'deactivate' || action === 'activate') && id && (
        <>
          <p className="text-sm">
            {action === 'activate'
              ? `Reativar o cadastro de ${labels.item}?`
              : labels.confirmation}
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
              onClick={() => void save({ kind, operation: action, id })}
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
