import type { Prisma } from '../../generated/prisma/client';

export const dashboardTimeZone = 'America/Sao_Paulo';

export async function dashboardPeriod(
  tx: Prisma.TransactionClient,
  month?: string,
) {
  const [period] = await tx.$queryRaw<
    { referenceAt: Date; month: string; start: Date; end: Date }[]
  >`
    WITH position AS MATERIALIZED (
      SELECT clock_timestamp() AS reference
    ), civil AS (
      SELECT reference,
        coalesce((${month ?? null} || '-01')::date,
          date_trunc('month', reference AT TIME ZONE ${dashboardTimeZone})::date) AS start
      FROM position
    )
    SELECT reference AS "referenceAt", to_char(start, 'YYYY-MM') AS month,
      start::timestamp AT TIME ZONE ${dashboardTimeZone} AS start,
      (start + interval '1 month') AT TIME ZONE ${dashboardTimeZone} AS "end"
    FROM civil
  `;
  return period;
}

export async function dashboardPeriodSummary(
  tx: Prisma.TransactionClient,
  companyId: string,
  start: Date,
  end: Date,
) {
  const [money] = await tx.$queryRaw<
    {
      contracted: string;
      activeCharges: string;
      cancelledCharges: string;
      operationsTotal: string;
      estimatedMaintenance: string | null;
      actualMaintenance: string | null;
    }[]
  >`
    WITH contracts AS (
      SELECT id, valor_total FROM reservas
      WHERE empresa_id = ${companyId}::uuid AND status <> 'CANCELADA'
        AND criado_em >= ${start} AND criado_em < ${end}
    ), charges AS (
      SELECT coalesce(sum(c.valor) FILTER (WHERE c.status = 'ATIVA'), 0) AS active,
        coalesce(sum(c.valor) FILTER (WHERE c.status = 'CANCELADA'), 0) AS cancelled
      FROM cobrancas_adicionais c
      JOIN ocorrencias o ON (o.empresa_id, o.id) = (c.empresa_id, c.ocorrencia_id)
      JOIN contracts r ON r.id = o.reserva_id
      WHERE c.empresa_id = ${companyId}::uuid
    ), base AS (
      SELECT coalesce(sum(valor_total), 0) AS contracted FROM contracts
    )
    SELECT (base.contracted * 100)::numeric(1000,0)::text AS contracted,
      (charges.active * 100)::numeric(1000,0)::text AS "activeCharges",
      (charges.cancelled * 100)::numeric(1000,0)::text AS "cancelledCharges",
      ((base.contracted + charges.active) * 100)::numeric(1000,0)::text AS "operationsTotal",
      (SELECT (sum(valor_estimado_manutencao) * 100)::numeric(1000,0)::text
        FROM ocorrencias WHERE empresa_id = ${companyId}::uuid AND tipo = 'AVARIA'
          AND confirmado_em >= ${start} AND confirmado_em < ${end}) AS "estimatedMaintenance",
      (SELECT (sum(custo_efetivo) * 100)::numeric(1000,0)::text
        FROM manutencoes WHERE empresa_id = ${companyId}::uuid AND status = 'CONCLUIDA'
          AND data_conclusao >= ${start} AND data_conclusao < ${end}) AS "actualMaintenance"
    FROM base CROSS JOIN charges
  `;
  const reservationsCreated = await tx.$queryRaw<
    { date: string; count: number }[]
  >`
    SELECT (criado_em AT TIME ZONE ${dashboardTimeZone})::date::text AS date, count(*)::int AS count
    FROM reservas WHERE empresa_id = ${companyId}::uuid
      AND criado_em >= ${start} AND criado_em < ${end}
    GROUP BY 1 ORDER BY 1
  `;
  return { moneyCents: money, reservationsCreated };
}
