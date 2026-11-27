import type {
  CatalogFailure,
  CatalogKind,
  KitItem,
} from '@/services/catalog-types';

export const catalogLabels = {
  categories: {
    tab: 'Categoria',
    total: 'Total de Categorias',
    plural: 'categorias',
    item: 'categoria',
    heading: 'Nome / Categoria',
    create: 'Nova Categoria',
    search: 'Buscar categoria por nome...',
    empty: 'Nenhuma categoria cadastrada.',
    created: 'Categoria cadastrada com sucesso.',
    updated: 'Categoria atualizada com sucesso.',
    deactivated: 'Categoria desativada com sucesso.',
    confirmation:
      'A categoria deixará de estar disponível para novas associações, conforme as regras do sistema.',
  },
  kits: {
    tab: 'Kits de Equipamentos',
    total: 'Total de Kits',
    plural: 'kits',
    item: 'kit',
    heading: 'Nome / Kit',
    create: 'Novo Kit',
    search: 'Buscar kit por nome...',
    empty: 'Nenhum kit cadastrado.',
    created: 'Kit cadastrado com sucesso.',
    updated: 'Kit atualizado com sucesso.',
    deactivated: 'Kit desativado com sucesso.',
    confirmation:
      'O kit deixará de estar disponível para novos orçamentos, mas seu histórico será preservado.',
  },
} satisfies Record<CatalogKind, Record<string, string>>;

export const catalogFailureMessage: Record<CatalogFailure['status'], string> = {
  unavailable: 'O serviço está temporariamente indisponível.',
  'signed-out': 'Entre para acessar os registros da sua empresa.',
  expired: 'Sua sessão expirou. Entre novamente para continuar.',
  forbidden: 'Você não possui permissão para acessar esta funcionalidade.',
  'not-found': 'O registro solicitado não foi encontrado.',
  conflict:
    'A alteração está em conflito com os dados atuais. Atualize a lista e tente novamente.',
  error: 'Não foi possível carregar os dados.',
};

export type CatalogAccessFailure = 'signed-out' | 'expired' | 'forbidden';

export function catalogAccessLost(
  status: string,
): status is CatalogAccessFailure {
  return (
    status === 'signed-out' || status === 'expired' || status === 'forbidden'
  );
}

export function validateKitItems(
  items: { equipmentId: string; quantity: string }[],
): { items: KitItem[] } | { error: string } {
  if (items.length === 0)
    return { error: 'Adicione ao menos um equipamento ao kit.' };
  if (
    new Set(items.map(({ equipmentId }) => equipmentId)).size !== items.length
  ) {
    return { error: 'Mantenha uma linha por equipamento.' };
  }
  const values = items.map(({ equipmentId, quantity }) => ({
    equipmentId,
    quantity: Number(quantity),
  }));
  if (
    items.some(
      ({ quantity }, index) =>
        !/^\d+$/.test(quantity) ||
        !Number.isSafeInteger(values[index].quantity) ||
        values[index].quantity > 2147483647 ||
        values[index].quantity < 1,
    )
  ) {
    return {
      error:
        'Informe uma quantidade inteira maior que zero para cada equipamento.',
    };
  }
  return { items: values };
}
