'use client';

import { useEffect, useRef, useState } from 'react';
import {
  queryEquipmentCategories,
  queryEquipmentDetails,
  submitEquipment,
} from '@/app/(workspace)/equipamentos/actions';
import { Button } from '@/components/ui/button';
import { ModalDialog } from '@/components/ui/modal-dialog';
import { StatusBadge } from '@/components/ui/record-table';
import { formatBrlCents } from '@/lib/brl';
import { formatWorkspaceDateTime } from '@/lib/calendar-date';
import type {
  EquipmentCategoriesResult,
  EquipmentChange,
  EquipmentDetailsResult,
  EquipmentFields,
  EquipmentRow,
} from '@/services/equipment-types';
import {
  equipmentAccessLost,
  equipmentFailureMessage,
  type EquipmentAccessFailure,
} from './equipment-display';
import { EquipmentForm } from './equipment-form';
import type { EquipmentAction } from './equipment-table';
import { StockPanel } from './stock-panel';

export type EquipmentSelection =
  { action: 'create' } | { action: EquipmentAction; equipment: EquipmentRow };

const titles = {
  create: 'Novo Equipamento',
  view: 'Dados do equipamento',
  edit: 'Editar equipamento',
  deactivate: 'Desativar equipamento?',
  activate: 'Reativar equipamento?',
  stock: 'Movimentações de estoque',
};

const successMessages = {
  create: 'Equipamento cadastrado com sucesso.',
  update: 'Equipamento atualizado com sucesso.',
  deactivate: 'Equipamento desativado com sucesso.',
  activate: 'Equipamento reativado com sucesso.',
};

function EquipmentDetails({
  details,
}: {
  details: Extract<EquipmentDetailsResult, { status: 'ready' }>;
}) {
  const { equipment, characteristics } = details;
  const entries = [
    ['Nome', equipment.name],
    ['Categoria', equipment.categoryName],
    ['Saldo físico', equipment.quantityTotal],
    ['Diária', formatBrlCents(equipment.dailyRateCents)],
    ['Cadastro', formatWorkspaceDateTime(details.createdAt)?.date],
    ['Última atualização', formatWorkspaceDateTime(details.updatedAt)?.date],
    ...(characteristics ? [['Características', characteristics]] : []),
  ];
  return (
    <dl className="grid gap-4 text-sm sm:grid-cols-2">
      {entries.map(([label, value]) => (
        <div key={label}>
          <dt className="font-semibold">{label}</dt>
          <dd className="mt-1 whitespace-pre-line wrap-anywhere">{value}</dd>
        </div>
      ))}
      {equipment.registrationStatus && (
        <div>
          <dt className="font-semibold">Situação cadastral</dt>
          <dd className="mt-1">
            <StatusBadge status={equipment.registrationStatus} />
          </dd>
        </div>
      )}
    </dl>
  );
}

export function EquipmentDialog({
  selection,
  canQuery,
  canSave,
  onClose,
  onSaved,
  onAccessLost,
}: {
  selection: EquipmentSelection;
  canQuery: boolean;
  canSave: boolean;
  onClose: () => void;
  onSaved: (message: string) => void;
  onAccessLost: (status: EquipmentAccessFailure) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [details, setDetails] = useState<EquipmentDetailsResult>();
  const [categoryResult, setCategoryResult] =
    useState<EquipmentCategoriesResult>();
  const [errors, setErrors] = useState<EquipmentFields>({});
  const [message, setMessage] = useState('');
  const { action } = selection;
  const id = 'equipment' in selection ? selection.equipment.id : undefined;
  const detailId = action === 'view' || action === 'edit' ? id : undefined;
  const needsCategories =
    action === 'create' ||
    (action === 'edit' &&
      details?.status === 'ready' &&
      'categoryId' in (details.editableFields ?? {}));
  const close = () => dialog.current?.close();

  useEffect(() => {
    if (!canQuery || !detailId) return;
    let current = true;
    queryEquipmentDetails(detailId).then(
      (result) => {
        if (!current) return;
        if (result.status !== 'ready' && equipmentAccessLost(result.status)) {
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

  useEffect(() => {
    if (!canQuery || !needsCategories) return;
    let current = true;
    queryEquipmentCategories().then(
      (result) => {
        if (!current) return;
        if (result.status !== 'ready' && equipmentAccessLost(result.status)) {
          dialog.current?.close();
          onAccessLost(result.status);
        } else setCategoryResult(result);
      },
      () => {
        if (current) setCategoryResult({ status: 'error' });
      },
    );
    return () => {
      current = false;
    };
  }, [canQuery, needsCategories, onAccessLost]);

  async function save(change: EquipmentChange) {
    if (!canSave || saving.current) return;
    saving.current = true;
    setBusy(true);
    setErrors({});
    setMessage('');
    try {
      const result = await submitEquipment(change);
      if (result.status === 'success') {
        onSaved(successMessages[change.operation]);
        close();
      } else if (result.status === 'invalid') {
        setErrors(result.errors);
        setMessage(result.message ?? 'Revise os campos indicados.');
      } else if (equipmentAccessLost(result.status)) {
        close();
        onAccessLost(result.status);
      } else {
        setMessage(
          result.status === 'error'
            ? 'Não foi possível salvar a alteração.'
            : equipmentFailureMessage[result.status],
        );
      }
    } catch {
      setMessage('Não foi possível salvar a alteração.');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  const categories = canQuery
    ? categoryResult
    : { status: 'unavailable' as const };
  const form = {
    categories,
    canSave,
    busy,
    serverErrors: errors,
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
          {!canSave && (
            <p className="mb-4 rounded-lg bg-slate-100 p-3 text-sm">
              {equipmentFailureMessage.unavailable}
            </p>
          )}
          <EquipmentForm
            {...form}
            onSave={({
              name,
              characteristics,
              categoryId,
              dailyRate,
              initialQuantity,
            }) => {
              if (
                name &&
                characteristics &&
                categoryId &&
                dailyRate !== undefined &&
                initialQuantity !== undefined
              )
                void save({
                  operation: 'create',
                  fields: {
                    name,
                    characteristics,
                    categoryId,
                    dailyRate,
                    initialQuantity,
                  },
                });
            }}
          />
        </>
      )}
      {detailId && !details && (
        <p role="status" className="text-sm">
          Carregando dados do equipamento…
        </p>
      )}
      {details && details.status !== 'ready' && (
        <p role="alert" className="text-sm text-red-700">
          {equipmentFailureMessage[details.status]}
        </p>
      )}
      {details?.status === 'ready' && action === 'view' && (
        <EquipmentDetails details={details} />
      )}
      {details?.status === 'ready' &&
        action === 'edit' &&
        (details.editableFields &&
        Object.keys(details.editableFields).length ? (
          <EquipmentForm
            {...form}
            existing={details.editableFields}
            onSave={(fields) =>
              void save({
                operation: 'update',
                id: details.equipment.id,
                fields,
              })
            }
          />
        ) : (
          <p className="text-sm">
            A edição está indisponível para este equipamento.
          </p>
        ))}
      {action === 'stock' && id && (
        <StockPanel
          id={id}
          busy={busy}
          onBusy={setBusy}
          onSaved={() => onSaved('Saldo físico atualizado.')}
        />
      )}
      {(action === 'deactivate' || action === 'activate') && id && (
        <>
          <p className="text-sm">
            {action === 'activate'
              ? 'Reativar o cadastro deste equipamento?'
              : 'Desativar o cadastro? O saldo físico e o histórico serão preservados.'}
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
