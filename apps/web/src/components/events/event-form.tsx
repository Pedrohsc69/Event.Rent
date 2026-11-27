'use client';

import { useId, useState, type SubmitEvent } from 'react';
import { AuthInput } from '@/components/auth/auth-input';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type {
  EventErrors,
  EventClientsResult,
  EventFields,
  EventPeriod,
} from '@/services/event-types';
import { isCalendarDate } from '@/lib/calendar-date';
import { eventLocalInstant } from '@/lib/event-date-time';

const fields = [
  { key: 'name', label: 'Nome do evento', type: 'text' },
  { key: 'location', label: 'Local de realização', type: 'text' },
  { key: 'startDate', label: 'Data de início', type: 'date' },
  { key: 'startTime', label: 'Hora de início', type: 'time' },
  { key: 'endDate', label: 'Data de término', type: 'date' },
  { key: 'endTime', label: 'Hora de término', type: 'time' },
  { key: 'description', label: 'Descrição', type: 'textarea' },
] as const;

export const eventDraftFields = fields.map(({ key }) => key);

export function EventForm({
  allowedFields,
  existing,
  originalPeriod,
  clients,
  clientName,
  busy,
  serverErrors,
  clearServerError,
  onSave,
  onCancel,
}: {
  allowedFields: readonly (keyof EventFields)[];
  existing?: EventFields;
  originalPeriod?: EventPeriod;
  clients?: EventClientsResult | { status: 'loading' };
  clientName?: string;
  busy: boolean;
  serverErrors: EventErrors;
  clearServerError: (field: keyof EventFields) => void;
  onSave: (values: EventFields) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const [errors, setErrors] = useState<EventErrors>({});
  const visible = fields.filter(({ key }) => allowedFields.includes(key));
  const clientOptions = clients?.status === 'ready' ? clients.clients : [];
  const clientError = errors.clientId ?? serverErrors.clientId;
  const clientHint =
    clients?.status === 'loading'
      ? 'Carregando clientes ativos…'
      : clients?.status === 'ready' && !clientOptions.length
        ? 'Nenhum cliente ativo cadastrado. Cadastre ou reative um cliente para continuar.'
        : clients && clients.status !== 'ready'
          ? 'Não foi possível consultar os clientes ativos. Reabra o formulário para tentar novamente.'
          : undefined;

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || (clients && !clientOptions.length)) return;

    const controls = event.currentTarget.elements;
    const input = (key: keyof EventFields) =>
      controls.namedItem(`${id}-${key}`) as
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null;
    const values: EventFields = {};
    const validation: EventErrors = {};
    if (clients) {
      values.clientId = input('clientId')?.value;
      if (!clientOptions.some(({ id }) => id === values.clientId))
        validation.clientId = 'Selecione um cliente ativo.';
    }
    for (const { key, type } of visible) {
      const field = input(key);
      values[key] = field?.value.trim() ?? '';
      if (type === 'date' && !isCalendarDate(values[key]))
        validation[key] = 'Informe uma data válida.';
    }
    if (!values.name) validation.name = 'Informe o nome do evento.';

    const instants = ['start', 'end'].map((side) => {
      const dateKey = side === 'start' ? 'startDate' : 'endDate';
      const timeKey = side === 'start' ? 'startTime' : 'endTime';
      const original =
        side === 'start' ? originalPeriod?.startAt : originalPeriod?.endAt;
      const date = values[dateKey];
      const time = values[timeKey];
      if (
        original &&
        date === existing?.[dateKey] &&
        time === existing?.[timeKey]
      ) {
        delete values[dateKey];
        delete values[timeKey];
        return original;
      }
      if (!date || validation[dateKey]) return undefined;
      const instant = eventLocalInstant(date, time ?? '');
      if (!instant)
        validation[timeKey] =
          'Informe um horário válido e sem ambiguidade em São Paulo.';
      return instant;
    });
    if (
      instants[0] &&
      instants[1] &&
      Date.parse(instants[1]) <= Date.parse(instants[0])
    ) {
      validation.endTime = 'O término deve ser posterior ao início.';
    }

    setErrors(validation);
    const firstInvalid = visible.find(({ key }) => validation[key]);
    if (validation.clientId) input('clientId')?.focus();
    else if (firstInvalid) input(firstInvalid.key)?.focus();
    else if (!Object.keys(validation).length) onSave(values);
  }

  return (
    <form method="post" noValidate onSubmit={submit} className="space-y-4">
      {(clients || clientName) && (
        <div>
          <label
            htmlFor={`${id}-clientId`}
            className="block text-sm font-medium"
          >
            Cliente
          </label>
          {clients ? (
            <select
              id={`${id}-clientId`}
              required
              defaultValue=""
              disabled={busy || !clientOptions.length}
              aria-invalid={Boolean(clientError)}
              aria-describedby={
                clientError || clientHint ? `${id}-clientId-ajuda` : undefined
              }
              onChange={() => {
                setErrors((current) => ({ ...current, clientId: undefined }));
                clearServerError('clientId');
              }}
              className="mt-1.5 h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus-visible:outline-2 focus-visible:outline-landing-blue disabled:bg-slate-50"
            >
              <option value="">Selecione um cliente</option>
              {clientOptions.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.name} · {client.reference}
                </option>
              ))}
            </select>
          ) : (
            <AuthInput
              id={`${id}-clientId`}
              value={clientName}
              readOnly
              className="mt-1.5"
            />
          )}
          {(clientError || clientHint) && (
            <p
              id={`${id}-clientId-ajuda`}
              role={clientError ? 'alert' : 'status'}
              className={cn(
                'mt-1.5 text-sm',
                clientError ? 'text-red-700' : 'text-landing-muted',
              )}
            >
              {clientError ?? clientHint}
            </p>
          )}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {visible.map(({ key, label, type }) => {
          const fieldId = `${id}-${key}`;
          const error = errors[key] ?? serverErrors[key];
          const shared = {
            id: fieldId,
            defaultValue: existing?.[key],
            readOnly: busy,
            'aria-invalid': Boolean(error),
            'aria-describedby': error ? `${fieldId}-erro` : undefined,
            onChange: () => {
              setErrors((current) =>
                type === 'date' || type === 'time'
                  ? {
                      ...current,
                      startDate: undefined,
                      startTime: undefined,
                      endDate: undefined,
                      endTime: undefined,
                    }
                  : { ...current, [key]: undefined },
              );
              clearServerError(key);
            },
          };
          return (
            <div
              key={key}
              className={cn(
                'min-w-0',
                type !== 'date' && type !== 'time' && 'sm:col-span-2',
              )}
            >
              <label htmlFor={fieldId} className="block text-sm font-medium">
                {label}
              </label>
              {type === 'textarea' ? (
                <textarea
                  {...shared}
                  rows={3}
                  className="mt-1.5 w-full resize-y rounded-lg border border-slate-300 p-3 text-sm focus-visible:outline-2 focus-visible:outline-landing-blue"
                />
              ) : (
                <AuthInput
                  {...shared}
                  type={type}
                  step={type === 'time' ? '0.001' : undefined}
                  maxLength={
                    key === 'name' ? 150 : key === 'location' ? 250 : undefined
                  }
                  required={
                    key === 'name' || type === 'date' || type === 'time'
                  }
                  className="mt-1.5 min-w-0"
                />
              )}
              {error && (
                <p
                  id={`${fieldId}-erro`}
                  role="alert"
                  className="mt-1.5 text-sm text-red-700"
                >
                  {error}
                </p>
              )}
            </div>
          );
        })}
      </div>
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
          disabled={busy || Boolean(clients && !clientOptions.length)}
          aria-busy={busy}
          className="bg-landing-blue text-white hover:bg-landing-link"
        >
          {busy ? (existing ? 'Atualizando…' : 'Salvando…') : 'Salvar'}
        </Button>
      </div>
    </form>
  );
}
