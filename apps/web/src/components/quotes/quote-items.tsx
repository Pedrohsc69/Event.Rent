'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useId, useState } from 'react';
import { AuthInput } from '@/components/auth/auth-input';
import { Button } from '@/components/ui/button';
import { IconAction } from '@/components/ui/record-toolbar';
import {
  formatQuoteMoney,
  parseQuoteMoney,
  parseQuoteQuantity,
  quoteSubtotal,
} from '@/lib/quote-money';
import type {
  QuoteItemKind,
  QuoteItemOption,
  QuoteLine,
  QuotePricing,
} from '@/services/quote-types';

export type QuoteDraftLine = {
  id?: string;
  option: QuoteItemOption;
  quantity: string;
  price: string;
  initialPrice?: number;
};

export function makeQuoteDraftLine(
  option: QuoteItemOption,
  line?: QuoteLine,
): QuoteDraftLine {
  const initialPrice = line?.unitPriceCents ?? option.unitPriceCents;
  return {
    id: line?.id,
    option,
    quantity: String(line?.quantity ?? 1),
    initialPrice,
    price:
      initialPrice === undefined
        ? ''
        : formatQuoteMoney(initialPrice).replace(/^R\$\s*/, ''),
  };
}

export function readQuoteDraftLine(line: QuoteDraftLine, days?: number) {
  const quantity = parseQuoteQuantity(line.quantity);
  const unitPriceCents = parseQuoteMoney(line.price);
  const subtotal =
    quantity !== undefined && unitPriceCents !== undefined && days !== undefined
      ? quoteSubtotal(quantity, unitPriceCents, days)
      : undefined;
  return { quantity, unitPriceCents, subtotal };
}

export function quoteStockPreview(
  options: QuoteItemOption[],
  lines: QuoteDraftLine[],
  quantities: (number | undefined)[],
) {
  const demand = new Map<string, bigint>();
  function add(equipmentId: string, quantity: bigint) {
    demand.set(equipmentId, (demand.get(equipmentId) ?? BigInt(0)) + quantity);
  }
  lines.forEach(({ option }, index) => {
    const quantity = quantities[index];
    if (quantity === undefined) return;
    if (option.kind === 'equipment') add(option.id, BigInt(quantity));
    for (const part of option.components ?? [])
      add(part.equipmentId, BigInt(part.quantity) * BigInt(quantity));
  });
  return options.filter(
    ({ kind, id, physicalStock }) =>
      kind === 'equipment' &&
      physicalStock !== undefined &&
      (demand.get(id) ?? BigInt(0)) > BigInt(physicalStock),
  );
}

const kindLabels: Record<QuoteItemKind, string> = {
  equipment: 'Equipamento',
  kit: 'Kit',
};
const selectStyle =
  'mt-1.5 block h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus-visible:outline-2 focus-visible:outline-landing-blue disabled:bg-slate-50';

export function QuoteItems({
  options,
  lines,
  pricing,
  days,
  busy,
  unavailable,
  error,
  onChange,
}: {
  options: QuoteItemOption[];
  lines: QuoteDraftLine[];
  pricing?: QuotePricing;
  days?: number;
  busy: boolean;
  unavailable: boolean;
  error?: string;
  onChange: (lines: QuoteDraftLine[]) => void;
}) {
  const id = useId();
  const [kind, setKind] = useState<QuoteItemKind>('equipment');
  const [itemId, setItemId] = useState('');
  const available = options.filter(
    (option) =>
      option.kind === kind &&
      !lines.some(
        ({ option: existing }) =>
          existing.id === option.id && existing.kind === kind,
      ),
  );
  const selected = available.find((option) => option.id === itemId);

  return (
    <fieldset
      id={id}
      tabIndex={-1}
      aria-describedby={error ? `${id}-erro` : undefined}
      className="min-w-0 space-y-4 rounded-xl border border-landing-border bg-white p-4 focus-visible:outline-2 focus-visible:outline-landing-blue sm:p-6"
    >
      <legend className="px-1 text-base font-semibold text-landing-ink">
        Equipamentos e kits
      </legend>
      <div className="grid items-end gap-3 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
        <label className="text-sm font-medium">
          Tipo de item
          <select
            value={kind}
            disabled={busy}
            onChange={(event) => {
              setKind(event.currentTarget.value as QuoteItemKind);
              setItemId('');
            }}
            className={selectStyle}
          >
            <option value="equipment">Equipamento</option>
            <option value="kit">Kit</option>
          </select>
        </label>
        <label className="min-w-0 text-sm font-medium">
          Item
          <select
            value={itemId}
            onChange={(event) => setItemId(event.currentTarget.value)}
            disabled={busy || !available.length}
            aria-describedby={
              !available.length ? `${id}-item-ajuda` : undefined
            }
            className={selectStyle}
          >
            <option value="">Selecione um item</option>
            {available.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
                {option.reference && ` · ${option.reference}`}
              </option>
            ))}
          </select>
        </label>
        <Button
          type="button"
          disabled={!selected || busy}
          onClick={() => {
            if (!selected) return;
            onChange([...lines, makeQuoteDraftLine(selected)]);
            setItemId('');
          }}
          className="h-[42px] bg-landing-blue text-white hover:bg-landing-link"
        >
          <Plus aria-hidden="true" size={16} />
          Adicionar item
        </Button>
      </div>
      {!available.length && (
        <p id={`${id}-item-ajuda`} className="text-sm text-landing-muted">
          {unavailable
            ? 'A consulta aos equipamentos e kits da empresa está indisponível.'
            : 'Nenhum item adicional deste tipo está disponível para seleção.'}
        </p>
      )}
      {pricing && <p className="text-xs text-landing-muted">{pricing.label}</p>}
      {lines.length > 0 && (
        <ul
          aria-label="Itens da proposta"
          className="divide-y divide-landing-border"
        >
          {lines.map((line, index) => {
            const { option } = line;
            const { quantity, unitPriceCents, subtotal } = readQuoteDraftLine(
              line,
              days,
            );
            const update = (field: 'quantity' | 'price', value: string) =>
              onChange(
                lines.map((entry, entryIndex) =>
                  entryIndex === index ? { ...entry, [field]: value } : entry,
                ),
              );
            return (
              <li
                key={line.id ?? `${option.kind}:${option.id}`}
                className="grid items-end gap-3 py-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]"
              >
                <div className="min-w-0 self-center text-sm wrap-anywhere">
                  <p className="font-semibold">{option.name}</p>
                  <p className="text-xs text-landing-muted">
                    {kindLabels[option.kind]}
                    {option.reference && ` · ${option.reference}`}
                  </p>
                  {!!option.components?.length && (
                    <ul
                      aria-label="Componentes por kit"
                      className="mt-1 text-xs"
                    >
                      {option.components.map((part) => (
                        <li key={part.equipmentId}>
                          {part.quantity} × {part.name}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="flex flex-wrap items-end gap-3">
                  <label className="text-xs font-medium">
                    Quantidade<span className="sr-only"> de {option.name}</span>
                    <AuthInput
                      type="number"
                      min={1}
                      step={1}
                      inputMode="numeric"
                      value={line.quantity}
                      readOnly={busy}
                      aria-invalid={Boolean(error && quantity === undefined)}
                      className="mt-1 block w-20 px-2"
                      onChange={(event) =>
                        update('quantity', event.currentTarget.value)
                      }
                    />
                  </label>
                  {pricing && (
                    <>
                      <label className="text-xs font-medium">
                        Diária (R$)
                        <span className="sr-only"> de {option.name}</span>
                        <AuthInput
                          inputMode="decimal"
                          value={line.price}
                          placeholder="0,00"
                          readOnly={busy}
                          aria-invalid={Boolean(
                            error && unitPriceCents === undefined,
                          )}
                          className="mt-1 block w-32 px-2"
                          onChange={(event) =>
                            update('price', event.currentTarget.value)
                          }
                        />
                      </label>
                      <p className="self-center text-xs font-medium">
                        Subtotal{' '}
                        <span className="block text-sm font-semibold">
                          {formatQuoteMoney(subtotal)}
                        </span>
                      </p>
                    </>
                  )}
                </div>
                <IconAction
                  label={`Remover ${option.name}`}
                  disabled={busy}
                  onClick={() =>
                    onChange(
                      lines.filter((_, entryIndex) => entryIndex !== index),
                    )
                  }
                >
                  <Trash2 aria-hidden="true" size={16} />
                </IconAction>
              </li>
            );
          })}
        </ul>
      )}
      {error && (
        <p id={`${id}-erro`} role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </fieldset>
  );
}
