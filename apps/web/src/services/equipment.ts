import { parseQuoteMoney } from '@/lib/quote-money';
import {
  inventoryId,
  inventoryRead,
  inventoryWrite,
} from './inventory-transport';
import type {
  EquipmentCategoriesResult,
  EquipmentChange,
  EquipmentChangeResult,
  EquipmentDetailsResult,
  EquipmentFields,
  EquipmentQuery,
  EquipmentResult,
  StockChangeResult,
  StockHistory,
  StockMovementInput,
} from './equipment-types';

export function readEquipment(query: EquipmentQuery): Promise<EquipmentResult> {
  const params = new URLSearchParams({
    search: query.search,
    status: query.status,
    page: String(query.page),
    pageSize: String(query.pageSize),
  });
  if (query.categoryId) params.set('categoryId', query.categoryId);
  return inventoryRead<EquipmentResult>(`equipment?${params}`);
}

type Details = Extract<EquipmentDetailsResult, { status: 'ready' }>;

export async function readEquipmentDetails(
  id: string,
): Promise<EquipmentDetailsResult> {
  if (!inventoryId(id)) return { status: 'not-found' };
  const result = await inventoryRead<
    Omit<Details, 'editableFields'> & {
      editableFields?: Omit<EquipmentFields, 'dailyRate'> & {
        dailyRateCents: number;
      };
    }
  >(`equipment/${id}`);
  if (result.status !== 'ready') return result;
  const { editableFields, ...rest } = result;
  if (!editableFields) return rest;
  const { dailyRateCents, ...fields } = editableFields;
  return {
    ...rest,
    editableFields: {
      ...fields,
      dailyRate: `${Math.floor(dailyRateCents / 100)},${String(dailyRateCents % 100).padStart(2, '0')}`,
    },
  };
}

export function readEquipmentCategories(): Promise<EquipmentCategoriesResult> {
  return inventoryRead<EquipmentCategoriesResult>('categories/options');
}

export async function changeEquipment(
  change: EquipmentChange,
): Promise<EquipmentChangeResult> {
  const { operation } = change;
  const create = operation === 'create';
  if (!create && !inventoryId(change.id)) return { status: 'not-found' };
  const path = create ? 'equipment' : `equipment/${change.id}`;
  if (operation === 'deactivate' || operation === 'activate') {
    const result = await inventoryWrite(`${path}/status`, 'PATCH', {
      status: operation === 'activate' ? 'ATIVO' : 'INATIVO',
    });
    if (result.status === 'ok') return { status: 'success' };
    if (
      result.status === 'conflict' &&
      result.code === 'equipment-in-active-kit'
    )
      return {
        status: 'invalid',
        errors: {},
        message:
          'Este equipamento está em kits ativos. Remova o componente ou desative os kits antes de continuar.',
      };
    if (result.status === 'conflict' && result.code === 'category-inactive')
      return {
        status: 'invalid',
        errors: {},
        message:
          'Reative a categoria ou transfira o equipamento para uma categoria ativa.',
      };
    if (
      result.status === 'conflict' &&
      result.code === 'equipment-in-active-reservation'
    )
      return {
        status: 'invalid',
        errors: {},
        message:
          'Este equipamento está comprometido em reservas vigentes ou futuras.',
      };
    if (
      result.status === 'conflict' &&
      result.code === 'equipment-incident-pending'
    )
      return {
        status: 'invalid',
        errors: {},
        message:
          'Este equipamento tem bloqueios por avaria, perda ou manutenção.',
      };
    if (result.status === 'invalid') return { status: 'invalid', errors: {} };
    return { status: result.status };
  }
  if (operation !== 'create' && operation !== 'update')
    return { status: 'invalid', errors: {} };
  const { name, characteristics, categoryId, dailyRate, initialQuantity } =
    change.fields;
  const cents =
    typeof dailyRate === 'string' ? parseQuoteMoney(dailyRate) : undefined;
  if (
    dailyRate !== undefined &&
    (cents === undefined || cents > 999999999999)
  ) {
    return {
      status: 'invalid',
      errors: {
        dailyRate: 'Informe um valor válido com até duas casas decimais.',
      },
    };
  }
  const quantity =
    typeof initialQuantity === 'string' && /^\d+$/.test(initialQuantity)
      ? Number(initialQuantity)
      : undefined;
  if (create && (quantity === undefined || quantity > 2147483647)) {
    return {
      status: 'invalid',
      errors: {
        initialQuantity: 'Informe uma quantidade inteira de 0 a 2.147.483.647.',
      },
    };
  }
  if (!create && initialQuantity !== undefined)
    return {
      status: 'invalid',
      errors: {
        initialQuantity: 'Altere o saldo em Movimentações de estoque.',
      },
    };
  const result = await inventoryWrite(path, create ? 'POST' : 'PATCH', {
    name,
    characteristics,
    categoryId,
    dailyRateCents: cents,
    ...(create && { initialQuantity: quantity }),
  });
  if (result.status === 'ok') return { status: 'success' };
  if (result.status === 'conflict' && result.code === 'category-inactive')
    return {
      status: 'invalid',
      errors: { categoryId: 'Selecione uma categoria ativa.' },
    };
  if (result.status === 'invalid') return { status: 'invalid', errors: {} };
  return { status: result.status };
}

export async function readStockHistory(
  id: string,
  page: number,
): Promise<StockHistory> {
  return inventoryId(id)
    ? inventoryRead<StockHistory>(
        `equipment/${id}/stock-movements?page=${encodeURIComponent(page)}`,
      )
    : { status: 'not-found' };
}

export async function addStockMovement(
  id: string,
  input: StockMovementInput,
): Promise<StockChangeResult> {
  if (!inventoryId(id)) return { status: 'not-found' };
  const result = await inventoryWrite(
    `equipment/${id}/stock-movements`,
    'POST',
    input,
  );
  if (result.status === 'ok') return { status: 'success' };
  if (
    result.status === 'conflict' &&
    result.code === 'equipment-incident-pending'
  )
    return {
      status: result.code,
      message:
        'Equipamento com unidades bloqueadas. A redução do saldo aguarda regularização.',
    };
  if (
    result.status === 'conflict' &&
    result.code === 'stock-reduction-conflicts-with-reservations'
  ) {
    const data = result.details as
      | {
          physicalStock: number;
          resultingStock: number;
          peakCommitted: number | string;
          maximumReduction: number;
        }
      | undefined;
    return {
      status: result.code,
      message: data
        ? `Estoque físico atual ${data.physicalStock}. O saldo resultante seria ${data.resultingStock}, mas há reservas que exigem simultaneamente ${data.peakCommitted} unidades. Redução máxima: ${data.maximumReduction}.`
        : 'A redução comprometeria reservas vigentes ou futuras.',
    };
  }
  if (
    result.status === 'conflict' &&
    (result.code === 'insufficient-stock' || result.code === 'stock-limit')
  )
    return { status: result.code };
  return { status: result.status };
}
