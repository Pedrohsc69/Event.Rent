'use client';

import { useEffect, useRef, useState } from 'react';
import {
  queryEmployee,
  submitEmployee,
} from '@/app/(workspace)/funcionarios/actions';
import { Button } from '@/components/ui/button';
import { ModalDialog } from '@/components/ui/modal-dialog';
import { StatusBadge, type RecordAction } from '@/components/ui/record-table';
import type {
  EmployeeChange,
  EmployeeDetailsResult,
  EmployeeFailure,
  EmployeeFields,
  EmployeeRow,
} from '@/services/employee-types';
import { EmployeeForm } from './employee-form';
import {
  employeeAccessLost,
  employeeFailureMessage,
} from './employee-messages';

export type EmployeeSelection =
  { action: 'create' } | { action: RecordAction; employee: EmployeeRow };

const titles = {
  create: 'Novo Funcionário',
  view: 'Dados do funcionário',
  edit: 'Editar funcionário',
  activate: 'Ativar funcionário?',
  deactivate: 'Desativar funcionário?',
};

const successMessages = {
  create: 'Funcionário cadastrado com sucesso.',
  update: 'Funcionário atualizado com sucesso.',
  activate: 'Funcionário ativado com sucesso.',
  deactivate: 'Funcionário desativado com sucesso.',
};

function EmployeeDetails({ employee }: { employee: EmployeeRow }) {
  return (
    <dl className="grid gap-4 text-sm sm:grid-cols-2">
      <div>
        <dt className="font-semibold">Nome</dt>
        <dd className="mt-1 wrap-anywhere">{employee.name}</dd>
      </div>
      <div>
        <dt className="font-semibold">E-mail</dt>
        <dd className="mt-1 wrap-anywhere">{employee.email}</dd>
      </div>
      <div>
        <dt className="font-semibold">Perfil</dt>
        <dd className="mt-1">Funcionário</dd>
      </div>
      <div>
        <dt className="font-semibold">Situação</dt>
        <dd className="mt-1">
          <StatusBadge status={employee.status} />
        </dd>
      </div>
    </dl>
  );
}

export function EmployeeDialog({
  selection,
  onClose,
  onSaved,
  onAccessLost,
}: {
  selection: EmployeeSelection;
  onClose: () => void;
  onSaved: (message: string) => void;
  onAccessLost: (status: EmployeeFailure['status']) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [details, setDetails] = useState<EmployeeDetailsResult>();
  const [errors, setErrors] = useState<EmployeeFields>({});
  const [message, setMessage] = useState('');
  const { action } = selection;
  const id = 'employee' in selection ? selection.employee.id : undefined;
  const detailId = action === 'view' || action === 'edit' ? id : undefined;
  const close = () => dialog.current?.close();

  useEffect(() => {
    if (!detailId) return;
    let current = true;
    queryEmployee(detailId).then(
      (result) => {
        if (!current) return;
        if (result.status !== 'ready' && employeeAccessLost(result.status)) {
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
  }, [detailId, onAccessLost]);

  async function save(change: EmployeeChange) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setMessage('');
    setErrors({});
    try {
      const result = await submitEmployee(change);
      if (result.status === 'success') {
        onSaved(successMessages[change.operation]);
        close();
      } else if (result.status === 'invalid') {
        setErrors(result.errors);
        setMessage(result.message ?? 'Revise os campos indicados.');
      } else if (employeeAccessLost(result.status)) {
        close();
        onAccessLost(result.status);
      } else {
        setMessage(
          result.status === 'error'
            ? 'Não foi possível salvar a alteração.'
            : employeeFailureMessage[result.status],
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
    errors,
    onEditField: (field: keyof EmployeeFields) =>
      setErrors((current) => ({ ...current, [field]: undefined })),
    onInvalidEmail: () =>
      setErrors((current) => ({
        ...current,
        email: 'Informe um endereço de e-mail válido.',
      })),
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
        <EmployeeForm
          {...form}
          onSave={(fields) => void save({ operation: 'create', fields })}
        />
      )}
      {detailId && !details && (
        <p role="status" className="text-sm">
          Carregando dados do funcionário…
        </p>
      )}
      {details && details.status !== 'ready' && (
        <p role="alert" className="text-sm text-red-700">
          {employeeFailureMessage[details.status]}
        </p>
      )}
      {details?.status === 'ready' && action === 'view' && (
        <EmployeeDetails employee={details.employee} />
      )}
      {details?.status === 'ready' &&
        action === 'edit' &&
        (details.editableFields &&
        Object.keys(details.editableFields).length ? (
          <EmployeeForm
            {...form}
            existing={details.editableFields}
            onSave={(fields) =>
              void save({
                operation: 'update',
                id: details.employee.id,
                fields,
              })
            }
          />
        ) : (
          <p className="text-sm">
            A edição está indisponível para este funcionário.
          </p>
        ))}
      {(action === 'deactivate' || action === 'activate') && id && (
        <>
          <p className="text-sm">
            {action === 'deactivate' ? (
              'O funcionário não poderá realizar novos acessos ao sistema enquanto sua conta estiver desativada.'
            ) : (
              <>
                Deseja reativar a conta de{' '}
                <strong>{selection.employee.name}</strong>?
              </>
            )}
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
              onClick={() => void save({ operation: action, id })}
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
