import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, StatusOrcamento } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { activeClientOptions } from '../clients/clients.service';
import { literalSearch } from '../inventory/inventory-policy';
import {
  lineTotal,
  quoteTotal,
  toCents,
  toDecimal,
} from './quote-calculations';
import {
  prepareLines,
  refreshLine,
  resolveLines,
  storedLine,
  validateAssociations,
  type QuoteLine,
} from './quote-catalog';
import {
  commercialTransitions,
  detailSelect,
  quoteDetail,
  quoteEditable,
  quoteRow,
  rowSelect,
  type QuoteTransition,
  type StoredQuote,
} from './quote-presentation';
import type {
  CreateQuoteDto,
  QuoteFieldsDto,
  QuotesQuery,
  RefreshQuoteDto,
  UpdateQuoteDto,
} from './quotes.dto';

type Tx = Prisma.TransactionClient;
const readCommitted = {
  isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
} as const;
const repeatableRead = {
  isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
} as const;

const statusFilter = {
  draft: StatusOrcamento.RASCUNHO,
  sent: StatusOrcamento.ENVIADO,
  approved: StatusOrcamento.APROVADO,
  declined: StatusOrcamento.RECUSADO,
  cancelled: StatusOrcamento.CANCELADO,
} as const;

function nextTimestamp(prior: Date) {
  return new Date(Math.max(Date.now(), prior.getTime() + 1));
}

function associations(input: QuoteFieldsDto, previous?: StoredQuote) {
  return {
    clienteId: input.clientId ?? previous!.clienteId,
    eventoId: input.eventId ?? previous!.eventoId,
    dataInicioLocacao: input.startAt
      ? new Date(input.startAt)
      : previous!.dataInicioLocacao,
    dataFimLocacao: input.endAt
      ? new Date(input.endAt)
      : previous!.dataFimLocacao,
    observacoes:
      input.notes === undefined
        ? previous?.observacoes
        : input.notes?.trim() || null,
  };
}

function calculate(lines: QuoteLine[], days: number) {
  const items = lines.map((line) => ({
    ...line,
    total: lineTotal(line.quantity, line.price, days),
  }));
  return { items, total: quoteTotal(items.map((line) => line.total)) };
}

async function lockQuote(
  tx: Tx,
  empresaId: string,
  id: string,
  version: string,
) {
  const [locked] = await tx.$queryRaw<{ version: Date }[]>`
    SELECT atualizado_em AS version FROM orcamentos
    WHERE empresa_id = ${empresaId}::uuid AND id = ${id}::uuid FOR UPDATE
  `;
  if (!locked) throw new NotFoundException();
  if (locked.version.getTime() !== Date.parse(version))
    throw new ConflictException('quote-version-changed');
  return tx.orcamento.findUniqueOrThrow({
    where: { empresaId, id },
    select: detailSelect,
  });
}

async function persistLines(
  tx: Tx,
  empresaId: string,
  orcamentoId: string,
  lines: ReturnType<typeof calculate>['items'],
  days: number,
  copy = false,
) {
  const keptIds = copy
    ? []
    : lines.flatMap((line) => (line.id ? [line.id] : []));
  const omitted = { empresaId, orcamentoId, id: { notIn: keptIds } };
  if (!copy) {
    await tx.componenteItemOrcamento.deleteMany({
      where: { empresaId, item: omitted },
    });
    await tx.itemOrcamento.deleteMany({ where: omitted });
  }
  for (const line of lines) {
    const values = {
      descricaoItem: line.name,
      quantidade: line.quantity,
      valorDiaria: toDecimal(line.price),
      numeroDiarias: days,
      valorTotal: toDecimal(line.total),
    };
    const retained = line.id && !copy;
    const item = retained
      ? await tx.itemOrcamento.update({
          where: { id: line.id, empresaId, orcamentoId },
          data: values,
          select: { id: true },
        })
      : await tx.itemOrcamento.create({
          data: {
            empresaId,
            orcamentoId,
            ...values,
            tipoItem: line.kitId ? 'KIT' : 'EQUIPAMENTO',
            equipamentoId: line.equipmentId,
            kitId: line.kitId,
          },
          select: { id: true },
        });
    if (line.refreshed)
      await tx.componenteItemOrcamento.deleteMany({
        where: { empresaId, itemOrcamentoId: item.id },
      });
    if ((!retained || line.refreshed) && line.components.length)
      await tx.componenteItemOrcamento.createMany({
        data: line.components.map((part) => ({
          ...part,
          empresaId,
          itemOrcamentoId: item.id,
        })),
      });
  }
}

@Injectable()
export class QuotesService {
  constructor(private readonly prisma: PrismaService) {}

  list(empresaId: string, query: QuotesQuery) {
    return this.prisma.$transaction(async (tx) => {
      const search = literalSearch(query.search.trim());
      const matchingIds = /^[a-f\d-]{1,36}$/i.test(search)
        ? await tx.$queryRaw<{ id: string }[]>`
            SELECT id FROM orcamentos WHERE empresa_id = ${empresaId}::uuid AND id::text LIKE ${search.toLowerCase() + '%'}
          `
        : [];
      const where: Prisma.OrcamentoWhereInput = {
        empresaId,
        ...(query.status !== 'all' && { status: statusFilter[query.status] }),
        ...(search && {
          OR: [
            { cliente: { nome: { contains: search, mode: 'insensitive' } } },
            { cliente: { documento: { contains: search } } },
            { evento: { nome: { contains: search, mode: 'insensitive' } } },
            ...(matchingIds.length
              ? [{ id: { in: matchingIds.map(({ id }) => id) } }]
              : []),
          ],
        }),
      };
      const rows = await tx.orcamento.findMany({
        where,
        select: rowSelect,
        orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      });
      const filteredTotal = await tx.orcamento.count({ where });
      const groups = await tx.orcamento.groupBy({
        by: ['status'],
        where: { empresaId },
        _count: true,
      });
      const counts = new Map(
        groups.map((group) => [group.status, group._count]),
      );
      return {
        status: 'ready',
        quotes: rows.map(quoteRow),
        filteredTotal,
        canCreate: true,
        counts: {
          total: groups.reduce((sum, group) => sum + group._count, 0),
          sent: counts.get('ENVIADO') ?? 0,
          approved: counts.get('APROVADO') ?? 0,
          draft: counts.get('RASCUNHO') ?? 0,
        },
      };
    }, repeatableRead);
  }

  detail(empresaId: string, id: string) {
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.orcamento.findUnique({
        where: { empresaId, id },
        select: detailSelect,
      });
      if (!row) throw new NotFoundException();
      return quoteDetail(row);
    }, repeatableRead);
  }

  options(empresaId: string) {
    const order = [{ nome: 'asc' }, { id: 'asc' }] as const;
    const named = { id: true, nome: true } as const;
    const catalog = { ...named, valorDiaria: true } as const;
    return this.prisma.$transaction(async (tx) => {
      const clients = await activeClientOptions(tx, empresaId);
      const equipment = await tx.equipamento.findMany({
        where: { empresaId, status: 'ATIVO' },
        select: { ...catalog, quantidadeTotal: true },
        orderBy: [...order],
      });
      const kits = await tx.kit.findMany({
        where: { empresaId, status: 'ATIVO' },
        select: {
          ...catalog,
          itens: {
            select: { quantidade: true, equipamento: { select: named } },
            orderBy: { equipamentoId: 'asc' },
          },
        },
        orderBy: [...order],
      });
      return {
        status: 'ready',
        clients,
        items: [
          ...equipment.map(({ id, nome, valorDiaria, quantidadeTotal }) => ({
            id,
            name: nome,
            kind: 'equipment',
            unitPriceCents: toCents(valorDiaria),
            physicalStock: quantidadeTotal,
          })),
          ...kits.map(({ id, nome, valorDiaria, itens }) => ({
            id,
            name: nome,
            kind: 'kit',
            unitPriceCents: toCents(valorDiaria),
            components: itens.map(({ equipamento, quantidade }) => ({
              equipmentId: equipamento.id,
              name: equipamento.nome,
              quantity: quantidade,
            })),
          })),
        ],
      };
    }, repeatableRead);
  }

  create(empresaId: string, input: CreateQuoteDto) {
    return this.write((tx) => this.insert(tx, empresaId, input));
  }

  duplicate(empresaId: string, id: string, input: UpdateQuoteDto) {
    return this.write(async (tx) => {
      const prior = await lockQuote(tx, empresaId, id, input.version);
      if (prior.status !== 'RECUSADO')
        throw new ConflictException('quote-transition-invalid');
      return this.insert(tx, empresaId, input, prior);
    });
  }

  update(empresaId: string, id: string, input: UpdateQuoteDto) {
    return this.write(async (tx) => {
      const prior = await lockQuote(tx, empresaId, id, input.version);
      return this.rewrite(tx, empresaId, prior, input);
    });
  }

  refresh(
    empresaId: string,
    id: string,
    itemId: string,
    input: RefreshQuoteDto,
  ) {
    return this.write(async (tx) => {
      const prior = await lockQuote(tx, empresaId, id, input.version);
      return this.rewrite(
        tx,
        empresaId,
        prior,
        {},
        { itemId, restorePrice: input.restorePrice ?? false },
      );
    });
  }

  transition(
    empresaId: string,
    id: string,
    version: string,
    action: QuoteTransition,
  ) {
    return this.write(async (tx) => {
      const prior = await lockQuote(tx, empresaId, id, version);
      const { from, to } = commercialTransitions[action];
      if (action === 'cancel' && prior.reserva)
        throw new ConflictException('quote-already-reserved');
      if (!from.includes(prior.status))
        throw new ConflictException('quote-transition-invalid');
      if (action === 'revise')
        await validateAssociations(tx, empresaId, associations({}, prior));
      if (action === 'send' || action === 'approve') {
        const days = await validateAssociations(
          tx,
          empresaId,
          associations({}, prior),
        );
        const lines = await prepareLines(
          tx,
          empresaId,
          resolveLines(undefined, prior.itens.map(storedLine)),
        );
        const totals = calculate(lines, days);
        if (
          prior.numeroDiarias !== days ||
          toCents(prior.valorTotal) !== totals.total ||
          prior.itens.some(
            (item, index) =>
              item.numeroDiarias !== days ||
              toCents(item.valorTotal) !== totals.items[index].total,
          )
        )
          throw new ConflictException('quote-totals-inconsistent');
      }
      return tx.orcamento.update({
        where: { empresaId, id },
        data: {
          status: to,
          ...(action === 'revise' && { revisao: { increment: 1 } }),
          atualizadoEm: nextTimestamp(prior.atualizadoEm),
        },
        select: { id: true },
      });
    });
  }

  private async insert(
    tx: Tx,
    empresaId: string,
    input: QuoteFieldsDto,
    prior?: StoredQuote,
  ) {
    const data = associations(input, prior);
    const days = await validateAssociations(tx, empresaId, data);
    const requests = resolveLines(
      input.lines,
      prior?.itens.map(storedLine) ?? [],
    );
    const { items, total } = calculate(
      await prepareLines(tx, empresaId, requests, Boolean(prior)),
      days,
    );
    const quote = await tx.orcamento.create({
      data: {
        empresaId,
        ...data,
        numeroDiarias: days,
        valorTotal: toDecimal(total),
      },
      select: { id: true },
    });
    await persistLines(tx, empresaId, quote.id, items, days, true);
    return quote;
  }

  private async rewrite(
    tx: Tx,
    empresaId: string,
    prior: StoredQuote,
    input: QuoteFieldsDto,
    refresh?: { itemId: string; restorePrice: boolean },
  ) {
    if (!quoteEditable(prior.status))
      throw new ConflictException('quote-transition-invalid');
    const data = associations(input, prior);
    const days = await validateAssociations(tx, empresaId, data);
    const requests = resolveLines(input.lines, prior.itens.map(storedLine));
    const lines = await prepareLines(
      tx,
      empresaId,
      refresh
        ? refreshLine(requests, refresh.itemId, refresh.restorePrice)
        : requests,
    );
    const { items, total } = calculate(lines, days);
    const { id } = prior;
    await persistLines(tx, empresaId, id, items, days);
    return tx.orcamento.update({
      where: { empresaId, id },
      data: {
        ...data,
        numeroDiarias: days,
        valorTotal: toDecimal(total),
        status: 'RASCUNHO',
        ...(prior.status === 'ENVIADO' && { revisao: { increment: 1 } }),
        atualizadoEm: nextTimestamp(prior.atualizadoEm),
      },
      select: { id: true },
    });
  }

  private async write<T>(operation: (tx: Tx) => Promise<T>) {
    try {
      return await this.prisma.$transaction(operation, readCommitted);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2025') throw new NotFoundException();
        if (error.code === 'P2034')
          throw new ConflictException('quote-version-changed');
      }
      throw error;
    }
  }
}
