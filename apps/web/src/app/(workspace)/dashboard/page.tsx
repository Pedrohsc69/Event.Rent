import type { Metadata } from 'next';
import { connection } from 'next/server';
import { DashboardContent } from '@/components/dashboard/dashboard-content';
import { readDashboard, type DashboardResult } from '@/services/dashboard';
import { readWorkspaceSession } from '@/services/workspace-session';

export const metadata: Metadata = { title: 'Dashboard | EventRent' };

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string | string[] }>;
}) {
  await connection();
  const session = await readWorkspaceSession();
  const { mes } = await searchParams;
  let result: DashboardResult = { status: 'unavailable' };

  if (session.status === 'authenticated') {
    try {
      result = Array.isArray(mes)
        ? { status: 'invalid' }
        : await readDashboard(mes);
    } catch {
      result = { status: 'error' };
    }
  }

  return (
    <DashboardContent
      session={session}
      result={result}
      requestedMonth={typeof mes === 'string' ? mes : undefined}
    />
  );
}
