import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthContext } from '../../common/types/auth-context';
import { Prisma, StatusEvento } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  inventoryWriteFailure,
  literalSearch,
} from '../inventory/inventory-policy';
import type { CreateEventDto, EventsQuery, UpdateEventDto } from './events.dto';

const select = {
  id: true,
  nome: true,
  descricao: true,
  local: true,
  dataInicio: true,
  dataFim: true,
  status: true,
  criadoEm: true,
  atualizadoEm: true,
  cliente: { select: { id: true, nome: true } },
} satisfies Prisma.EventoSelect;

function eventRow(row: Prisma.EventoGetPayload<{ select: typeof select }>) {
  const active = row.status === StatusEvento.ATIVO;
  return {
    id: row.id,
    name: row.nome,
    location: row.local ?? undefined,
    startAt: row.dataInicio,
    endAt: row.dataFim,
    client: { id: row.cliente.id, name: row.cliente.nome },
    status: active ? 'active' : 'inactive',
    actions: { view: true, edit: true, deactivate: active, activate: !active },
  };
}

function requirePeriod(start: Date, end: Date) {
  if (!(end.getTime() > start.getTime()))
    throw new BadRequestException('invalid-event-period');
}

async function lockEvent(
  tx: Prisma.TransactionClient,
  where: { empresaId: string; id: string },
) {
  const [existing] = await tx.$queryRaw<{ startAt: Date; endAt: Date }[]>`
    SELECT data_inicio AS "startAt", data_fim AS "endAt"
    FROM eventos WHERE empresa_id = ${where.empresaId}::uuid AND id = ${where.id}::uuid FOR UPDATE
  `;
  if (!existing) throw new NotFoundException();
  return existing;
}

@Injectable()
export class EventsService {
  constructor(private readonly prisma: PrismaService) {}

  list(actor: AuthContext, query: EventsQuery) {
    const scope = { empresaId: actor.companyId };
    const search = literalSearch(query.search);
    const where: Prisma.EventoWhereInput = {
      ...scope,
      ...(search && {
        OR: [
          { nome: { contains: search, mode: 'insensitive' } },
          { local: { contains: search, mode: 'insensitive' } },
        ],
      }),
      ...(query.status !== 'all' && {
        status:
          query.status === 'active' ? StatusEvento.ATIVO : StatusEvento.INATIVO,
      }),
    };
    return this.prisma.$transaction(
      async (tx) => {
        const rows = await tx.evento.findMany({
          where,
          select,
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
          orderBy: [{ dataInicio: 'asc' }, { id: 'asc' }],
        });
        const filteredTotal = await tx.evento.count({ where });
        const total = await tx.evento.count({ where: scope });
        const active = await tx.evento.count({
          where: { ...scope, status: StatusEvento.ATIVO },
        });
        return {
          status: 'ready',
          events: rows.map(eventRow),
          filteredTotal,
          counts: { total, active, inactive: total - active },
          canCreate: true,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async detail(actor: AuthContext, id: string) {
    const row = await this.prisma.evento.findUnique({
      where: { id, empresaId: actor.companyId },
      select,
    });
    if (!row) throw new NotFoundException();
    return {
      status: 'ready',
      event: eventRow(row),
      description: row.descricao ?? undefined,
      createdAt: row.criadoEm,
      updatedAt: row.atualizadoEm,
    };
  }

  options(actor: AuthContext, clientId: string) {
    const where = { empresaId: actor.companyId };
    return this.prisma.$transaction(
      async (tx) => {
        const client = await tx.cliente.findUnique({
          where: { ...where, id: clientId },
          select: { id: true, status: true },
        });
        if (!client) throw new NotFoundException();
        const rows =
          client.status === 'ATIVO'
            ? await tx.evento.findMany({
                where: { ...where, clienteId: client.id, status: 'ATIVO' },
                select: {
                  id: true,
                  nome: true,
                  clienteId: true,
                  dataInicio: true,
                  dataFim: true,
                },
                orderBy: [{ nome: 'asc' }, { id: 'asc' }],
              })
            : [];
        return {
          status: 'ready',
          events: rows.map((row) => ({
            id: row.id,
            name: row.nome,
            clientId: row.clienteId,
            startAt: row.dataInicio,
            endAt: row.dataFim,
          })),
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  create(actor: AuthContext, input: CreateEventDto) {
    const start = new Date(input.startAt);
    const end = new Date(input.endAt);
    requirePeriod(start, end);
    const empresaId = actor.companyId;
    return this.prisma
      .$transaction(
        async (tx) => {
          const [client] = await tx.$queryRaw<{ id: string; status: string }[]>`
        SELECT id, status FROM clientes
        WHERE empresa_id = ${empresaId}::uuid AND id = ${input.clientId}::uuid FOR SHARE
      `;
          if (!client) throw new NotFoundException('event-client-not-found');
          if (client.status !== 'ATIVO')
            throw new ConflictException('event-client-inactive');
          return tx.evento.create({
            data: {
              empresaId,
              clienteId: client.id,
              nome: input.name,
              descricao: input.description || null,
              local: input.location || null,
              dataInicio: start,
              dataFim: end,
            },
            select: { id: true },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
      )
      .catch(inventoryWriteFailure);
  }

  update(actor: AuthContext, id: string, input: UpdateEventDto) {
    const { name, description, location, startAt, endAt } = input;
    if (
      [name, description, location, startAt, endAt].every(
        (x) => x === undefined,
      )
    )
      throw new BadRequestException();
    const where = { id, empresaId: actor.companyId };
    return this.prisma
      .$transaction(
        async (tx) => {
          const existing = await lockEvent(tx, where);
          const start = startAt === undefined ? undefined : new Date(startAt);
          const end = endAt === undefined ? undefined : new Date(endAt);
          requirePeriod(start ?? existing.startAt, end ?? existing.endAt);
          await tx.evento.update({
            where,
            data: {
              nome: name,
              descricao: description === '' ? null : description,
              local: location === '' ? null : location,
              dataInicio: start,
              dataFim: end,
            },
            select: { id: true },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
      )
      .catch(inventoryWriteFailure);
  }

  changeStatus(actor: AuthContext, id: string, status: StatusEvento) {
    const where = { id, empresaId: actor.companyId };
    return this.prisma
      .$transaction(
        async (tx) => {
          const existing = await lockEvent(tx, where);
          if (status === StatusEvento.ATIVO)
            requirePeriod(existing.startAt, existing.endAt);
          await tx.evento.update({
            where,
            data: { status },
            select: { id: true },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
      )
      .catch(inventoryWriteFailure);
  }
}
