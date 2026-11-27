'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useId, useState } from 'react';
import { AuthInput } from '@/components/auth/auth-input';
import { Button } from '@/components/ui/button';
import { IconAction } from '@/components/ui/record-toolbar';
import { formatBrlCents } from '@/lib/brl';
import type {
  KitEquipmentResult,
  KitItemDetails,
} from '@/services/catalog-types';

export type KitDraftItem = Omit<KitItemDetails, 'quantity'> & {
  quantity: string;
};

export function KitEquipmentSelector({
  result,
  items,
  busy,
  error,
  onChange,
}: {
  result?: KitEquipmentResult;
  items: KitDraftItem[];
  busy: boolean;
  error?: string;
  onChange: (items: KitDraftItem[]) => void;
}) {
  const id = useId();
  const [selectedId, setSelectedId] = useState('');
  const options =
    result?.status === 'ready'
      ? result.equipment.filter(
          (candidate) =>
            !items.some((item) => item.equipmentId === candidate.id),
        )
      : [];
  const selected = options.find(({ id }) => id === selectedId);

  function addSelected() {
    if (!selected || busy) return;
    onChange([
      ...items,
      {
        equipmentId: selected.id,
        name: selected.name,
        assetReference: selected.assetReference,
        active: selected.active,
        quantityTotal: selected.quantityTotal,
        dailyRateCents: selected.dailyRateCents,
        quantity: '1',
      },
    ]);
    setSelectedId('');
  }

  const hint = !result
    ? 'Carregando equipamentos…'
    : result.status !== 'ready'
      ? 'Não foi possível consultar os equipamentos da empresa.'
      : result.equipment.length === 0
        ? 'Cadastre equipamentos antes de montar um kit.'
        : 'Todos os equipamentos da lista já foram incluídos.';

  return (
    <fieldset
      tabIndex={-1}
      aria-describedby={error ? `${id}-erro` : undefined}
      className="min-w-0 space-y-3 rounded-xl border border-landing-border p-3 focus-visible:outline-2 focus-visible:outline-landing-blue"
    >
      <legend className="px-1 text-sm font-semibold">Composição do kit</legend>
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1 basis-44 text-sm font-medium">
          Equipamento
          <select
            id={id}
            value={selectedId}
            onChange={(event) => setSelectedId(event.currentTarget.value)}
            disabled={!options.length || busy}
            aria-describedby={!options.length ? `${id}-ajuda` : undefined}
            className="mt-1.5 block h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus-visible:outline-2 focus-visible:outline-landing-blue disabled:bg-slate-50"
          >
            <option value="">Selecione um equipamento</option>
            {options.map(({ id, name, quantityTotal }) => (
              <option key={id} value={id}>
                {name}
                {` · saldo físico ${quantityTotal}`}
              </option>
            ))}
          </select>
        </label>
        <Button
          type="button"
          disabled={!selected || busy}
          onClick={addSelected}
          className="h-[42px] bg-landing-blue text-white hover:bg-landing-link"
        >
          <Plus aria-hidden="true" size={16} />
          Adicionar
        </Button>
      </div>
      {!options.length && (
        <p
          id={`${id}-ajuda`}
          role="status"
          className="text-sm text-landing-muted"
        >
          {hint}
        </p>
      )}
      {items.length > 0 && (
        <ul
          aria-label="Equipamentos selecionados"
          className="divide-y divide-landing-border"
        >
          {items.map((item) => (
            <li
              key={item.equipmentId}
              className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-end gap-2 py-2"
            >
              <div className="min-w-0 self-center text-sm wrap-anywhere">
                <p className="font-medium">{item.name}</p>
                <p className="text-xs text-landing-muted">
                  Saldo físico {item.quantityTotal} ·{' '}
                  {formatBrlCents(item.dailyRateCents)} por dia
                  {!item.active && ' · Inativo'}
                </p>
                {Number(item.quantity) > item.quantityTotal && (
                  <p className="text-xs text-amber-800">
                    Quantidade acima do saldo físico atual.
                  </p>
                )}
                {item.assetReference && (
                  <p className="text-xs text-landing-muted">
                    {item.assetReference}
                  </p>
                )}
              </div>
              <label className="text-xs font-medium">
                Quantidade<span className="sr-only"> de {item.name}</span>
                <AuthInput
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  value={item.quantity}
                  readOnly={busy}
                  aria-describedby={error ? `${id}-erro` : undefined}
                  className="mt-1 block w-[5.25rem] px-2"
                  onChange={(event) => {
                    const quantity = event.currentTarget.value;
                    onChange(
                      items.map((entry) =>
                        entry.equipmentId === item.equipmentId
                          ? { ...entry, quantity }
                          : entry,
                      ),
                    );
                  }}
                />
              </label>
              <IconAction
                label={`Remover ${item.name}`}
                disabled={busy}
                className="mb-1"
                onClick={() =>
                  onChange(
                    items.filter(
                      (entry) => entry.equipmentId !== item.equipmentId,
                    ),
                  )
                }
              >
                <Trash2 aria-hidden="true" size={16} />
              </IconAction>
            </li>
          ))}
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
