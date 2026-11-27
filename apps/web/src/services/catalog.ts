import {
  inventoryId,
  inventoryRead,
  inventoryWrite,
} from './inventory-transport';
import { parseQuoteMoney } from '@/lib/quote-money';
import type {
  CatalogChange,
  CatalogChangeResult,
  CatalogDetailsResult,
  CatalogKind,
  CatalogQuery,
  CatalogResult,
  KitEquipmentResult,
} from './catalog-types';

export function readCatalog(
  kind: CatalogKind,
  query: CatalogQuery,
): Promise<CatalogResult> {
  if (kind !== 'categories' && kind !== 'kits')
    return Promise.resolve({ status: 'not-found' });
  const params = new URLSearchParams({
    search: query.search,
    status: query.status,
    page: String(query.page),
    pageSize: String(query.pageSize),
  });
  return inventoryRead<CatalogResult>(`${kind}?${params}`);
}

export async function readCatalogDetails(
  kind: CatalogKind,
  id: string,
): Promise<CatalogDetailsResult> {
  if (!inventoryId(id) || (kind !== 'categories' && kind !== 'kits'))
    return { status: 'not-found' };
  type Details = Extract<CatalogDetailsResult, { status: 'ready' }>;
  const result = await inventoryRead<
    Omit<Details, 'editableFields'> & {
      editableFields?: NonNullable<Details['editableFields']> & {
        dailyRateCents?: number;
      };
    }
  >(`${kind}/${id}`);
  if (result.status !== 'ready' || !result.editableFields) return result;
  const { dailyRateCents, ...fields } = result.editableFields;
  return {
    ...result,
    editableFields: {
      ...fields,
      ...(dailyRateCents !== undefined && {
        dailyRate: `${Math.floor(dailyRateCents / 100)},${String(dailyRateCents % 100).padStart(2, '0')}`,
      }),
    },
  };
}

export function readKitEquipment(): Promise<KitEquipmentResult> {
  return inventoryRead<KitEquipmentResult>('kits/equipment-options');
}

export async function changeCatalog(
  change: CatalogChange,
): Promise<CatalogChangeResult> {
  if (change?.kind !== 'categories' && change?.kind !== 'kits')
    return { status: 'not-found' };
  const { operation, kind } = change;
  const create = operation === 'create';
  if (!create && !inventoryId(change.id)) return { status: 'not-found' };
  const path = create ? kind : `${kind}/${change.id}`;
  const statusChange = operation === 'activate' || operation === 'deactivate';
  let body: object;
  if (statusChange) {
    body = {
      status:
        kind === 'kits'
          ? operation === 'activate'
            ? 'ATIVO'
            : 'INATIVO'
          : operation === 'activate'
            ? 'ATIVA'
            : 'INATIVA',
    };
  } else if (operation === 'create' || operation === 'update') {
    const { dailyRate, ...fields } = change.fields;
    const cents =
      typeof dailyRate === 'string' ? parseQuoteMoney(dailyRate) : undefined;
    if (
      kind === 'kits' &&
      (create || dailyRate !== undefined) &&
      (cents === undefined || cents > 999999999999)
    ) {
      return {
        status: 'invalid',
        errors: {
          dailyRate: 'Informe uma diária válida com até duas casas decimais.',
        },
      };
    }
    body = { ...fields, dailyRateCents: cents };
  } else return { status: 'invalid', errors: {} };
  const result = await inventoryWrite(
    statusChange ? `${path}/status` : path,
    create ? 'POST' : 'PATCH',
    body,
  );
  if (result.status === 'ok') return { status: 'success' };
  if (
    result.status === 'conflict' &&
    result.code === 'category-has-active-equipment'
  ) {
    return {
      status: 'invalid',
      errors: {},
      message:
        'Transfira ou desative os equipamentos ativos antes de desativar esta categoria.',
    };
  }
  if (
    result.status === 'conflict' &&
    result.code === 'kit-inactive-equipment'
  ) {
    return {
      status: 'invalid',
      errors: {},
      message:
        'Use equipamentos ativos para novas inclusões e para ativar o kit.',
    };
  }
  if (result.status === 'invalid') return { status: 'invalid', errors: {} };
  return { status: result.status };
}
