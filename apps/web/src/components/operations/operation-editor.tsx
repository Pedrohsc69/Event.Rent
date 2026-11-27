'use client';
import {
  useEffect,
  useRef,
  useState,
  type SubmitEvent,
  type ReactNode,
} from 'react';
import Link from 'next/link';
import {
  operationOptions,
  preliminaryEquipment,
  submitOperation,
} from '@/app/(workspace)/operation-actions';
import { AuthInput } from '@/components/auth/auth-input';
import { Button } from '@/components/ui/button';
import { ModalDialog } from '@/components/ui/modal-dialog';
import { eventDateTimeInput, eventLocalInstant } from '@/lib/event-date-time';
import { parseQuoteMoney } from '@/lib/quote-money';
import {
  incidentKinds,
  operationLabels,
  type AffectedReservation,
  type EquipmentReference,
  type IncidentKind,
  type OperationName,
} from '@/services/operations-types';

type Config = {
  name: OperationName;
  id?: string;
  reservationId?: string;
  incidentId?: string;
  incidentType?: IncidentKind;
  equipment?: EquipmentReference;
  initialDescription?: string;
  initialNotes?: string;
  pending?: number;
  original?: number;
  stock?: number;
  affectedReservations?: AffectedReservation[];
  estimatedCostCents?: number | null;
};
type Props = {
  config: Config;
  onClose: () => void;
  onBusy: (busy: boolean) => void;
  onSaved: (id?: string) => void;
  onReview?: () => void;
};
const integer = (text: string) =>
  /^\d+$/.test(text) && Number(text) <= 2147483647 ? Number(text) : NaN;
const inputStyles =
  'mt-1 block w-full rounded-md border border-slate-300 bg-white p-2';
const actionClass = 'bg-landing-blue text-white';
const cancelClass = 'border border-slate-300 bg-white text-landing-copy';
const messages: Record<string, string> = {
  'incident-not-confirmed': 'A ocorrência deve estar confirmada na vistoria.',
  'incident-reservation-ineligible':
    'Selecione uma reserva em andamento com entrega registrada.',
  'incident-delay-not-occurred': 'O prazo contratado ainda está em andamento.',
  'incident-quantity-exceeded': 'A quantidade ultrapassa o saldo permitido.',
  'incident-resolution-conflict':
    'A situação da ocorrência mudou. Consulte o histórico.',
  'maintenance-incident-mismatch':
    'A manutenção deve usar o equipamento da avaria confirmada.',
  'maintenance-incident-ineligible':
    'A situação da ocorrência impede abrir manutenção.',
  'maintenance-inactive-equipment': 'Selecione um equipamento ativo.',
  'maintenance-insufficient-capacity':
    'A quantidade disponível é insuficiente para manter os compromissos confirmados.',
  'maintenance-invalid-time':
    'Informe um horário entre o início da manutenção e o momento atual.',
  'maintenance-result-mismatch':
    'A soma das quantidades deve corresponder ao total encaminhado.',
  'maintenance-already-completed': 'A manutenção já está concluída.',
  'charge-already-canceled': 'A cobrança já está cancelada.',
  'write-off-quantity-exceeded':
    'A quantidade ultrapassa o saldo pendente de baixa.',
  'insufficient-stock': 'O saldo registrado é insuficiente.',
  'operational-concurrent-change':
    'Os dados mudaram durante a operação. Consulte a situação atual.',
  'handoff-history-unavailable':
    'O histórico de estoque é insuficiente para validar esta data efetiva.',
};
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      {label}
      {children}
    </label>
  );
}

export function OperationEditor({
  config,
  onClose,
  onBusy,
  onSaved,
  onReview,
}: Props) {
  const { name, id } = config;
  const preliminary = name === 'preliminary',
    creatingMaintenance = name === 'maintenance-create';
  const edit = name === 'maintenance-edit',
    complete = name === 'maintenance-complete',
    recover = name === 'recover';
  const writeOff =
      name === 'incident-write-off' || name === 'maintenance-write-off',
    quantityMode = writeOff || recover || creatingMaintenance;
  const complement = name === 'complement';
  const descriptionMode =
    preliminary || creatingMaintenance || edit || name === 'charge';
  const reasonMode =
    writeOff || recover || name === 'resolve' || name === 'cancel-charge';
  const moneyMode =
    complete ||
    name === 'charge' ||
    (complement && config.incidentType === 'AVARIA');
  const [search, setSearch] = useState('');
  const [options, setOptions] = useState<EquipmentReference[]>([]);
  const [optionsStatus, setOptionsStatus] = useState('');
  const [reservation, setReservation] = useState(config.reservationId ?? '');
  const [reservationName, setReservationName] = useState('');
  const [delivered, setDelivered] = useState<EquipmentReference[]>([]);
  const [canReport, setCanReport] = useState(false);
  const [equipment, setEquipment] = useState(config.equipment?.id ?? '');
  const [type, setType] = useState<IncidentKind>('AVARIA');
  const [quantity, setQuantity] = useState('');
  const [description, setDescription] = useState(
    config.initialDescription ?? '',
  );
  const [notes, setNotes] = useState(config.initialNotes ?? '');
  const [reason, setReason] = useState('');
  const [damaged, setDamaged] = useState(false);
  const [damageDescription, setDamageDescription] = useState('');
  const [moneyInput, setMoney] = useState('');
  const [at, setAt] = useState('');
  const [recovered, setRecovered] = useState('');
  const [unrecoverable, setUnrecoverable] = useState('');
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [message, setMessage] = useState('');
  const sending = useRef(false);
  const needsOptions =
    (preliminary && !config.reservationId) ||
    (creatingMaintenance && !config.equipment);

  useEffect(() => {
    if (!needsOptions) return;
    let active = true;
    const timer = setTimeout(() => {
      void operationOptions(preliminary ? 'reservation' : 'equipment', search)
        .then((result) => {
          if (!active) return;
          setOptions(result.status === 'ready' ? result.options : []);
          setOptionsStatus(
            result.status === 'ready'
              ? result.options.length
                ? ''
                : 'Nenhum registro encontrado.'
              : 'Não foi possível carregar as opções.',
          );
        })
        .catch(() => {
          if (active) setOptionsStatus('Não foi possível carregar as opções.');
        });
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [needsOptions, preliminary, search]);
  useEffect(() => {
    if (!preliminary || !reservation) return;
    let active = true;
    void preliminaryEquipment(reservation)
      .then((result) => {
        if (!active) return;
        setCanReport(result.status === 'ready' && result.canReport);
        setReservationName(
          result.status === 'ready' ? result.name : 'Reserva indisponível',
        );
        setDelivered(result.status === 'ready' ? result.options : []);
      })
      .catch(() => {
        if (active) {
          setCanReport(false);
          setReservationName('Não foi possível consultar a reserva.');
        }
      });
    return () => {
      active = false;
    };
  }, [preliminary, reservation]);

  const amount = integer(quantity),
    recoveredAmount = integer(recovered),
    unrecoverableAmount = integer(unrecoverable);
  const amountCents = parseQuoteMoney(moneyInput);
  const maximum = preliminary
    ? Number(delivered.find((item) => item.id === equipment)?.quantity ?? 0)
    : writeOff && config.stock !== undefined
      ? Math.min(config.stock, config.pending ?? config.stock)
      : config.pending;
  const [date, clock] = at.split('T');
  const effectiveAt = clock ? eventLocalInstant(date, clock) : undefined;
  const quantityValid =
    Number.isFinite(amount) &&
    amount > 0 &&
    (maximum === undefined || amount <= maximum);
  const valid =
    (!descriptionMode || !!description.trim()) &&
    (!reasonMode || !!reason.trim()) &&
    (!quantityMode || quantityValid) &&
    (!writeOff || checked) &&
    (!recover || !damaged || !!damageDescription.trim()) &&
    (!preliminary ||
      (canReport && (type === 'ATRASO' || (!!equipment && quantityValid)))) &&
    (!creatingMaintenance || !!equipment) &&
    (!complete ||
      (recoveredAmount + unrecoverableAmount === config.original &&
        !!effectiveAt &&
        amountCents !== undefined)) &&
    (name !== 'charge' || (amountCents !== undefined && amountCents > 0)) &&
    (!complement || Boolean(notes.trim() || moneyInput.trim())) &&
    (!moneyMode ||
      !moneyInput.trim() ||
      (amountCents !== undefined && amountCents <= 999999999999));

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || sending.current || uncertain) return;
    const payload: Record<string, unknown> = {};
    if (descriptionMode) payload.description = description.trim();
    if (reasonMode) payload.reason = reason.trim();
    if (quantityMode) payload.quantity = amount;
    if (preliminary) {
      Object.assign(payload, { reservationId: reservation, type });
      if (type !== 'ATRASO')
        Object.assign(payload, { equipmentId: equipment, quantity: amount });
    }
    if (creatingMaintenance)
      Object.assign(payload, {
        equipmentId: equipment,
        incidentId: config.incidentId,
        notes: notes.trim(),
      });
    if (edit) payload.notes = notes.trim();
    if (complement)
      Object.assign(payload, {
        note: notes.trim() || undefined,
        estimatedCostCents: amountCents,
      });
    if (recover)
      Object.assign(payload, {
        damaged,
        damageDescription: damaged ? damageDescription.trim() : undefined,
      });
    if (name === 'charge') payload.valueCents = amountCents;
    if (complete)
      Object.assign(payload, {
        recovered: recoveredAmount,
        unrecoverable: unrecoverableAmount,
        costCents: amountCents,
        effectiveAt,
      });
    sending.current = true;
    setBusy(true);
    onBusy(true);
    setMessage('');
    try {
      const result = await submitOperation(name, id, payload);
      if (result.status === 'success') {
        onSaved(result.id);
        return;
      }
      if (result.status === 'uncertain') {
        setUncertain(true);
        setMessage(
          result.rechecked
            ? 'O estado persistido foi consultado. Revise o histórico para confirmar o resultado.'
            : 'A confirmação ficou indisponível. Consulte o histórico quando a conexão voltar.',
        );
      } else if (result.status === 'forbidden') {
        setMessage(
          'Somente um usuário autorizado pode executar esta operação.',
        );
      } else {
        setMessage(
          ('code' in result && result.code && messages[result.code]) ||
            'Confira os campos e a situação do registro.',
        );
      }
    } catch {
      setUncertain(true);
      setMessage(
        'A confirmação ficou indisponível. Consulte o histórico antes de tentar novamente.',
      );
    } finally {
      sending.current = false;
      setBusy(false);
      onBusy(false);
    }
  }
  const choose = (value: string) => {
    if (preliminary) {
      setReservation(value);
      setDelivered([]);
      setCanReport(false);
      setReservationName('');
      setEquipment('');
    } else setEquipment(value);
  };
  return (
    <form
      onSubmit={submit}
      className="mt-4 space-y-3 rounded-lg border border-landing-border p-4 text-sm"
    >
      <h3 className="font-semibold">{operationLabels[name]}</h3>
      <fieldset disabled={busy || uncertain} className="space-y-3">
        {needsOptions && (
          <>
            <Field
              label={
                preliminary
                  ? 'Buscar reserva em andamento'
                  : 'Buscar equipamento'
              }
            >
              <AuthInput
                value={search}
                onChange={(event) => setSearch(event.currentTarget.value)}
              />
            </Field>
            <Field label={preliminary ? 'Reserva' : 'Equipamento'}>
              <select
                value={preliminary ? reservation : equipment}
                onChange={(event) => choose(event.currentTarget.value)}
                className={inputStyles}
                required
              >
                <option value="">Selecione</option>
                {options.map((item) => (
                  <option value={item.id} key={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </Field>
            {optionsStatus && <p role="status">{optionsStatus}</p>}
          </>
        )}
        {preliminary && (
          <>
            {reservationName && <p>Reserva {reservationName}</p>}
            <Field label="Tipo de ocorrência">
              <select
                className={inputStyles}
                value={type}
                onChange={(event) =>
                  setType(event.currentTarget.value as IncidentKind)
                }
              >
                {Object.entries(incidentKinds).map(([value, item]) => (
                  <option key={value} value={value}>
                    {item.label}
                  </option>
                ))}
              </select>
            </Field>
            {type !== 'ATRASO' && (
              <Field label="Equipamento entregue">
                <select
                  className={inputStyles}
                  value={equipment}
                  onChange={(event) => setEquipment(event.currentTarget.value)}
                  required
                >
                  <option value="">Selecione</option>
                  {delivered.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} · {item.quantity} entregues
                    </option>
                  ))}
                </select>
              </Field>
            )}
          </>
        )}
        {config.equipment && <p>Equipamento {config.equipment.name}</p>}
        {config.original !== undefined && !complete && (
          <p>
            Quantidade original {config.original} · Regularizada{' '}
            {config.pending === undefined
              ? '—'
              : config.original - config.pending}
          </p>
        )}
        {config.pending !== undefined && <p>Saldo pendente {config.pending}</p>}
        {(quantityMode || (preliminary && type !== 'ATRASO')) && (
          <Field label={recover ? 'Quantidade recuperada' : 'Quantidade'}>
            <AuthInput
              type="number"
              min={1}
              max={maximum || 2147483647}
              step={1}
              required
              value={quantity}
              onChange={(event) => setQuantity(event.currentTarget.value)}
            />
          </Field>
        )}
        {descriptionMode && (
          <Field label="Descrição">
            <textarea
              className={inputStyles}
              value={description}
              maxLength={6000}
              required
              onChange={(event) => setDescription(event.currentTarget.value)}
            />
          </Field>
        )}
        {(complement || creatingMaintenance || edit) && (
          <Field label={complement ? 'Anotação complementar' : 'Observações'}>
            <textarea
              className={inputStyles}
              value={notes}
              maxLength={6000}
              onChange={(event) => setNotes(event.currentTarget.value)}
            />
          </Field>
        )}
        {reasonMode && (
          <Field label="Justificativa">
            <textarea
              className={inputStyles}
              value={reason}
              maxLength={6000}
              required
              onChange={(event) => setReason(event.currentTarget.value)}
            />
          </Field>
        )}
        {moneyMode && (
          <Field
            label={
              complete
                ? 'Custo efetivo em reais'
                : complement
                  ? 'Estimativa de manutenção em reais'
                  : 'Valor da cobrança em reais'
            }
          >
            <AuthInput
              inputMode="decimal"
              value={moneyInput}
              placeholder={config.estimatedCostCents === null ? '' : undefined}
              onChange={(event) => setMoney(event.currentTarget.value)}
              required={!complement}
            />
          </Field>
        )}
        {recover && (
          <>
            <Field label="Condição das unidades recuperadas">
              <select
                className={inputStyles}
                value={damaged ? 'damaged' : 'fit'}
                onChange={(event) =>
                  setDamaged(event.currentTarget.value === 'damaged')
                }
              >
                <option value="fit">Aptas para uso</option>
                <option value="damaged">Com avaria</option>
              </select>
            </Field>
            {damaged && (
              <Field label="Descrição da avaria">
                <textarea
                  className={inputStyles}
                  required
                  value={damageDescription}
                  maxLength={6000}
                  onChange={(event) =>
                    setDamageDescription(event.currentTarget.value)
                  }
                />
              </Field>
            )}
          </>
        )}
        {complete && (
          <>
            <p>Quantidade encaminhada {config.original}</p>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Unidades recuperadas">
                <AuthInput
                  type="number"
                  min={0}
                  value={recovered}
                  onChange={(event) => setRecovered(event.currentTarget.value)}
                  required
                />
              </Field>
              <Field label="Unidades irrecuperáveis">
                <AuthInput
                  type="number"
                  min={0}
                  value={unrecoverable}
                  onChange={(event) =>
                    setUnrecoverable(event.currentTarget.value)
                  }
                  required
                />
              </Field>
            </div>
            <p role="status">
              Total conferido{' '}
              {Number.isFinite(recoveredAmount + unrecoverableAmount)
                ? recoveredAmount + unrecoverableAmount
                : 0}
              . As unidades irrecuperáveis permanecem bloqueadas.
            </p>
            <Field label="Data e hora efetiva em São Paulo">
              <AuthInput
                type="datetime-local"
                step="0.001"
                value={at}
                onChange={(event) => setAt(event.currentTarget.value)}
                required
              />
            </Field>
            <Button
              type="button"
              className={cancelClass}
              onClick={() =>
                setAt(eventDateTimeInput(new Date().toISOString()))
              }
            >
              Usar data e hora atuais
            </Button>
          </>
        )}
        {writeOff && (
          <>
            <p>
              Estoque registrado {config.stock} · Estoque projetado{' '}
              {quantityValid && config.stock !== undefined
                ? config.stock - amount
                : '—'}
            </p>
            {!!config.affectedReservations?.length && (
              <ul className="list-disc pl-5">
                {config.affectedReservations.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={'/reservas?reserva=' + item.id}
                      className="underline"
                    >
                      {item.name}
                    </Link>{' '}
                    · faltam {item.shortage}
                  </li>
                ))}
              </ul>
            )}
            <label className="flex gap-2">
              <input
                type="checkbox"
                checked={checked}
                onChange={(event) => setChecked(event.currentTarget.checked)}
              />{' '}
              Confirmo a baixa definitiva do estoque.
            </label>
          </>
        )}
      </fieldset>
      {message && (
        <p role="alert" className="text-red-700">
          {message}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          disabled={busy}
          className={cancelClass}
          onClick={uncertain && onReview ? onReview : onClose}
        >
          {uncertain ? 'Rever o histórico' : 'Voltar'}
        </Button>
        <Button
          type="submit"
          disabled={!valid || busy || uncertain}
          className={actionClass}
        >
          {busy
            ? 'Salvando…'
            : writeOff
              ? 'Confirmar baixa'
              : name === 'cancel-charge'
                ? 'Confirmar cancelamento'
                : complete
                  ? 'Confirmar conclusão'
                  : 'Salvar'}
        </Button>
      </div>
    </form>
  );
}

export function CreateOperationDialog({
  config,
  onClose,
  onSaved,
  onReview,
}: Omit<Props, 'onBusy'>) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  return (
    <ModalDialog
      dialogRef={ref}
      title={operationLabels[config.name]}
      busy={busy}
      onClose={onClose}
    >
      <OperationEditor
        config={config}
        onClose={onClose}
        onBusy={setBusy}
        onSaved={onSaved}
        onReview={onReview}
      />
    </ModalDialog>
  );
}
