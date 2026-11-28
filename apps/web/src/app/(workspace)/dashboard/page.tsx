import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { DashboardContent } from '@/components/dashboard/dashboard-content';
import { readDashboard, type DashboardResult } from '@/services/dashboard';
import {
  readWorkspaceSession,
  type WorkspaceSession,
} from '@/services/workspace-session';

export const metadata: Metadata = { title: 'Dashboard | EventRent' };

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string | string[] }>;
}) {
  await connection();
  const session = await readWorkspaceSession();
  const { mes } = await searchParams;
  return (
    <Suspense
      fallback={
        <DashboardContent
          session={session}
          requestedMonth={typeof mes === 'string' ? mes : undefined}
          result={{ status: 'loading' }}
        />
      }
    >
      <DashboardIndicators session={session} month={mes} />
    </Suspense>
  );
}

async function DashboardIndicators({
  session,
  month,
}: {
  session: WorkspaceSession;
  month?: string | string[];
}) {
  let result: DashboardResult = { status: 'unavailable' };

  if (session.status === 'authenticated') {
    try {
      result = Array.isArray(month)
        ? { status: 'invalid' }
        : await readDashboard(month);
    } catch {
      result = { status: 'error' };
    }
  }

  return (
    <DashboardContent
      session={session}
      result={result}
      requestedMonth={typeof month === 'string' ? month : undefined}
    />
  );
}
