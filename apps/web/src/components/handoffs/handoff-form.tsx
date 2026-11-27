'use client';
import { useId, useRef, useState, type SubmitEvent } from 'react';
import { submitHandoff as submitDelivery } from '@/app/(workspace)/entregas/actions';
import { submitHandoff as submitReturn } from '@/app/(workspace)/devolucoes/actions';
import { AuthInput } from '@/components/auth/auth-input';
import { Button } from '@/components/ui/button';
import { eventDateTimeInput, eventLocalInstant } from '@/lib/event-date-time';
import type { DeliveryDetails } from '@/services/delivery-types';
import type { ReturnDetails } from '@/services/return-types';
import type { HandoffChange } from '@/services/handoffs';
import { incidentKinds, type IncidentKind } from '@/services/operations-types';

type Props = (
  | { kind: 'delivery'; details: DeliveryDetails }
  | { kind: 'return'; details: ReturnDetails }
) & {
  onSaved: (message: string) => void;
  onBusy: (busy: boolean) => void;
  onClose: () => void;
};
const messages: Record<string, string> = {
  'handoff-invalid-time':
    'Informe uma data e hora efetiva válida, sem horário futuro.',
  'delivery-outside-contract':
    'A entrega deve ocorrer após a criação da reserva e antes do término contratado, respeitando eventual devolução registrada.',
  'handoff-incomplete-check': 'Confira todos os itens e quantidades.',
  'handoff-history-unavailable':
    'Os registros de estoque são insuficientes para validar esta data retroativa.',
  'handoff-historical-conflict':
    'A data informada conflita com a capacidade histórica.',
  'handoff-insufficient-capacity':
    'Capacidade física ou prevista insuficiente no período.',
  'handoff-inactive-equipment': 'Há equipamento inativo na reserva.',
  'handoff-reservation-ineligible':
    'A situação atual da reserva impede esta operação.',
  'handoff-concurrent-change':
    'Os dados mudaram durante a operação. Consulte a situação novamente.',
  'delivery-already-recorded': 'Esta reserva já tem uma entrega registrada.',
  'return-already-recorded': 'Esta reserva já tem uma devolução registrada.',
  'return-requires-delivery': 'Registre a entrega antes da devolução.',
  'return-before-delivery':
    'A devolução deve ocorrer na data da entrega ou depois.',
  'return-description-required': 'Descreva as avarias e perdas informadas.',
  'incident-reconciliation-required':
    'Confira os relatos preliminares e justifique os descartes. Reabra os detalhes se houver relatos novos.',
  'operational-history-conflict':
    'A data conflita com uma ocorrência confirmada ou um tratamento já registrado.',
};
const inputClass =
  'mt-1 block w-full rounded-md border border-slate-300 bg-white p-2 text-sm';
type Check = {
  fit: string;
  damaged: string;
  lost: string;
  damageDescription: string;
  lossDescription: string;
};
const empty: Check = {
  fit: '',
  damaged: '0',
  lost: '0',
  damageDescription: '',
  lossDescription: '',
};
const integer = (value: string) =>
  /^\d+$/.test(value) && Number(value) <= 2147483647 ? Number(value) : NaN;

export function HandoffForm(props: Props) {
  const { kind, details, onSaved, onBusy, onClose } = props;
  const isDelivery = kind === 'delivery';
  const operation = isDelivery ? details.delivery : details.record;
  const operationId = isDelivery ? details.deliveryId : details.returnId;
  const editing = Boolean(operationId);
  const initialAt = operation.schedule?.completedAt ?? '';
  const initialLocal = initialAt ? eventDateTimeInput(initialAt) : '';
  const [at, setAt] = useState(initialLocal);
  const [receivedBy, setReceivedBy] = useState(
    isDelivery ? (details.delivery.schedule?.receivedBy ?? '') : '',
  );
  const [notes, setNotes] = useState(details.notes ?? '');
  const [confirmed, setConfirmed] = useState<string[]>([]);
  const [rows, setRows] = useState<Record<string, Check>>({});
  const [decisions, setDecisions] = useState<
    Record<string, { decision?: 'confirm' | 'discard'; reason?: string }>
  >({});
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const once = useRef(false);
  const [message, setMessage] = useState('');
  const formId = useId();
  const [startDate, startTime] = at.split('T');
  const effectiveAt =
    initialAt && at === initialLocal
      ? initialAt
      : startTime
        ? eventLocalInstant(startDate, startTime)
        : undefined;
  const inspected = isDelivery
    ? []
    : details.items.map((item) => {
        const entry = rows[item.id] ?? empty;
        const fit = integer(entry.fit),
          damaged = integer(entry.damaged),
          lost = integer(entry.lost);
        const total = fit + damaged + lost;
        return {
          item,
          entry,
          fit,
          damaged,
          lost,
          total,
          complete:
            Number.isFinite(total) &&
            total === Number(item.expectedQuantity) &&
            (!damaged || !!entry.damageDescription.trim()) &&
            (!lost || !!entry.lossDescription.trim()),
        };
      });
  const returnTotal = inspected.reduce(
    (sum, row) => sum + (Number.isFinite(row.total) ? row.total : 0),
    0,
  );
  const expectedTotal = inspected.reduce(
    (sum, row) => sum + Number(row.item.expectedQuantity),
    0,
  );
  const reported =
    isDelivery || editing ? [] : (details.preliminaryIncidents ?? []);
  const deadline = operation.schedule?.expectedAt;
  const late =
    !isDelivery &&
    !!effectiveAt &&
    !!deadline &&
    Date.parse(effectiveAt) > Date.parse(deadline);
  const observed = new Map<
    string,
    { type: IncidentKind; name?: string; quantity: number | null }
  >();
  if (late) observed.set('ATRASO/', { type: 'ATRASO', quantity: null });
  for (const row of inspected) {
    if (row.damaged > 0)
      observed.set('AVARIA/' + row.item.id, {
        type: 'AVARIA',
        name: row.item.name,
        quantity: row.damaged,
      });
    if (row.lost > 0)
      observed.set('PERDA/' + row.item.id, {
        type: 'PERDA',
        name: row.item.name,
        quantity: row.lost,
      });
  }
  const reconciliation = reported.map((item) => {
    const key = item.type + '/' + (item.equipmentId ?? '');
    const actual = observed.get(key);
    const match = !!actual && actual.quantity === item.quantity;
    const automatic =
      match &&
      reported.filter(
        (other) =>
          other.type === item.type && other.equipmentId === item.equipmentId,
      ).length === 1;
    return { item, key, actual, match, automatic, choice: decisions[item.id] };
  });
  const explicit = reconciliation.filter((row) => !row.automatic);
  const chosen = explicit.filter((row) => row.choice?.decision === 'confirm');
  const reconciled =
    explicit.every((row) =>
      row.choice?.decision === 'discard'
        ? !!row.choice.reason?.trim()
        : row.choice?.decision === 'confirm' && row.match,
    ) && new Set(chosen.map((row) => row.key)).size === chosen.length;
  const complete =
    editing ||
    (isDelivery
      ? details.items.length > 0 && confirmed.length === details.items.length
      : inspected.length > 0 && inspected.every((item) => item.complete));
  const canSave = Boolean(
    effectiveAt && (!isDelivery || receivedBy.trim()) && complete && reconciled,
  );
  function update(itemId: string, field: keyof Check, value: string) {
    setRows((current) => ({
      ...current,
      [itemId]: { ...(current[itemId] ?? empty), [field]: value },
    }));
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave || once.current || uncertain) return;
    once.current = true;
    setBusy(true);
    onBusy(true);
    setMessage('');
    try {
      const input: HandoffChange = {
        reservationId: details.reservationId,
        notes: notes.trim(),
        ...((at !== initialLocal || !editing) && { effectiveAt }),
        ...(isDelivery ? { receivedBy: receivedBy.trim() } : {}),
        ...(!editing && {
          items: isDelivery
            ? details.items.map((item) => ({
                itemId: item.id,
                quantity: item.quantity,
              }))
            : inspected.map((row) => ({
                equipmentId: row.item.id,
                returned: row.fit + row.damaged,
                damaged: row.damaged,
                lost: row.lost,
                damageDescription: row.entry.damageDescription,
                lossDescription: row.entry.lossDescription,
              })),
        }),
        ...(!isDelivery &&
          !editing &&
          explicit.length > 0 && {
            reconciliation: explicit.map(({ item, choice }) => ({
              incidentId: item.id,
              decision: choice!.decision!,
              reason:
                choice?.decision === 'discard'
                  ? choice.reason?.trim()
                  : undefined,
            })),
          }),
      };
      const result = await (isDelivery ? submitDelivery : submitReturn)(
        input,
        operationId,
      );
      if (result.status === 'success')
        onSaved(
          editing
            ? 'Dados atualizados.'
            : isDelivery
              ? 'Entrega registrada.'
              : 'Devolução registrada.',
        );
      else if (result.status === 'rejected') {
        const shortage = result.equipment
          ?.map(
            (row) => row.equipmentName + ' · faltam ' + row.shortageQuantity,
          )
          .join('; ');
        setMessage(
          (messages[result.code ?? ''] ?? 'Confira os dados da operação.') +
            (shortage ? ' ' + shortage : ''),
        );
      } else if (result.status === 'unavailable' || result.status === 'error') {
        setUncertain(true);
        setMessage(
          'Não foi possível confirmar o resultado. Reabra os detalhes para conferir o registro antes de tentar novamente.',
        );
      } else
        setMessage('Não foi possível executar a operação com a sessão atual.');
    } catch {
      setUncertain(true);
      setMessage(
        'Não foi possível confirmar o resultado. Reabra os detalhes para conferir o registro antes de tentar novamente.',
      );
    } finally {
      once.current = false;
      setBusy(false);
      onBusy(false);
    }
  }

  return (
    <form
      id={formId}
      onSubmit={submit}
      className="mt-5 space-y-3 rounded-lg border border-landing-border p-3 text-sm"
    >
      <h3 className="font-semibold">
        {editing
          ? 'Editar dados operacionais'
          : isDelivery
            ? 'Conferir e registrar entrega'
            : 'Conferir e registrar devolução'}
      </h3>
      <label className="block">
        Data e hora efetiva em São Paulo
        <AuthInput
          type="datetime-local"
          step="0.001"
          value={at}
          onChange={(e) => setAt(e.currentTarget.value)}
          readOnly={busy}
          required
          className="mt-1"
        />
      </label>
      <Button
        type="button"
        disabled={busy}
        className="border border-slate-300 bg-white text-landing-copy"
        onClick={() => setAt(eventDateTimeInput(new Date().toISOString()))}
      >
        Usar data e hora atuais
      </Button>
      {late && (
        <p className="text-amber-800" role="status">
          Atraso na devolução.
        </p>
      )}
      {isDelivery && (
        <label className="block">
          Responsável pelo recebimento
          <AuthInput
            value={receivedBy}
            onChange={(event) => setReceivedBy(event.currentTarget.value)}
            readOnly={busy}
            maxLength={150}
            required
            className="mt-1"
          />
        </label>
      )}
      {!editing &&
        (isDelivery ? (
          <fieldset className="space-y-2">
            <legend className="font-semibold">Itens conferidos</legend>
            {details.items.map((item) => (
              <label className="flex gap-2" key={item.id}>
                <input
                  type="checkbox"
                  checked={confirmed.includes(item.id)}
                  disabled={busy}
                  onChange={(e) => {
                    const checked = e.currentTarget.checked;
                    setConfirmed((current) =>
                      checked
                        ? [...current, item.id]
                        : current.filter((id) => id !== item.id),
                    );
                  }}
                />
                {item.name} · {item.quantity}
              </label>
            ))}
            <p role="status">
              {confirmed.length} de {details.items.length} itens conferidos
            </p>
          </fieldset>
        ) : (
          <fieldset className="space-y-3">
            <legend className="font-semibold">Conferência física</legend>
            {inspected.map(({ item, entry, damaged, lost, total }) => (
              <fieldset
                key={item.id}
                className="rounded border border-landing-border p-2"
              >
                <legend className="px-1 font-semibold">{item.name}</legend>
                <p>
                  Entregue {item.expectedQuantity} · Contabilizado{' '}
                  {Number.isFinite(total) ? total : 0} · Pendente{' '}
                  {Math.max(
                    0,
                    Number(item.expectedQuantity) -
                      (Number.isFinite(total) ? total : 0),
                  )}
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(['fit', 'damaged', 'lost'] as const).map((field) => (
                    <label key={field}>
                      {field === 'fit'
                        ? 'Aptas'
                        : field === 'damaged'
                          ? 'Avariadas'
                          : 'Perdidas'}
                      <AuthInput
                        type="number"
                        min={0}
                        max={2147483647}
                        step={1}
                        value={entry[field]}
                        readOnly={busy}
                        onChange={(e) =>
                          update(item.id, field, e.currentTarget.value)
                        }
                        className="mt-1"
                      />
                    </label>
                  ))}
                </div>
                {damaged > 0 && (
                  <label className="mt-2 block">
                    Descrição da avaria
                    <textarea
                      className={inputClass}
                      value={entry.damageDescription}
                      onChange={(e) =>
                        update(
                          item.id,
                          'damageDescription',
                          e.currentTarget.value,
                        )
                      }
                      required
                      readOnly={busy}
                    />
                  </label>
                )}
                {lost > 0 && (
                  <label className="mt-2 block">
                    Descrição da perda
                    <textarea
                      className={inputClass}
                      value={entry.lossDescription}
                      onChange={(e) =>
                        update(
                          item.id,
                          'lossDescription',
                          e.currentTarget.value,
                        )
                      }
                      required
                      readOnly={busy}
                    />
                  </label>
                )}
              </fieldset>
            ))}
            <p role="status">
              Total entregue {expectedTotal} · Total contabilizado {returnTotal}{' '}
              · Pendente {Math.max(0, expectedTotal - returnTotal)}
            </p>
          </fieldset>
        ))}
      {!isDelivery && !editing && (
        <section className="space-y-2" aria-label="Ocorrências da vistoria">
          <h3 className="font-semibold">Ocorrências da vistoria</h3>
          {observed.size > 0 ? (
            <ul className="list-disc pl-5">
              {[...observed.entries()].map(([key, item]) => (
                <li key={key}>
                  {incidentKinds[item.type].label}
                  {item.name ? ' · ' + item.name : ''}
                  {item.quantity !== null ? ' · ' + item.quantity + ' un.' : ''}
                  {' · '}
                  {reconciliation.some(
                    (row) =>
                      row.key === key &&
                      (row.automatic ||
                        (row.choice?.decision === 'confirm' && row.match)),
                  )
                    ? 'Confirma relato'
                    : 'Nova ocorrência'}
                </li>
              ))}
            </ul>
          ) : (
            <p>Nenhuma ocorrência constatada nos campos preenchidos.</p>
          )}
          {reconciliation.map(({ item, actual, match, automatic, choice }) => (
            <fieldset
              key={item.id}
              disabled={busy}
              className="space-y-2 rounded border border-landing-border p-3"
            >
              <legend className="font-medium">
                Relato preliminar de{' '}
                {incidentKinds[item.type].label.toLowerCase()}
                {item.equipmentId
                  ? ' · ' +
                    (details.items.find((eq) => eq.id === item.equipmentId)
                      ?.name ?? 'Equipamento')
                  : ''}
              </legend>
              <p className="wrap-anywhere">{item.description}</p>
              <p>
                {item.type === 'ATRASO'
                  ? actual
                    ? 'Atraso constatado'
                    : 'Atraso ausente nesta vistoria'
                  : `Relatadas ${item.quantity} · Constatadas ${actual?.quantity ?? 0}`}
              </p>
              {automatic ? (
                <p>
                  Relato compatível. A confirmação preserva a descrição
                  original.
                </p>
              ) : (
                <>
                  <label className="block">
                    Conciliação do relato
                    <select
                      className={inputClass}
                      value={choice?.decision ?? ''}
                      onChange={(event) => {
                        const decision = event.currentTarget.value as
                          'confirm' | 'discard' | '';
                        setDecisions((previous) => ({
                          ...previous,
                          [item.id]: {
                            decision: decision || undefined,
                            reason: previous[item.id]?.reason,
                          },
                        }));
                      }}
                    >
                      <option value="">Selecione</option>
                      {match && (
                        <option value="confirm">Confirmar este relato</option>
                      )}
                      <option value="discard">Descartar relato</option>
                    </select>
                  </label>
                  {choice?.decision === 'discard' && (
                    <label className="block">
                      Justificativa de descarte
                      <textarea
                        className={inputClass}
                        required
                        maxLength={6000}
                        value={choice.reason ?? ''}
                        onChange={(event) => {
                          const reason = event.currentTarget.value;
                          setDecisions((previous) => ({
                            ...previous,
                            [item.id]: { decision: 'discard', reason },
                          }));
                        }}
                      />
                    </label>
                  )}
                </>
              )}
            </fieldset>
          ))}
        </section>
      )}
      <label className="block">
        Observações
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.currentTarget.value)}
          readOnly={busy}
          className={inputClass}
        />
      </label>
      {message && (
        <p role="alert" className="text-red-700">
          {message}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          disabled={busy}
          className="border border-slate-300 bg-white text-landing-copy"
          onClick={onClose}
        >
          Voltar
        </Button>
        <Button
          type="submit"
          disabled={!canSave || busy || uncertain}
          className="bg-landing-blue text-white"
        >
          {busy
            ? 'Salvando…'
            : editing
              ? 'Salvar alterações'
              : isDelivery
                ? 'Confirmar entrega'
                : 'Confirmar devolução'}
        </Button>
      </div>
    </form>
  );
}
