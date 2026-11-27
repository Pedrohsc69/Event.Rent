import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthContext } from '../../common/types/auth-context';
import {
  Prisma,
  StatusCliente,
  TipoCliente,
} from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { normalizeClientDocument, readClientDocument } from './client-document';
import type {
  ClientKind,
  CreateClientDto,
  ListClientsDto,
  UpdateClientDto,
} from './clients.dto';

export async function activeClientOptions(
  db: Prisma.TransactionClient,
  empresaId: string,
) {
  const rows = await db.cliente.findMany({
    where: { empresaId, status: StatusCliente.ATIVO },
    select: { id: true, nome: true, documento: true },
    orderBy: [{ nome: 'asc' }, { id: 'asc' }],
  });
  return rows.map(({ id, nome, documento }) => ({
    id,
    name: nome,
    reference: documento,
  }));
}

const clientTypes: Record<ClientKind, TipoCliente> = {
  individual: TipoCliente.PESSOA_FISICA,
  company: TipoCliente.PESSOA_JURIDICA,
};

const selection = {
  id: true,
  tipo: true,
  nome: true,
  documento: true,
  email: true,
  telefone: true,
  cidade: true,
  estado: true,
  status: true,
} satisfies Prisma.ClienteSelect;

function clientRow(
  client: Prisma.ClienteGetPayload<{ select: typeof selection }>,
) {
  const active = client.status === StatusCliente.ATIVO;
  return {
    id: client.id,
    kind: client.tipo === TipoCliente.PESSOA_FISICA ? 'individual' : 'company',
    name: client.nome,
    documentLabel: client.documento,
    phone: client.telefone ?? undefined,
    email: client.email ?? undefined,
    city: client.cidade ?? undefined,
    state: client.estado ?? undefined,
    status: active ? 'active' : 'inactive',
    actions: { view: true, edit: true, activate: !active, deactivate: active },
  };
}

function documentFor(raw: string, type: TipoCliente) {
  const document = readClientDocument(raw, type);
  if (!document) throw new BadRequestException('invalid-document');
  return document;
}

function writeFailure(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002')
      throw new ConflictException('document-conflict');
    if (error.code === 'P2025') throw new NotFoundException();
    if (error.code === 'P2034') throw new ConflictException('client-changed');
  }
  throw error;
}

@Injectable()
export class ClientsService {
  constructor(private readonly prisma: PrismaService) {}

  async options(actor: AuthContext) {
    return {
      status: 'ready',
      clients: await activeClientOptions(this.prisma, actor.companyId),
    };
  }

  list(actor: AuthContext, query: ListClientsDto) {
    const scope = { empresaId: actor.companyId };
    const activeScope = { ...scope, status: StatusCliente.ATIVO };
    const literal = query.search.replace(/[\\%_]/g, '\\$&');
    const document = normalizeClientDocument(query.search);
    const where: Prisma.ClienteWhereInput = {
      ...scope,
      ...(query.status !== 'all' && {
        status:
          query.status === 'active'
            ? StatusCliente.ATIVO
            : StatusCliente.INATIVO,
      }),
      ...(literal && {
        OR: [
          { nome: { contains: literal, mode: 'insensitive' } },
          { email: { contains: literal, mode: 'insensitive' } },
          ...(/^[A-Z0-9]+$/.test(document)
            ? [{ documento: { contains: document } }]
            : []),
        ],
      }),
    };
    return this.prisma.$transaction(
      async (tx) => {
        const clients = await tx.cliente.findMany({
          where,
          select: selection,
          orderBy: [
            query.nameOrder ? { nome: query.nameOrder } : { criadoEm: 'desc' },
            { id: 'asc' },
          ],
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
        });
        const filteredTotal = await tx.cliente.count({ where });
        const total = await tx.cliente.count({ where: scope });
        const active = await tx.cliente.count({ where: activeScope });
        return {
          status: 'ready',
          clients: clients.map(clientRow),
          filteredTotal,
          counts: { total, active, inactive: total - active },
          canCreate: true,
          canSortByName: true,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async detail(actor: AuthContext, id: string) {
    const record = await this.prisma.cliente.findUnique({
      where: { id, empresaId: actor.companyId },
      select: selection,
    });
    if (!record) throw new NotFoundException();
    return {
      status: 'ready',
      client: clientRow(record),
      editableFields: {
        name: record.nome,
        document: record.documento,
        email: record.email ?? '',
        phone: record.telefone ?? '',
      },
    };
  }

  create(actor: AuthContext, input: CreateClientDto) {
    const tipo = clientTypes[input.kind];
    const documento = documentFor(input.document, tipo);
    return this.prisma.cliente
      .create({
        data: {
          empresaId: actor.companyId,
          tipo,
          documento,
          nome: input.name,
          email: input.email,
          telefone: input.phone,
        },
        select: { id: true },
      })
      .catch(writeFailure);
  }

  async update(actor: AuthContext, id: string, input: UpdateClientDto) {
    const { kind, name, document, email, phone } = input;
    if (
      [kind, name, document, email, phone].every((value) => value === undefined)
    ) {
      throw new BadRequestException('Informe ao menos um campo cadastral.');
    }
    const where = { id, empresaId: actor.companyId };
    await this.prisma
      .$transaction(
        async (tx) => {
          const current = await tx.cliente.findUnique({
            where,
            select: { tipo: true, documento: true },
          });
          if (!current) throw new NotFoundException();
          const tipo = kind === undefined ? current.tipo : clientTypes[kind];
          const documento =
            kind !== undefined || document !== undefined
              ? documentFor(document ?? current.documento, tipo)
              : undefined;
          await tx.cliente.update({
            where,
            data: {
              tipo: kind === undefined ? undefined : tipo,
              nome: name,
              documento,
              email,
              telefone: phone,
            },
            select: { id: true },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      )
      .catch(writeFailure);
  }

  async changeStatus(actor: AuthContext, id: string, status: StatusCliente) {
    await this.prisma.cliente
      .update({
        where: { id, empresaId: actor.companyId },
        data: { status },
        select: { id: true },
      })
      .catch(writeFailure);
  }
}
