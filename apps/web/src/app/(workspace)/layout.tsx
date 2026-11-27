import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { AppShell } from '@/components/workspace/app-shell';
import { inter } from '@/lib/inter';
import { logoutWorkspace } from '@/services/session-actions';
import { readWorkspaceSession } from '@/services/workspace-session';

export default async function WorkspaceLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await readWorkspaceSession();
  if (session.status !== 'authenticated') {
    if (session.status === 'expired') redirect('/login?estado=expirada');
    if (session.status === 'unavailable')
      redirect('/login?estado=indisponivel');
    redirect('/login');
  }
  if (session.mustChangePassword) redirect('/alterar-senha');

  return (
    <div
      className={`${inter.className} min-h-dvh bg-landing-surface text-landing-copy`}
    >
      <AppShell session={session} logoutAction={logoutWorkspace}>
        {children}
      </AppShell>
    </div>
  );
}
