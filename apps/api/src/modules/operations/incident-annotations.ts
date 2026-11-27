import type { Prisma } from '../../generated/prisma/client';

type Annotation = {
  registeredById: string;
  createdAt: string;
  text?: string;
  estimatedCostCents?: number | null;
};
const author = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const date = /^(?!0000)\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/;
const keys = new Set([
  'registeredById',
  'createdAt',
  'text',
  'estimatedCostCents',
]);

function validAnnotation(value: unknown): value is Annotation {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const { registeredById, createdAt, text, estimatedCostCents } =
    value as Record<string, unknown>;
  if (Object.keys(value).some((key) => !keys.has(key))) return false;
  if (typeof registeredById !== 'string' || !author.test(registeredById))
    return false;
  if (typeof createdAt !== 'string' || !date.test(createdAt)) return false;
  const timestamp = new Date(createdAt);
  if (
    !Number.isFinite(timestamp.getTime()) ||
    timestamp.toISOString() !== createdAt
  )
    return false;
  if (
    text !== undefined &&
    (typeof text !== 'string' || !text.trim() || [...text].length > 6000)
  )
    return false;
  if (
    estimatedCostCents !== undefined &&
    estimatedCostCents !== null &&
    (typeof estimatedCostCents !== 'number' ||
      !Number.isSafeInteger(estimatedCostCents) ||
      estimatedCostCents < 0 ||
      estimatedCostCents > 999999999999)
  )
    return false;
  return (
    text !== undefined ||
    (estimatedCostCents !== undefined && estimatedCostCents !== null)
  );
}

export async function readIncidentAnnotations(
  tx: Prisma.TransactionClient,
  empresaId: string,
  value: Prisma.JsonValue,
) {
  if (!Array.isArray(value))
    return { annotations: [], annotationsIncomplete: true };
  const formatted = value.filter(validAnnotation);
  const ids = [
    ...new Set(formatted.map((item) => item.registeredById.toLowerCase())),
  ];
  const authors = ids.length
    ? await tx.usuario.findMany({
        where: { empresaId, id: { in: ids } },
        select: { id: true },
      })
    : [];
  const sameCompany = new Set(authors.map((user) => user.id));
  const annotations = formatted.filter((item) =>
    sameCompany.has(item.registeredById.toLowerCase()),
  );
  return {
    annotations,
    annotationsIncomplete: annotations.length !== value.length,
  };
}
