'use server';

import {
  changeEquipment,
  addStockMovement,
  readEquipment,
  readEquipmentCategories,
  readEquipmentDetails,
  readStockHistory,
} from '@/services/equipment';
import type {
  EquipmentChange,
  EquipmentQuery,
  StockMovementInput,
} from '@/services/equipment-types';
import { readEquipmentAvailability } from '@/services/reservations';

export async function queryEquipmentAvailability(
  id: string,
  start: string,
  end: string,
) {
  return readEquipmentAvailability(id, start, end);
}

export async function queryEquipment({
  search,
  status,
  categoryId,
  page,
  pageSize,
}: EquipmentQuery) {
  return readEquipment({
    search: typeof search === 'string' ? search.trim() : '',
    status,
    categoryId,
    page,
    pageSize,
  });
}

export async function queryEquipmentDetails(id: string) {
  return readEquipmentDetails(id);
}

export async function queryEquipmentCategories() {
  return readEquipmentCategories();
}

export async function submitEquipment(change: EquipmentChange) {
  return changeEquipment(change);
}

export async function queryStockHistory(id: string, page: number) {
  return readStockHistory(id, page);
}

export async function submitStockMovement(
  id: string,
  input: StockMovementInput,
) {
  return addStockMovement(id, input);
}
