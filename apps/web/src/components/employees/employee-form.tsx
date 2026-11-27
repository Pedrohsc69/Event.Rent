'use client';

import { useId, type SubmitEvent } from 'react';
import { AuthInput, PasswordInput } from '@/components/auth/auth-input';
import { Button } from '@/components/ui/button';
import type {
  EmployeeFields,
  EmployeeProfileFields,
} from '@/services/employee-types';

const fields = [
  { key: 'name', label: 'Nome completo', type: 'text', autoComplete: 'name' },
  { key: 'email', label: 'E-mail', type: 'email', autoComplete: 'email' },
  {
    key: 'temporaryPassword',
    label: 'Senha temporária',
    type: 'password',
    autoComplete: 'new-password',
  },
] as const;

export function EmployeeForm({
  existing,
  busy,
  errors,
  onEditField,
  onInvalidEmail,
  onSave,
  onCancel,
}: {
  existing?: EmployeeProfileFields;
  busy: boolean;
  errors: EmployeeFields;
  onEditField: (field: keyof EmployeeFields) => void;
  onInvalidEmail: () => void;
  onSave: (values: EmployeeFields) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const visibleFields = fields.filter(
    ({ key }) => !existing || (key !== 'temporaryPassword' && key in existing),
  );

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const values: EmployeeFields = {};
    for (const { key } of visibleFields) {
      const input = event.currentTarget.elements.namedItem(
        `${id}-${key}`,
      ) as HTMLInputElement;
      if (key === 'email' && input.validity.typeMismatch) {
        onInvalidEmail();
        input.focus();
        return;
      }
      values[key] =
        key === 'temporaryPassword' ? input.value : input.value.trim();
    }
    onSave(values);
  }

  return (
    <form noValidate method="post" onSubmit={submit} className="space-y-4">
      {visibleFields.map(({ key, label, type, autoComplete }) => {
        const fieldId = `${id}-${key}`;
        const inputProps = {
          id: fieldId,
          autoComplete,
          readOnly: busy,
          'aria-invalid': Boolean(errors[key]),
          'aria-describedby': errors[key] ? `${fieldId}-error` : undefined,
          className: 'mt-1.5',
          onChange: () => onEditField(key),
        };
        return (
          <div key={key}>
            <label htmlFor={fieldId} className="block text-sm font-medium">
              {label}
            </label>
            {key === 'temporaryPassword' ? (
              <PasswordInput
                {...inputProps}
                visibilityLabel="senha temporária"
              />
            ) : (
              <AuthInput
                {...inputProps}
                type={type}
                defaultValue={existing?.[key]}
              />
            )}
            {errors[key] && (
              <p
                id={`${fieldId}-error`}
                role="alert"
                className="mt-1.5 text-sm text-red-700"
              >
                {errors[key]}
              </p>
            )}
          </div>
        );
      })}
      <div className="flex flex-wrap justify-end gap-2 pt-2">
        <Button
          type="button"
          disabled={busy}
          onClick={onCancel}
          className="border border-slate-300 bg-white text-landing-copy hover:bg-slate-100"
        >
          Cancelar
        </Button>
        <Button
          type="submit"
          disabled={busy}
          aria-busy={busy}
          className="bg-landing-blue text-white hover:bg-landing-link"
        >
          {busy ? (existing ? 'Atualizando…' : 'Salvando…') : 'Salvar'}
        </Button>
      </div>
    </form>
  );
}
