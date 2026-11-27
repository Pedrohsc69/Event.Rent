'use client';

import { useId, useState, type SubmitEvent } from 'react';
import { AuthInput } from '@/components/auth/auth-input';
import { Button } from '@/components/ui/button';
import type {
  CatalogDetailsResult,
  CatalogErrors,
  CatalogFields,
  CatalogKind,
  KitEquipmentResult,
} from '@/services/catalog-types';
import { validateKitItems } from './catalog-display';
import {
  KitEquipmentSelector,
  type KitDraftItem,
} from './kit-equipment-selector';

export function CatalogForm({
  kind,
  existing,
  hasDescriptionField,
  equipment,
  busy,
  canSave,
  serverErrors,
  clearServerError,
  onCancel,
  onSave,
}: {
  kind: CatalogKind;
  existing?: Extract<
    CatalogDetailsResult,
    { status: 'ready' }
  >['editableFields'];
  hasDescriptionField: boolean;
  equipment?: KitEquipmentResult;
  busy: boolean;
  canSave: boolean;
  serverErrors: CatalogErrors;
  clearServerError: (field: keyof CatalogErrors) => void;
  onCancel: () => void;
  onSave: (fields: CatalogFields) => void;
}) {
  const id = useId();
  const [errors, setErrors] = useState<CatalogErrors>({});
  const [items, setItems] = useState<KitDraftItem[]>(() =>
    (existing?.items ?? []).map((item) => ({
      ...item,
      quantity: String(item.quantity),
    })),
  );
  const nameLabel = kind === 'kits' ? 'Nome do kit' : 'Nome da categoria';
  const showName = !existing || 'name' in existing;
  const showDescription = existing
    ? 'description' in existing
    : hasDescriptionField;
  const showComposition = kind === 'kits' && (!existing || 'items' in existing);
  const showDailyRate = kind === 'kits';
  const hasEquipmentOptions =
    equipment?.status === 'ready' && equipment.equipment.length > 0;
  const disabled =
    busy || !canSave || (!existing && showComposition && !hasEquipmentOptions);

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    const controls = event.currentTarget.elements;
    const fields: CatalogFields = {};
    const validation: CatalogErrors = {};
    if (showName) {
      fields.name = (
        controls.namedItem(`${id}-nome`) as HTMLInputElement
      ).value.trim();
      if (!fields.name)
        validation.name =
          kind === 'kits'
            ? 'Informe o nome do kit.'
            : 'Informe o nome da categoria.';
    }
    if (showDescription)
      fields.description = (
        controls.namedItem(`${id}-descricao`) as HTMLTextAreaElement
      ).value.trim();
    if (showComposition) {
      const composition = validateKitItems(items);
      if ('error' in composition) validation.items = composition.error;
      else fields.items = composition.items;
    }
    if (showDailyRate)
      fields.dailyRate = (
        controls.namedItem(`${id}-diaria`) as HTMLInputElement
      ).value.trim();
    setErrors(validation);
    if (validation.name) {
      (controls.namedItem(`${id}-nome`) as HTMLInputElement).focus();
    } else if (validation.items) {
      event.currentTarget
        .querySelector<HTMLFieldSetElement>('fieldset')
        ?.focus();
    }
    if (!Object.keys(validation).length) onSave(fields);
  }

  function clearError(field: keyof CatalogErrors) {
    setErrors((current) => ({ ...current, [field]: undefined }));
    clearServerError(field);
  }

  const nameError = errors.name ?? serverErrors.name;
  return (
    <form method="post" noValidate onSubmit={submit} className="space-y-4">
      {showName && (
        <div>
          <label htmlFor={`${id}-nome`} className="block text-sm font-medium">
            {nameLabel}
          </label>
          <AuthInput
            id={`${id}-nome`}
            defaultValue={existing?.name}
            required
            readOnly={busy}
            aria-invalid={Boolean(nameError)}
            aria-describedby={nameError ? `${id}-nome-erro` : undefined}
            onChange={() => clearError('name')}
            className="mt-1.5"
          />
          {nameError && (
            <p
              id={`${id}-nome-erro`}
              role="alert"
              className="mt-1.5 text-sm text-red-700"
            >
              {nameError}
            </p>
          )}
        </div>
      )}
      {showDescription && (
        <div>
          <label
            htmlFor={`${id}-descricao`}
            className="block text-sm font-medium"
          >
            Descrição
          </label>
          <textarea
            id={`${id}-descricao`}
            defaultValue={existing?.description}
            rows={3}
            readOnly={busy}
            aria-invalid={Boolean(serverErrors.description)}
            aria-describedby={
              serverErrors.description ? `${id}-descricao-erro` : undefined
            }
            onChange={() => clearError('description')}
            className="mt-1.5 w-full resize-y rounded-lg border border-slate-300 p-3 text-sm focus-visible:outline-2 focus-visible:outline-landing-blue"
          />
          {serverErrors.description && (
            <p
              id={`${id}-descricao-erro`}
              role="alert"
              className="mt-1.5 text-sm text-red-700"
            >
              {serverErrors.description}
            </p>
          )}
        </div>
      )}
      {showDailyRate && (
        <div>
          <label htmlFor={`${id}-diaria`} className="block text-sm font-medium">
            Diária (R$)
          </label>
          <AuthInput
            id={`${id}-diaria`}
            inputMode="decimal"
            defaultValue={existing?.dailyRate}
            readOnly={busy}
            required
            className="mt-1.5"
            placeholder="0,00"
            aria-invalid={Boolean(serverErrors.dailyRate)}
            aria-describedby={
              serverErrors.dailyRate ? `${id}-diaria-erro` : undefined
            }
            onChange={() => clearError('dailyRate')}
          />
          {serverErrors.dailyRate && (
            <p
              id={`${id}-diaria-erro`}
              role="alert"
              className="mt-1.5 text-sm text-red-700"
            >
              {serverErrors.dailyRate}
            </p>
          )}
        </div>
      )}
      {showComposition && (
        <KitEquipmentSelector
          result={equipment}
          items={items}
          busy={busy}
          error={errors.items ?? serverErrors.items}
          onChange={(next) => {
            setItems(next);
            clearError('items');
          }}
        />
      )}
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
