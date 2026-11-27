import { BadRequestException, Injectable } from '@nestjs/common';
import type { AuthContext } from '../../common/types/auth-context';
import { Prisma, StatusCobranca } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { literalSearch } from '../inventory/inventory-policy';
import type { CreateCharge, OperationsQuery } from './operations.dto';
import {
  cents,
  conflict,
  confirmed,
  dates,
  found,
  lockIncident,
  money,
  mutate,
  page,
  repeatableRead,
  requireAdministrator,
} from './operations.store';

const scope = {
  ocorrencia: {
    select: {
      id: true,
      tipo: true,
      reservaId: true,
      reserva: {
        select: {
          orcamento: { select: { cliente: { select: { nome: true } } } },
        },
      },
    },
  },
  registradoPor: { select: { nome: true } },
  canceladoPor: { select: { nome: true } },
} satisfies Prisma.CobrancaAdicionalInclude;

function summary(
  row: Prisma.CobrancaAdicionalGetPayload<{ include: typeof scope }>,
) {
  return {
    id: row.id,
    incidentId: row.ocorrenciaId,
    incidentType: row.ocorrencia.tipo,
    reservationId: row.ocorrencia.reservaId,
    client: row.ocorrencia.reserva.orcamento.cliente.nome,
    description: row.descricao,
    valueCents: cents(row.valor),
    status: row.status,
    registeredBy: row.registradoPor.nome,
    createdAt: row.criadoEm,
    canceledAt: row.canceladoEm,
    canceledBy: row.canceladoPor?.nome,
    cancellationReason: row.motivoCancelamento,
  };
}

@Injectable()
export class AdditionalChargesService {
  constructor(private readonly db: PrismaService) {}

  list(actor: AuthContext, query: OperationsQuery) {
    const empresaId = actor.companyId;
    const search = literalSearch(query.search.trim());
    const contains = { contains: search, mode: 'insensitive' as const };
    if (
      query.status &&
      !Object.values(StatusCobranca).some((status) => status === query.status)
    )
      throw new BadRequestException('operational-invalid-status');
    return this.db.$transaction(async (tx) => {
      const refs = /^[a-f0-9-]{1,36}$/i.test(search)
        ? await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM cobrancas_adicionais WHERE empresa_id=${empresaId}::uuid AND
        (id::text LIKE ${search.toLowerCase() + '%'} OR ocorrencia_id::text LIKE ${search.toLowerCase() + '%'})
      `
        : [];
      const where: Prisma.CobrancaAdicionalWhereInput = {
        empresaId,
        status: query.status as StatusCobranca | undefined,
        criadoEm: dates(query),
        ocorrencia: {
          reservaId: query.reservationId,
          tipo: query.type,
          reserva: query.clientId
            ? { orcamento: { clienteId: query.clientId } }
            : undefined,
        },
        OR: search
          ? [
              { id: { in: refs.map((row) => row.id) } },
              { descricao: contains },
              {
                ocorrencia: {
                  reserva: { orcamento: { cliente: { nome: contains } } },
                },
              },
            ]
          : undefined,
      };
      const rows = await tx.cobrancaAdicional.findMany({
        where,
        include: scope,
        orderBy: [{ criadoEm: 'desc' }, { id: 'desc' }],
        ...page(query),
      });
      const filteredTotal = await tx.cobrancaAdicional.count({ where });
      const counts = await tx.cobrancaAdicional.groupBy({
        where: { empresaId },
        by: ['status'],
        _count: true,
      });
      return {
        status: 'ready',
        rows: rows.map(summary),
        filteredTotal,
        counts: Object.fromEntries(
          counts.map((row) => [row.status, row._count]),
        ),
      };
    }, repeatableRead);
  }

  async detail(actor: AuthContext, id: string) {
    const row = found(
      await this.db.cobrancaAdicional.findUnique({
        where: { empresaId: actor.companyId, id },
        include: scope,
      }),
    );
    return {
      status: 'ready',
      details: {
        ...summary(row),
        permissions: {
          cancel: actor.role === 'ADMINISTRADOR' && row.status === 'ATIVA',
        },
      },
    };
  }

  create(actor: AuthContext, id: string, input: CreateCharge) {
    return mutate(this.db, async (tx) => {
      const empresaId = actor.companyId;
      const incident = await lockIncident(tx, empresaId, id);
      confirmed(incident);
      return tx.cobrancaAdicional.create({
        data: {
          empresaId,
          ocorrenciaId: id,
          registradoPorId: actor.userId,
          status: 'ATIVA',
          descricao: input.description,
          valor: money(input.valueCents),
        },
        select: { id: true },
      });
    });
  }

  cancel(actor: AuthContext, id: string, reason: string) {
    requireAdministrator(actor);
    return mutate(this.db, async (tx) => {
      const empresaId = actor.companyId;
      const source = found(
        await tx.cobrancaAdicional.findUnique({
          where: { empresaId, id },
          select: { ocorrenciaId: true },
        }),
      );
      await lockIncident(tx, empresaId, source.ocorrenciaId);
      const row = found(
        await tx.cobrancaAdicional.findUnique({
          where: { empresaId, id },
          select: { status: true, criadoEm: true },
        }),
      );
      if (row.status !== 'ATIVA') conflict('charge-already-canceled');
      await tx.cobrancaAdicional.update({
        where: { empresaId, id },
        data: {
          status: 'CANCELADA',
          canceladoEm: new Date(Math.max(Date.now(), row.criadoEm.getTime())),
          canceladoPorId: actor.userId,
          motivoCancelamento: reason,
        },
      });
    });
  }
}
