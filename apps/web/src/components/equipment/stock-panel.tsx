'use client';

import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import {
  queryStockHistory,
  queryEquipmentAvailability,
  submitStockMovement,
} from '@/app/(workspace)/equipamentos/actions';
import { AuthInput } from '@/components/auth/auth-input';
import { HistoryLink } from '@/components/operations/operation-history';
import { operationRef } from '@/services/operations-types';
import { Button } from '@/components/ui/button';
import { DataPagination } from '@/components/ui/data-pagination';
import { formatWorkspaceDateTime } from '@/lib/calendar-date';
import { eventLocalInstant } from '@/lib/event-date-time';
import type { EquipmentAvailabilityResult } from '@/services/reservation-types';
import type {
  StockHistory,
  StockMovementInput,
} from '@/services/equipment-types';
import { equipmentFailureMessage } from './equipment-display';

const number = new Intl.NumberFormat('pt-BR');
const labels = { ENTRADA: 'Entrada', BAIXA: 'Baixa', AJUSTE: 'Ajuste' };
const pageSize = 10;
const maxStock = 2147483647;
const inputClass =
  'mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm';

export function StockPanel({
  id,
  busy,
  onBusy,
  onSaved,
}: {
  id: string;
  busy: boolean;
  onBusy: (busy: boolean) => void;
  onSaved: () => void;
}) {
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<StockHistory>();
  const [type, setType] = useState<StockMovementInput['type']>('ENTRADA');
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const trying = useRef(false);
  const history = result?.status === 'ready' ? result : undefined;
  const amount = /^[+-]?\d+$/.test(quantity.trim()) ? Number(quantity) : NaN;
  const validAmount =
    Number.isInteger(amount) &&
    amount !== 0 &&
    amount >= -2147483648 &&
    amount <= maxStock &&
    (type === 'AJUSTE' || amount > 0);
  const preview =
    history && validAmount
      ? history.quantityTotal + (type === 'BAIXA' ? -amount : amount)
      : undefined;

  useEffect(() => {
    let current = true;
    void queryStockHistory(id, page).then(
      (value) => {
        if (current) setResult(value);
      },
      () => {
        if (current) setResult({ status: 'error' });
      },
    );
    return () => {
      current = false;
    };
  }, [id, page, revision]);

  function refresh(nextPage: number) {
    setResult(undefined);
    setPage(nextPage);
    setRevision((previous) => previous + 1);
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!history?.canMove || trying.current) return;
    setConfirmed(false);
    if (!validAmount || !reason.trim()) {
      setMessage('Informe a quantidade inteira e o motivo da movimentação.');
      return;
    }
    trying.current = true;
    onBusy(true);
    setMessage('');
    try {
      const outcome = await submitStockMovement(id, {
        type,
        quantity: amount,
        reason: reason.trim(),
      });
      if (outcome.status === 'success') {
        setQuantity('');
        setReason('');
        setConfirmed(true);
        setMessage('Movimentação registrada com sucesso.');
        onSaved();
        refresh(1);
      } else if (
        outcome.status === 'stock-reduction-conflicts-with-reservations' ||
        outcome.status === 'equipment-incident-pending'
      ) {
        setMessage(outcome.message);
        refresh(page);
      } else if (
        outcome.status === 'insufficient-stock' ||
        outcome.status === 'stock-limit'
      ) {
        setMessage(
          outcome.status === 'insufficient-stock'
            ? 'Saldo físico insuficiente para esta movimentação.'
            : 'A movimentação ultrapassa o limite do saldo físico.',
        );
        refresh(page);
      } else if (outcome.status === 'invalid') {
        setMessage('Confira a quantidade e o motivo antes de confirmar.');
      } else if (
        outcome.status === 'error' ||
        outcome.status === 'unavailable'
      ) {
        setMessage(
          'Não foi possível confirmar a movimentação. Confira o histórico antes de enviar novamente.',
        );
        refresh(1);
      } else {
        setMessage(equipmentFailureMessage[outcome.status]);
      }
    } catch {
      setMessage(
        'Não foi possível confirmar a movimentação. Confira o histórico antes de enviar novamente.',
      );
      refresh(1);
    } finally {
      trying.current = false;
      onBusy(false);
    }
  }

  return (
    <div className="space-y-4 text-sm">
      {history && (
        <div className="rounded-lg bg-slate-100 p-3">
          <p>
            Estoque registrado{' '}
            <strong>{number.format(history.quantityTotal)}</strong>
          </p>
          <p>
            Capacidade física imediata{' '}
            <strong>{history.immediateAvailable}</strong>
          </p>
          <p>
            Posse externa {history.externalQuantity} · Avarias pendentes{' '}
            {history.damagedQuantity} · Perdas pendentes {history.lostQuantity}
          </p>
          <p>
            Em manutenção {history.maintenanceQuantity ?? 0} · Irrecuperáveis
            aguardando baixa {history.unrecoverableQuantity ?? 0}
          </p>
          {Number(history.immediateDeficit) > 0 && (
            <p className="text-red-700">
              Déficit operacional {history.immediateDeficit}
            </p>
          )}
        </div>
      )}
      {history && <EquipmentAvailability id={id} key={revision} />}
      {history?.canMove && (
        <form method="post" onSubmit={submit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <label>
              Tipo de movimentação
              <select
                value={type}
                onChange={(event) =>
                  setType(
                    event.currentTarget.value as StockMovementInput['type'],
                  )
                }
                disabled={busy}
                className={inputClass}
              >
                {Object.entries(labels).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Quantidade
              <AuthInput
                value={quantity}
                onChange={(event) => setQuantity(event.currentTarget.value)}
                readOnly={busy}
                required
                className="mt-1"
              />
            </label>
          </div>
          <label className="block">
            Motivo
            <textarea
              value={reason}
              onChange={(event) => setReason(event.currentTarget.value)}
              readOnly={busy}
              required
              rows={2}
              className={inputClass}
            />
          </label>
          {preview !== undefined && (
            <p>
              Prévia do saldo <strong>{number.format(preview)}</strong>
            </p>
          )}
          <Button
            type="submit"
            disabled={busy}
            className="bg-landing-blue text-white hover:bg-landing-link"
          >
            Confirmar movimentação
          </Button>
        </form>
      )}
      {message && (
        <p
          role={confirmed ? 'status' : 'alert'}
          className={confirmed ? 'text-emerald-800' : 'text-red-700'}
        >
          {message}
        </p>
      )}
      {!result && <p role="status">Carregando histórico…</p>}
      {result && !history && (
        <div>
          <p role="alert">
            {
              equipmentFailureMessage[
                result.status as keyof typeof equipmentFailureMessage
              ]
            }
          </p>
          <Button type="button" onClick={() => refresh(page)}>
            Tentar novamente
          </Button>
        </div>
      )}
      {history && (
        <section
          aria-label="Histórico de movimentações"
          className="overflow-x-auto rounded-lg border border-slate-200"
        >
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-100">
              <tr>
                {[
                  'Tipo',
                  'Quantidade',
                  'Motivo',
                  'Responsável',
                  'Data e hora',
                ].map((text) => (
                  <th key={text} scope="col" className="p-2">
                    {text}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {history.movements.map((row) => {
                const date = formatWorkspaceDateTime(row.createdAt);
                return (
                  <tr key={row.id}>
                    <td className="p-2">{labels[row.type]}</td>
                    <td className="p-2">{number.format(row.quantity)}</td>
                    <td className="p-2 wrap-anywhere">
                      {row.reason}
                      {row.incidentId && (
                        <div>
                          <HistoryLink
                            href={
                              '/ocorrencias-cobrancas?ocorrencia=' +
                              row.incidentId
                            }
                          >
                            Ocorrência {operationRef(row.incidentId)}
                          </HistoryLink>
                        </div>
                      )}
                      {row.maintenanceId && (
                        <div>
                          <HistoryLink
                            href={'/manutencao?registro=' + row.maintenanceId}
                          >
                            Manutenção {operationRef(row.maintenanceId)}
                          </HistoryLink>
                        </div>
                      )}
                    </td>
                    <td className="p-2">{row.registeredBy}</td>
                    <td className="p-2">
                      {date?.date} {date?.time}
                    </td>
                  </tr>
                );
              })}
              {!history.movements.length && (
                <tr>
                  <td colSpan={5} className="p-3">
                    Nenhuma movimentação registrada.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <DataPagination
            recordLabel="movimentações"
            query={{ page, pageSize }}
            pageSizes={[pageSize]}
            pageSizeDisabled
            length={history.movements.length}
            filteredTotal={history.filteredTotal}
            busy={busy}
            onPage={refresh}
            onPageSize={() => {}}
          />
        </section>
      )}
    </div>
  );
}

function EquipmentAvailability({ id }: { id: string }) {
  const [result, setResult] = useState<EquipmentAvailabilityResult>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function check(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const instant = (value: FormDataEntryValue | null) => {
      const [date, time] = String(value ?? '').split('T');
      return time ? eventLocalInstant(date, time) : undefined;
    };
    const start = instant(form.get('start'));
    const end = instant(form.get('end'));
    setResult(undefined);
    setMessage('');
    if (
      !start ||
      !end ||
      Date.parse(end) <= Date.parse(start) ||
      Date.parse(start) < Date.now()
    ) {
      setMessage('Informe um período futuro válido.');
      return;
    }
    setBusy(true);
    try {
      const report = await queryEquipmentAvailability(id, start, end);
      if (report.status === 'ready') setResult(report);
      else setMessage('Não foi possível consultar este período.');
    } catch {
      setMessage('Não foi possível consultar este período.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="rounded-lg border border-slate-200 p-3">
      <summary className="cursor-pointer font-semibold">
        Consultar disponibilidade por período
      </summary>
      <form onSubmit={check} className="mt-3 space-y-2">
        <label className="block">
          Início em São Paulo{' '}
          <AuthInput name="start" type="datetime-local" required />
        </label>
        <label className="block">
          Fim em São Paulo{' '}
          <AuthInput name="end" type="datetime-local" required />
        </label>
        <Button
          type="submit"
          disabled={busy}
          className="border border-slate-300 bg-white text-landing-copy hover:bg-slate-100"
        >
          {busy ? 'Consultando…' : 'Consultar disponibilidade'}
        </Button>
      </form>
      {message && (
        <p role="alert" className="mt-2">
          {message}
        </p>
      )}
      {result?.status === 'ready' && (
        <div className="mt-2" role="status">
          <p>
            Período consultado {formatWorkspaceDateTime(result.startAt)?.date}{' '}
            {formatWorkspaceDateTime(result.startAt)?.time} a{' '}
            {formatWorkspaceDateTime(result.endAt)?.date}{' '}
            {formatWorkspaceDateTime(result.endAt)?.time}
          </p>
          <p>
            Saldo físico {result.physicalStock} · Pico comprometido{' '}
            {result.peakCommitted} · Disponível {result.availableQuantity}
          </p>
          {!result.active && <p>Equipamento inativo.</p>}
          {Number(result.operationalDeficit) > 0 && (
            <p className="text-red-700">
              Déficit operacional no período {result.operationalDeficit}
            </p>
          )}
        </div>
      )}
    </details>
  );
}
