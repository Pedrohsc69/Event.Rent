import type { Prisma } from '../generated/prisma/client';

export async function databaseClock(
  tx: Prisma.TransactionClient,
): Promise<Date> {
  const [row] = await tx.$queryRaw<{ instant: Date }[]>`
    SELECT clock_timestamp()::timestamptz(3) AS instant
  `;
  return row.instant;
}
