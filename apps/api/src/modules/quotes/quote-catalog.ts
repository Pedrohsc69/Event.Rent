import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { QuoteStockException } from '../../common/filters/quote-stock.exception';
import { Prisma } from '../../generated/prisma/client';
import { rentalDays, toCents } from './quote-calculations';
import type { QuoteLineDto } from './quotes.dto';

type Tx = Prisma.TransactionClient;

export const componentSelect = {
  equipamentoId: true,
  nomeEquipamento: true,
  quantidadePorKit: true,
} satisfies Prisma.ComponenteItemOrcamentoSelect;

export const itemSelect = {
  id: true,
  tipoItem: true,
  equipamentoId: true,
  kitId: true,
  descricaoItem: true,
  quantidade: true,
  valorDiaria: true,
  numeroDiarias: true,
  valorTotal: true,
  componentes: { select: componentSelect, orderBy: { equipamentoId: 'asc' } },
} satisfies Prisma.ItemOrcamentoSelect;

type StoredItem = Prisma.ItemOrcamentoGetPayload<{ select: typeof itemSelect }>;
type Component = Prisma.ComponenteItemOrcamentoGetPayload<{
  select: typeof componentSelect;
}>;

export type QuoteLine = {
  id?: string;
  equipmentId?: string;
  kitId?: string;
  name: string;
  quantity: number;
  price: number;
  components: Component[];
  refreshed?: boolean;
};

export type QuoteAssociations = {
  clienteId: string;
  eventoId: string;
  dataInicioLocacao: Date;
  dataFimLocacao: Date;
};

export async function validateAssociations(
  tx: Tx,
  companyId: string,
  data: QuoteAssociations,
) {
  const days = rentalDays(data.dataInicioLocacao, data.dataFimLocacao);
  const [client] = await tx.$queryRaw<{ status: string }[]>`
    SELECT status FROM clientes WHERE empresa_id = ${companyId}::uuid AND id = ${data.clienteId}::uuid FOR SHARE
  `;
  const [event] = await tx.$queryRaw<
    { clientId: string; status: string; start: Date; finish: Date }[]
  >`
    SELECT cliente_id AS "clientId", status, data_inicio AS start, data_fim AS finish FROM eventos
    WHERE empresa_id = ${companyId}::uuid AND id = ${data.eventoId}::uuid FOR SHARE
  `;
  if (!client || !event) throw new NotFoundException();
  if (data.clienteId.toLowerCase() !== event.clientId)
    throw new BadRequestException('event-client-mismatch');
  if (client.status !== 'ATIVO' || event.status !== 'ATIVO')
    throw new ConflictException(
      client.status !== 'ATIVO'
        ? 'quote-client-inactive'
        : 'quote-event-inactive',
    );
  if (
    data.dataInicioLocacao > event.start ||
    data.dataFimLocacao < event.finish
  )
    throw new BadRequestException('rental-must-cover-event');
  return days;
}

export function storedLine(row: StoredItem): QuoteLine {
  return {
    id: row.id,
    equipmentId: row.equipamentoId ?? undefined,
    kitId: row.kitId ?? undefined,
    name: row.descricaoItem,
    quantity: row.quantidade,
    price: toCents(row.valorDiaria),
    components: row.componentes,
  };
}

type RequestedLine = {
  input: QuoteLineDto;
  previous?: QuoteLine;
  refresh?: boolean;
  restorePrice?: boolean;
};

export function resolveLines(
  inputs: QuoteLineDto[] | undefined,
  existing: QuoteLine[],
): RequestedLine[] {
  if (!inputs)
    return existing.map((previous) => ({
      previous,
      input: { quantity: previous.quantity },
    }));
  const byId = new Map(existing.map((line) => [line.id, line]));
  const seen = new Set<string>();
  return inputs.map((input) => {
    if (
      !input ||
      (input.id
        ? input.equipmentId || input.kitId
        : Boolean(input.equipmentId) === Boolean(input.kitId))
    )
      throw new BadRequestException('invalid-quote-item');
    if (!input.id) return { input };
    const previous = byId.get(input.id);
    if (!previous) throw new NotFoundException();
    if (seen.has(input.id))
      throw new BadRequestException('duplicate-quote-line');
    seen.add(input.id);
    return { input, previous };
  });
}

export function refreshLine(
  requests: RequestedLine[],
  id: string,
  restorePrice: boolean,
) {
  if (!requests.some((line) => line.previous?.id === id))
    throw new NotFoundException();
  return requests.map((line) =>
    line.previous?.id === id ? { ...line, refresh: true, restorePrice } : line,
  );
}

const uuidList = (ids: string[]) =>
  Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`));

export async function prepareLines(
  tx: Tx,
  empresaId: string,
  requests: RequestedLine[],
  requireActiveExisting = false,
) {
  if (!requests.length) throw new BadRequestException('quote-items-required');
  const kitIds = [
    ...new Set(
      requests.flatMap(({ input, previous, refresh }) => {
        const id =
          input.kitId ??
          (refresh || requireActiveExisting ? previous?.kitId : undefined);
        return id ? [id] : [];
      }),
    ),
  ];
  const kitRows = kitIds.length
    ? await tx.$queryRaw<
        { id: string; nome: string; status: string; price: Prisma.Decimal }[]
      >`
    SELECT id, nome, status, valor_diaria AS price FROM kits
    WHERE empresa_id = ${empresaId}::uuid AND id IN (${uuidList(kitIds)}) ORDER BY id FOR SHARE
  `
    : [];
  if (kitRows.length !== kitIds.length) throw new NotFoundException();
  if (kitRows.some(({ status }) => status !== 'ATIVO'))
    throw new ConflictException('quote-kit-inactive');
  const kits = new Map(kitRows.map((kit) => [kit.id, kit]));
  const captureIds = [
    ...new Set(
      requests.flatMap(({ input, previous, refresh }) => {
        const id = input.kitId ?? (refresh ? previous?.kitId : undefined);
        return id ? [id] : [];
      }),
    ),
  ];
  const memberships = captureIds.length
    ? await tx.itemKit.findMany({
        where: { empresaId, kitId: { in: captureIds } },
        select: { kitId: true, equipamentoId: true, quantidade: true },
        orderBy: [{ kitId: 'asc' }, { equipamentoId: 'asc' }],
      })
    : [];
  const byKit = new Map<string, typeof memberships>();
  for (const row of memberships) {
    const items = byKit.get(row.kitId);
    if (items) items.push(row);
    else byKit.set(row.kitId, [row]);
  }
  if (captureIds.some((id) => !byKit.has(id)))
    throw new ConflictException('quote-kit-empty');

  const equipmentIds = new Set(memberships.map((row) => row.equipamentoId));
  for (const { input, previous } of requests) {
    const equipmentId = previous?.equipmentId ?? input.equipmentId;
    if (equipmentId) equipmentIds.add(equipmentId);
    for (const component of previous?.components ?? [])
      equipmentIds.add(component.equipamentoId);
  }
  const ids = [...equipmentIds];
  const rows = ids.length
    ? await tx.$queryRaw<
        {
          id: string;
          nome: string;
          status: string;
          price: Prisma.Decimal;
          stock: number;
        }[]
      >`
    SELECT id, nome, status, valor_diaria AS price, quantidade_total AS stock FROM equipamentos
    WHERE empresa_id = ${empresaId}::uuid AND id IN (${uuidList(ids)}) ORDER BY id FOR SHARE
  `
    : [];
  if (rows.length !== ids.length) throw new NotFoundException();
  const equipment = new Map(rows.map((row) => [row.id, row]));
  const lines = requests.map(
    ({ input, previous, refresh, restorePrice }): QuoteLine => {
      const equipmentId = previous?.equipmentId ?? input.equipmentId;
      const kitId = previous?.kitId ?? input.kitId;
      const catalog = equipmentId
        ? equipment.get(equipmentId)
        : kits.get(kitId ?? '');
      const capture = !previous || refresh;
      if (
        equipmentId &&
        (capture || requireActiveExisting) &&
        catalog?.status !== 'ATIVO'
      )
        throw new ConflictException('quote-equipment-inactive');
      if (capture && !catalog) throw new NotFoundException();
      const components = capture
        ? (byKit.get(kitId ?? '') ?? []).map(
            ({ equipamentoId, quantidade }) => ({
              equipamentoId,
              quantidadePorKit: quantidade,
              nomeEquipamento: equipment.get(equipamentoId)!.nome,
            }),
          )
        : previous.components;
      if (
        kitId &&
        (!components.length ||
          ((capture || requireActiveExisting) &&
            components.some(
              (part) => equipment.get(part.equipamentoId)?.status !== 'ATIVO',
            )))
      )
        throw new ConflictException('quote-kit-components-invalid');
      return {
        id: previous?.id,
        equipmentId,
        kitId,
        quantity: input.quantity,
        name: capture ? catalog!.nome : previous.name,
        price:
          input.unitPriceCents ??
          (previous && !restorePrice
            ? previous.price
            : toCents(catalog!.price)),
        components,
        refreshed: refresh,
      };
    },
  );

  const demand = new Map<string, bigint>();
  for (const line of lines) {
    const add = (id: string, quantity: bigint) =>
      demand.set(id, (demand.get(id) ?? 0n) + quantity);
    if (line.equipmentId) add(line.equipmentId, BigInt(line.quantity));
    for (const part of line.components)
      add(
        part.equipamentoId,
        BigInt(line.quantity) * BigInt(part.quantidadePorKit),
      );
  }
  const shortages = rows.flatMap(({ id, nome, stock }) => {
    const requested = demand.get(id) ?? 0n;
    return requested > BigInt(stock)
      ? [
          {
            equipmentId: id,
            name: nome,
            stock,
            requested: requested.toString(),
            excess: (requested - BigInt(stock)).toString(),
          },
        ]
      : [];
  });
  if (shortages.length) throw new QuoteStockException(shortages);
  return lines;
}
