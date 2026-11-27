'use client';

import { useId, useState, type SubmitEvent } from 'react';
import { AuthInput } from '@/components/auth/auth-input';
import { Button } from '@/components/ui/button';
import type {
  EquipmentCategoriesResult,
  EquipmentFields,
} from '@/services/equipment-types';

export function EquipmentForm({
  existing,
  categories,
  canSave,
  busy,
  serverErrors,
  onSave,
  onCancel,
}: {
  existing?: EquipmentFields;
  categories?: EquipmentCategoriesResult;
  canSave: boolean;
  busy: boolean;
  serverErrors: EquipmentFields;
  onSave: (fields: EquipmentFields) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const [errors, setErrors] = useState<EquipmentFields>({});
  const options =
    categories?.status === 'ready'
      ? categories.categories.filter(({ active }) => active)
      : [];
  const hasCategoryField = !existing || 'categoryId' in existing;
  const hasCategoryOptions = hasCategoryField && options.length > 0;
  const showName = !existing || 'name' in existing;
  const showCharacteristics = !existing || 'characteristics' in existing;
  const disabled =
    busy ||
    !canSave ||
    (!existing
      ? !hasCategoryOptions
      : !showName && !showCharacteristics && !hasCategoryOptions);

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    const values: EquipmentFields = {};
    const validation: EquipmentFields = {};
    const controls = event.currentTarget.elements;
    const field = (key: keyof EquipmentFields) =>
      controls.namedItem(`${id}-${key}`) as
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

    if (showName) {
      values.name = field('name').value.trim();
      if (!values.name) validation.name = 'Informe o nome do equipamento.';
    }
    if (showCharacteristics) {
      values.characteristics = field('characteristics').value.trim();
      if (!values.characteristics)
        validation.characteristics =
          'Informe as características do equipamento.';
    }
    if (hasCategoryOptions) {
      const selected = field('categoryId').value;
      if (selected) values.categoryId = selected;
      if (
        (!existing || selected) &&
        !options.some(({ id }) => id === selected)
      ) {
        validation.categoryId = 'Selecione uma categoria cadastrada.';
      }
    }
    values.dailyRate = field('dailyRate').value;
    if (!existing) values.initialQuantity = field('initialQuantity').value;

    setErrors(validation);
    const first = (Object.keys(validation) as (keyof EquipmentFields)[])[0];
    if (first) field(first).focus();
    else onSave(values);
  }

  const categoryHint =
    categories?.status === 'ready'
      ? 'Cadastre uma categoria antes de vincular um equipamento.'
      : categories
        ? 'Não foi possível consultar as categorias cadastradas.'
        : 'Carregando categorias…';

  function fieldProps(key: keyof EquipmentFields) {
    const error = errors[key] ?? serverErrors[key];
    return {
      id: `${id}-${key}`,
      'aria-invalid': Boolean(error),
      'aria-describedby': error ? `${id}-${key}-erro` : undefined,
      onChange: () =>
        setErrors((current) => ({ ...current, [key]: undefined })),
    };
  }

  function fieldError(key: keyof EquipmentFields) {
    const message = errors[key] ?? serverErrors[key];
    return (
      message && (
        <p
          id={`${id}-${key}-erro`}
          role="alert"
          className="mt-1.5 text-sm text-red-700"
        >
          {message}
        </p>
      )
    );
  }

  return (
    <form noValidate method="post" onSubmit={submit} className="space-y-4">
      {showName && (
        <div>
          <label htmlFor={`${id}-name`} className="block text-sm font-medium">
            Nome do equipamento
          </label>
          <AuthInput
            {...fieldProps('name')}
            type="text"
            defaultValue={existing?.name}
            readOnly={busy}
            required
            className="mt-1.5"
          />
          {fieldError('name')}
        </div>
      )}
      {showCharacteristics && (
        <div>
          <label
            htmlFor={`${id}-characteristics`}
            className="block text-sm font-medium"
          >
            Características
          </label>
          <textarea
            {...fieldProps('characteristics')}
            rows={3}
            defaultValue={existing?.characteristics}
            readOnly={busy}
            required
            className="mt-1.5 w-full resize-y rounded-lg border border-slate-300 p-3 text-base focus-visible:outline-2 focus-visible:outline-landing-blue sm:text-sm"
          />
          {fieldError('characteristics')}
        </div>
      )}
      {hasCategoryField && (
        <div>
          <label
            htmlFor={`${id}-categoryId`}
            className="block text-sm font-medium"
          >
            Categoria
          </label>
          <select
            key={hasCategoryOptions ? 'ready' : 'pending'}
            {...fieldProps('categoryId')}
            disabled={!hasCategoryOptions || busy}
            defaultValue={
              hasCategoryOptions &&
              options.some(({ id }) => id === existing?.categoryId)
                ? existing?.categoryId
                : ''
            }
            aria-describedby={
              hasCategoryOptions
                ? fieldProps('categoryId')['aria-describedby']
                : `${id}-categoria-ajuda`
            }
            required
            className="mt-1.5 h-[42px] w-full rounded-lg border border-slate-300 bg-white px-3 text-base focus-visible:outline-2 focus-visible:outline-landing-blue disabled:bg-slate-50 sm:text-sm"
          >
            <option value="">
              {existing ? 'Manter categoria atual' : 'Selecione uma categoria'}
            </option>
            {options.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          {!hasCategoryOptions && (
            <p
              id={`${id}-categoria-ajuda`}
              role="status"
              className="mt-1.5 text-sm text-landing-muted"
            >
              {categoryHint}
            </p>
          )}
          {fieldError('categoryId')}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {!existing && (
          <div>
            <label
              htmlFor={`${id}-initialQuantity`}
              className="block text-sm font-medium"
            >
              Quantidade inicial
            </label>
            <AuthInput
              {...fieldProps('initialQuantity')}
              inputMode="numeric"
              defaultValue="0"
              readOnly={busy}
              required
              className="mt-1.5"
            />
            {fieldError('initialQuantity')}
          </div>
        )}
        <div>
          <label
            htmlFor={`${id}-dailyRate`}
            className="block text-sm font-medium"
          >
            Diária (R$)
          </label>
          <AuthInput
            {...fieldProps('dailyRate')}
            inputMode="decimal"
            defaultValue={existing?.dailyRate}
            placeholder="0,00"
            readOnly={busy}
            required
            className="mt-1.5"
          />
          {fieldError('dailyRate')}
        </div>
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
          disabled={disabled}
          aria-busy={busy}
          className="bg-landing-blue text-white hover:bg-landing-link"
        >
          {busy ? (existing ? 'Atualizando…' : 'Salvando…') : 'Salvar'}
        </Button>
      </div>
    </form>
  );
}
