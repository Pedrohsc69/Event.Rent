'use client';

import { useId, useState, type SubmitEvent } from 'react';
import { AuthInput } from '@/components/auth/auth-input';
import { Button } from '@/components/ui/button';
import { formatCnpj, isValidCnpj, normalizeCnpj } from '@/lib/cnpj';
import { formatCpf, isValidCpf, normalizeCpf } from '@/lib/cpf';
import type {
  ClientField,
  ClientFields,
  ClientKind,
} from '@/services/client-types';
import { clientKindLabel, formatClientPhone } from './client-display';

const draftFields: Record<ClientField, string> = {
  name: '',
  document: '',
  email: '',
  phone: '',
};

export function ClientForm({
  existing,
  busy,
  serverErrors,
  onEditField,
  onSave,
  onCancel,
}: {
  existing?: { kind: ClientKind; fields: ClientFields };
  busy: boolean;
  serverErrors: ClientFields;
  onEditField: (field: ClientField) => void;
  onSave: (kind: ClientKind, fields: ClientFields) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const [kind, setKind] = useState<ClientKind>(existing?.kind ?? 'individual');
  const [errors, setErrors] = useState<ClientFields>({});
  const fields = existing?.fields ?? draftFields;
  const isCompany = kind === 'company';
  const documentType = isCompany ? 'CNPJ' : 'CPF';
  const labels: Record<ClientField, string> = {
    name: isCompany ? 'Razão social' : 'Nome completo',
    document: documentType,
    email: 'E-mail',
    phone: 'Telefone',
  };
  const documentFormat = (value: string) =>
    isCompany && /^[A-Z0-9./\s-]+$/i.test(value)
      ? formatCnpj(value)
      : isCompany
        ? value
        : formatCpf(value);

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const controls = event.currentTarget.elements;
    const values: ClientFields = {};
    const nextErrors: ClientFields = {};
    let firstError: HTMLInputElement | undefined;

    for (const field of Object.keys(fields) as ClientField[]) {
      const input = controls.namedItem(`${id}-${field}`) as HTMLInputElement;
      const value = input.value.trim();
      values[field] = value;
      if (field === 'name' && !value) {
        nextErrors.name = isCompany
          ? 'Informe a razão social.'
          : 'Informe o nome completo.';
      }
      if (field === 'document' && !value) {
        nextErrors.document = `Informe o ${documentType}.`;
      }
      if (field === 'email' && input.validity.typeMismatch) {
        nextErrors.email = 'Informe um endereço de e-mail válido.';
      }
      if (field === 'document' && value) {
        const normalized = isCompany
          ? normalizeCnpj(value)
          : normalizeCpf(value);
        const valid = isCompany
          ? /^[A-Z0-9./\s-]+$/i.test(value) && isValidCnpj(normalized)
          : isValidCpf(normalized);
        if (!valid) nextErrors.document = `Informe um ${documentType} válido.`;
        values.document = normalized;
      }
      if (nextErrors[field]) firstError ??= input;
    }

    setErrors(nextErrors);
    if (firstError) firstError.focus();
    else onSave(kind, values);
  }

  return (
    <form
      method="post"
      noValidate
      onSubmit={handleSubmit}
      className="space-y-4"
    >
      <label className="block text-sm font-medium">
        Tipo de pessoa
        <select
          value={kind}
          disabled={Boolean(existing) || busy}
          onChange={(event) => {
            setKind(event.currentTarget.value as ClientKind);
            setErrors((current) => ({
              ...current,
              name: undefined,
              document: undefined,
            }));
          }}
          className="mt-1.5 block h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus-visible:outline-2 focus-visible:outline-landing-blue disabled:bg-slate-50"
        >
          <option value="individual">{clientKindLabel.individual}</option>
          <option value="company">{clientKindLabel.company}</option>
        </select>
      </label>
      {(Object.keys(fields) as ClientField[]).map((field) => {
        const controlId = `${id}-${field}`;
        const error = errors[field] ?? serverErrors[field];
        const mask =
          field === 'document'
            ? documentFormat
            : field === 'phone'
              ? formatClientPhone
              : undefined;
        return (
          <div
            key={
              field === 'name' || field === 'document'
                ? `${kind}-${field}`
                : field
            }
          >
            <label htmlFor={controlId} className="block text-sm font-medium">
              {labels[field]}
            </label>
            <AuthInput
              id={controlId}
              type={
                field === 'email' ? 'email' : field === 'phone' ? 'tel' : 'text'
              }
              inputMode={
                field === 'document' && !isCompany ? 'numeric' : undefined
              }
              autoComplete={
                field === 'email' ? 'email' : field === 'phone' ? 'tel' : 'off'
              }
              defaultValue={mask?.(fields[field] ?? '') ?? fields[field]}
              placeholder={
                field === 'document'
                  ? isCompany
                    ? '00.000.000/0001-00'
                    : '000.000.000-00'
                  : undefined
              }
              readOnly={busy}
              required={field === 'name' || field === 'document'}
              maxLength={
                { name: 150, document: 32, email: 254, phone: 32 }[field]
              }
              aria-invalid={Boolean(error)}
              aria-describedby={error ? `${controlId}-error` : undefined}
              className="mt-1.5"
              onBlur={
                mask
                  ? (event) => {
                      event.currentTarget.value = mask(
                        event.currentTarget.value,
                      );
                    }
                  : undefined
              }
              onChange={() => {
                setErrors((current) => ({ ...current, [field]: undefined }));
                onEditField(field);
              }}
            />
            {error && (
              <p
                id={`${controlId}-error`}
                role="alert"
                className="mt-1.5 text-sm text-red-700"
              >
                {error}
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
