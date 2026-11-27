'use server';

import {
  changeCatalog,
  readCatalog,
  readCatalogDetails,
  readKitEquipment,
} from '@/services/catalog';
import type {
  CatalogChange,
  CatalogKind,
  CatalogQuery,
} from '@/services/catalog-types';

export async function queryCatalog(
  kind: CatalogKind,
  { search, status, page, pageSize }: CatalogQuery,
) {
  return readCatalog(kind, {
    search: typeof search === 'string' ? search.trim() : '',
    status,
    page,
    pageSize,
  });
}

export async function queryCatalogDetails(kind: CatalogKind, id: string) {
  return readCatalogDetails(kind, id);
}

export async function queryKitEquipment() {
  return readKitEquipment();
}

export async function submitCatalog(change: CatalogChange) {
  return changeCatalog(change);
}
