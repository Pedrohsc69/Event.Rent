'use client';

import Link from 'next/link';
import { useId, useRef, useState, type SubmitEvent } from 'react';
import { submitQuote } from '@/app/(workspace)/orcamentos/actions';
import { AuthInput } from '@/components/auth/auth-input';
import { Button } from '@/components/ui/button';
import { eventDateTimeInput } from '@/lib/event-date-time';
import { formatQuoteMoney, quoteTotal } from '@/lib/quote-money';
import type {
  QuoteEditorResult,
  QuoteErrors,
  QuoteFields,
  QuoteOption,
  QuoteOptions,
} from '@/services/quote-types';
import {
  canEditQuote,
  quoteAccessLost,
  quoteDetailsPath,
  quoteFailureMessage,
  quoteRentalPeriod,
} from './quote-display';
import {
  makeQuoteDraftLine,
  QuoteItems,
  quoteStockPreview,
  readQuoteDraftLine,
} from './quote-items';
import { QuoteDateRange } from './quotes-table';
import { useQuoteEventOptions } from './use-quote-event-options';

const emptyOptions: QuoteOptions = { clients: [], items: [] };
const backStyle =
  'inline-block rounded-sm text-sm font-semibold text-landing-link hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-landing-blue';

function QuoteAssociation({
  id,
  label,
  options,
  value,
  placeholder = 'Selecione',
  hint,
  disabled,
  unavailable,
  error,
  onChange,
}: {
  id: string;
  label: string;
  options: QuoteOption[];
  value: string;
  placeholder?: string;
  hint?: string;
  disabled: boolean;
  unavailable: boolean;
  error?: string;
  onChange: (value: string) => void;
}) {
  const hasOptions = options.length > 0;
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <select
        id={id}
        value={value}
        required
        disabled={disabled || !hasOptions}
        onChange={(event) => onChange(event.currentTarget.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={
          error || hint || !hasOptions ? `${id}-ajuda` : undefined
        }
        className="mt-1.5 h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus-visible:outline-2 focus-visible:outline-landing-blue disabled:bg-slate-50"
      >
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option
            key={option.id}
            value={option.id}
            disabled={option.active === false}
          >
            {option.name}
            {option.active === false && ' (inativo)'}
            {option.reference && ` · ${option.reference}`}
          </option>
        ))}
      </select>
      {error ? (
        <p
          id={`${id}-ajuda`}
          role="alert"
          className="mt-1.5 text-sm text-red-700"
        >
          {error}
        </p>
      ) : (
        (hint || !hasOptions) && (
          <p id={`${id}-ajuda`} className="mt-1.5 text-sm text-landing-muted">
            {hint ??
              (unavailable
                ? 'Consulta indisponível.'
                : 'Nenhum registro autorizado para seleção.')}
          </p>
        )
      )}
    </div>
  );
}

export function QuoteEditor({
  initial,
  mode,
}: {
  initial: QuoteEditorResult;
  mode: 'create' | 'edit' | 'duplicate';
}) {
  const id = useId();
  const itemsSection = useRef<HTMLDivElement>(null);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<QuoteErrors>({});
  const [message, setMessage] = useState('');
  const [accessError, setAccessError] = useState<
    'signed-out' | 'expired' | 'forbidden'
  >();
  const [savedId, setSavedId] = useState<string>();
  const editing = mode === 'edit';
  const editor =
    initial.status === 'ready' && initial.mode === mode ? initial : undefined;
  const existing = editor?.mode === 'create' ? undefined : editor;
  const [lines, setLines] = useState(() =>
    (existing?.fields.lines ?? []).flatMap((line, index) => {
      const item = existing?.items[index];
      return item ? [makeQuoteDraftLine(item, line)] : [];
    }),
  );
  const incompleteEdit = Boolean(
    existing &&
    existing.fields.lines.some(
      (line) =>
        ![...existing.items, ...existing.options.items].some(
          ({ id, kind }) => id === line.itemId && kind === line.kind,
        ),
    ),
  );
  const pricing = editor?.pricing;
  const [period, setPeriod] = useState({
    startDate: existing?.fields.startDate ?? '',
    endDate: existing?.fields.endDate ?? '',
  });
  const [selectedEvent, setSelectedEvent] = useState(
    existing?.fields.eventId ?? '',
  );
  const [periodBaseline, setPeriodBaseline] = useState(
    existing && {
      ...existing.quote.period,
      startDate: existing.fields.startDate,
      endDate: existing.fields.endDate,
    },
  );
  const eventQuery = useQuoteEventOptions(existing?.fields.clientId ?? '');
  const options = editor?.options ?? emptyOptions;
  const canEdit = Boolean(existing && canEditQuote(existing.quote));
  const preview = !editing && initial.status === 'unavailable';
  const initialError =
    initial.status !== 'ready' && !preview
      ? quoteFailureMessage[initial.status]
      : undefined;
  const blocked = Boolean(
    accessError || initialError || (editing && (!canEdit || incompleteEdit)),
  );
  const selectedClient = options.clients.find(
    ({ id }) => id === eventQuery.clientId,
  );
  const eventOptions =
    eventQuery.result?.status === 'ready'
      ? eventQuery.result.events.filter(
          ({ clientId }) => clientId === eventQuery.clientId,
        )
      : [];
  const historicalEvent =
    existing?.event.id === selectedEvent &&
    existing.event.clientId === eventQuery.clientId
      ? existing.event
      : undefined;
  const selectedOption = eventOptions.find(({ id }) => id === selectedEvent);
  const currentEvent = selectedOption ?? historicalEvent;
  const listedEvents =
    historicalEvent && !selectedOption
      ? [
          ...eventOptions,
          {
            ...historicalEvent,
            active:
              eventQuery.result?.status === 'ready' && selectedClient
                ? false
                : historicalEvent.active,
          },
        ]
      : eventOptions;
  const listedClients =
    existing?.client.id === eventQuery.clientId && !selectedClient
      ? [...options.clients, { ...existing.client, active: false }]
      : options.clients;
  const eventLoading = Boolean(selectedClient && !eventQuery.result);
  const eventLoadFailed = Boolean(
    selectedClient && eventQuery.result && eventQuery.result.status !== 'ready',
  );
  const eventHint = !selectedClient
    ? 'Selecione um cliente ativo primeiro.'
    : eventLoading
      ? 'Carregando eventos ativos…'
      : eventLoadFailed
        ? 'Não foi possível carregar os eventos deste cliente.'
        : !eventOptions.length
          ? 'Este cliente não possui eventos ativos cadastrados.'
          : historicalEvent && !selectedOption
            ? 'Selecione um evento ativo para salvar.'
            : undefined;
  const canSubmit = Boolean(
    !blocked && editor && selectedClient && selectedOption,
  );
  const rental = quoteRentalPeriod(period, periodBaseline);
  const parsedLines = lines.map((line) =>
    readQuoteDraftLine(line, rental.days),
  );
  const total = pricing
    ? quoteTotal(parsedLines.map(({ subtotal }) => subtotal))
    : undefined;
  const abovePhysicalStock = quoteStockPreview(
    options.items,
    lines,
    parsedLines.map(({ quantity }) => quantity),
  );

  function clearError(key: keyof QuoteFields) {
    setErrors((current) => ({ ...current, [key]: undefined }));
  }

  function changeClient(clientId: string) {
    if (clientId === eventQuery.clientId) return;
    eventQuery.loadFor(clientId);
    setSelectedEvent('');
    setPeriod({ startDate: '', endDate: '' });
    setPeriodBaseline(undefined);
    setErrors((current) => ({
      ...current,
      clientId: undefined,
      eventId: undefined,
      startDate: undefined,
      endDate: undefined,
    }));
    setMessage('');
  }

  function changeEvent(eventId: string) {
    if (eventId === selectedEvent) return;
    const customized =
      currentEvent &&
      (period.startDate !== eventDateTimeInput(currentEvent.startAt) ||
        period.endDate !== eventDateTimeInput(currentEvent.endAt));
    if (
      eventId &&
      customized &&
      !window.confirm(
        'Trocar de evento substituirá o período de locação preenchido. Deseja continuar?',
      )
    )
      return;

    const next = eventOptions.find(({ id }) => id === eventId);
    const values = {
      startDate: next ? eventDateTimeInput(next.startAt) : '',
      endDate: next ? eventDateTimeInput(next.endAt) : '',
    };
    setSelectedEvent(next?.id ?? '');
    setPeriod(values);
    setPeriodBaseline(
      next && { ...values, startAt: next.startAt, endAt: next.endAt },
    );
    setErrors((current) => ({
      ...current,
      eventId: undefined,
      startDate: undefined,
      endDate: undefined,
    }));
    setMessage('');
  }

  async function save(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current || !canSubmit) return;
    const controls = event.currentTarget.elements;
    const input = (key: 'clientId' | 'eventId' | 'startDate' | 'endDate') =>
      controls.namedItem(`${id}-${key}`) as
        HTMLInputElement | HTMLSelectElement;
    const clientId = input('clientId').value;
    const eventId = input('eventId').value;
    const { startAt, endAt } = rental;
    const validation: QuoteErrors = { ...rental.errors };
    if (
      startAt &&
      endAt &&
      currentEvent &&
      (Date.parse(startAt) > Date.parse(currentEvent.startAt) ||
        Date.parse(endAt) < Date.parse(currentEvent.endAt))
    ) {
      validation.endDate = 'O período da locação deve abranger todo o evento.';
    }
    const validLines = lines.flatMap(({ option, id, initialPrice }, index) => {
      const { quantity, unitPriceCents } = parsedLines[index];
      return quantity === undefined
        ? []
        : [
            {
              id,
              itemId: option.id,
              kind: option.kind,
              quantity,
              ...(unitPriceCents !== undefined &&
                (id || unitPriceCents !== initialPrice) && { unitPriceCents }),
            },
          ];
    });
    if (!options.clients.some((option) => option.id === clientId))
      validation.clientId = 'Selecione um cliente autorizado.';
    if (!eventOptions.some((option) => option.id === eventId))
      validation.eventId = 'Selecione um evento autorizado.';
    if (!lines.length)
      validation.lines = 'Adicione pelo menos um equipamento ou kit.';
    else if (validLines.length !== lines.length)
      validation.lines =
        'Informe uma quantidade inteira positiva para cada item.';
    else if (pricing && total === undefined)
      validation.lines =
        'Informe valores unitários válidos em reais e confira os subtotais.';

    setMessage('');
    setErrors(validation);
    const first = (
      ['clientId', 'eventId', 'startDate', 'endDate', 'lines'] as const
    ).find((key) => validation[key]);
    if (first) {
      if (first === 'lines')
        itemsSection.current?.querySelector('fieldset')?.focus();
      else input(first).focus();
      return;
    }

    if (!startAt || !endAt) return;
    const fields = {
      clientId,
      eventId,
      startAt,
      endAt,
      notes: (controls.namedItem(`${id}-notes`) as HTMLTextAreaElement).value,
      lines: validLines,
    };
    saving.current = true;
    setBusy(true);
    try {
      const result = await submitQuote(
        existing
          ? {
              operation: mode === 'duplicate' ? 'duplicate' : 'update',
              id: existing.quote.id,
              version: existing.quote.version,
              fields,
            }
          : { operation: 'create', fields },
      );
      if (result.status === 'success') setSavedId(result.id);
      else if (result.status === 'invalid') {
        setErrors(result.errors);
        setMessage(result.message ?? 'Revise os campos indicados.');
      } else if (
        result.status === 'signed-out' ||
        result.status === 'expired' ||
        result.status === 'forbidden'
      )
        setAccessError(result.status);
      else
        setMessage(
          result.status === 'error'
            ? 'Não foi possível concluir a operação.'
            : quoteFailureMessage[result.status],
        );
    } catch {
      setMessage('Não foi possível concluir a operação.');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  const heading = editing
    ? 'Editar Orçamento'
    : mode === 'duplicate'
      ? 'Novo orçamento a partir da proposta recusada'
      : 'Novo Orçamento';
  const login =
    quoteAccessLost(accessError ?? initial.status) &&
    (accessError ?? initial.status) !== 'forbidden';

  return (
    <div className="mx-auto max-w-5xl lg:-mt-6">
      <Link href="/orcamentos" className={backStyle}>
        Voltar para Orçamentos
      </Link>
      <h1 className="landing-title mt-3 text-[28px]/9 font-semibold text-landing-ink">
        {heading}
      </h1>
      {savedId ? (
        <div className="mt-6 rounded-xl bg-emerald-50 p-5 text-sm text-emerald-900">
          <p role="status">
            {editing
              ? 'Orçamento atualizado com sucesso.'
              : 'Orçamento cadastrado com sucesso.'}
          </p>
          <Link
            href={quoteDetailsPath(savedId)}
            className={`${backStyle} mt-2`}
          >
            Abrir orçamento
          </Link>
        </div>
      ) : blocked ? (
        <div className="mt-6 rounded-xl bg-white p-5 text-sm shadow-xs ring-1 ring-black/3">
          <p role="status">
            {accessError
              ? quoteFailureMessage[accessError]
              : (initialError ??
                (incompleteEdit
                  ? 'Não foi possível carregar todos os itens deste orçamento.'
                  : 'A edição está indisponível para este orçamento.'))}
          </p>
          {login && (
            <Link href="/login" className={`${backStyle} mt-2`}>
              Ir para o login
            </Link>
          )}
        </div>
      ) : (
        <form
          method="post"
          noValidate
          onSubmit={save}
          className="mt-6 space-y-6"
        >
          {preview && (
            <p
              role="status"
              className="rounded-lg border border-landing-border bg-white p-3 text-sm"
            >
              {quoteFailureMessage.unavailable}
            </p>
          )}
          <fieldset className="min-w-0 rounded-xl border border-landing-border bg-white p-4 sm:p-6">
            <legend className="px-1 text-base font-semibold text-landing-ink">
              Cliente e evento
            </legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <QuoteAssociation
                id={`${id}-clientId`}
                label="Cliente"
                options={listedClients}
                value={eventQuery.clientId}
                disabled={busy}
                unavailable={preview}
                error={errors.clientId}
                onChange={changeClient}
              />
              <QuoteAssociation
                id={`${id}-eventId`}
                label="Evento"
                options={listedEvents}
                value={selectedEvent}
                placeholder={
                  selectedClient
                    ? 'Selecione um evento'
                    : 'Selecione um cliente primeiro'
                }
                disabled={busy || !selectedClient || !eventOptions.length}
                unavailable={preview}
                hint={eventHint}
                error={errors.eventId}
                onChange={changeEvent}
              />
              {eventLoadFailed && (
                <Button
                  type="button"
                  onClick={() => eventQuery.loadFor(eventQuery.clientId)}
                  className="w-fit border border-slate-300 bg-white text-landing-link sm:col-start-2"
                >
                  Tentar carregar eventos novamente
                </Button>
              )}
            </div>
          </fieldset>
          {editing && existing?.quote.status === 'sent' && (
            <p className="rounded-lg bg-amber-50 p-3 text-sm">
              Ao salvar, a proposta voltará para Rascunho, a revisão será
              incrementada e será preciso registrar um novo envio.
            </p>
          )}
          <fieldset className="min-w-0 rounded-xl border border-landing-border bg-white p-4 sm:p-6">
            <legend className="px-1 text-base font-semibold text-landing-ink">
              Período de locação
            </legend>
            {currentEvent && (
              <p className="mb-3 text-sm">
                Período do evento em São Paulo{' '}
                <QuoteDateRange {...currentEvent} />
              </p>
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              {(['startDate', 'endDate'] as const).map((key) => (
                <div key={key} className="min-w-0">
                  <label
                    htmlFor={`${id}-${key}`}
                    className="block text-sm font-medium"
                  >
                    {key === 'startDate'
                      ? 'Data e hora inicial'
                      : 'Data e hora final'}{' '}
                    (São Paulo)
                  </label>
                  <AuthInput
                    type="datetime-local"
                    step="0.001"
                    id={`${id}-${key}`}
                    value={period[key]}
                    disabled={!selectedOption}
                    readOnly={busy}
                    required
                    aria-invalid={Boolean(errors[key])}
                    aria-describedby={
                      errors[key] ? `${id}-${key}-erro` : undefined
                    }
                    onChange={(event) => {
                      const value = event.currentTarget.value;
                      setPeriod((previous) => ({ ...previous, [key]: value }));
                      setErrors((current) => ({
                        ...current,
                        startDate: undefined,
                        endDate: undefined,
                      }));
                    }}
                    className="mt-1.5 min-w-0"
                  />
                  {errors[key] && (
                    <p
                      id={`${id}-${key}-erro`}
                      role="alert"
                      className="mt-1.5 text-sm text-red-700"
                    >
                      {errors[key]}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </fieldset>
          <div ref={itemsSection}>
            <QuoteItems
              options={options.items}
              lines={lines}
              pricing={pricing}
              days={rental.days}
              busy={busy}
              unavailable={preview}
              error={errors.lines}
              onChange={(next) => {
                setLines(next);
                clearError('lines');
              }}
            />
          </div>
          {!!abovePhysicalStock.length && (
            <p
              role="status"
              className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950"
            >
              A demanda acumulada supera o saldo físico apresentado para{' '}
              {abovePhysicalStock.map(({ name }) => name).join(', ')}. O saldo
              será conferido ao salvar.
            </p>
          )}
          <div className="rounded-xl border border-landing-border bg-white p-4 sm:p-6">
            <label
              htmlFor={`${id}-notes`}
              className="block text-sm font-medium"
            >
              Observações
            </label>
            <textarea
              id={`${id}-notes`}
              rows={3}
              defaultValue={existing?.fields.notes}
              readOnly={busy}
              className="mt-1.5 w-full rounded-lg border border-slate-300 p-3 text-sm"
            />
          </div>
          <section
            aria-label="Total da proposta"
            className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-landing-border bg-white p-4 sm:p-6"
          >
            <div>
              <h2 className="font-semibold text-landing-ink">
                Total da proposta
              </h2>
              {rental.days !== undefined && (
                <p className="mt-1 text-sm" aria-label="Diárias calculadas">
                  Duração de{' '}
                  {new Intl.NumberFormat('pt-BR', {
                    maximumFractionDigits: 2,
                  }).format(rental.duration / 3600000)}{' '}
                  h · {rental.days} {rental.days === 1 ? 'diária' : 'diárias'}
                </p>
              )}
              {!pricing && (
                <p className="mt-1 text-sm text-landing-muted">
                  O total depende do cálculo confirmado pelo serviço de
                  orçamentos.
                </p>
              )}
            </div>
            <output className="text-xl font-semibold" aria-label="Valor total">
              {formatQuoteMoney(total)}
            </output>
          </section>
          {message && (
            <p
              role="alert"
              className="rounded-lg bg-red-50 p-3 text-sm text-red-800"
            >
              {message}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-3">
            <Button
              asChild
              className="border border-slate-300 bg-white text-landing-copy hover:bg-slate-100"
            >
              <Link href="/orcamentos">Cancelar</Link>
            </Button>
            <Button
              type="submit"
              disabled={!canSubmit || busy}
              aria-busy={busy}
              className="bg-landing-blue text-white hover:bg-landing-link"
            >
              {busy
                ? editing
                  ? 'Atualizando…'
                  : 'Salvando…'
                : 'Salvar orçamento'}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
