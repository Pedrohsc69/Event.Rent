import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthShell, EventRentSymbol } from '@/components/auth/auth-shell';
import { ChangePasswordForm } from '@/components/auth/change-password-form';
import { readWorkspaceSession } from '@/services/workspace-session';

export const metadata: Metadata = { title: 'Alterar senha | EventRent' };

export default async function ChangePasswordPage() {
  const session = await readWorkspaceSession();
  if (session.status === 'expired') redirect('/login?estado=expirada');
  if (session.status === 'unavailable') redirect('/login?estado=indisponivel');
  if (session.status !== 'authenticated') redirect('/login');
  if (!session.mustChangePassword) redirect('/dashboard');

  return (
    <AuthShell title="Alterar senha">
      <main className="relative isolate grid flex-1 place-items-center overflow-hidden px-4 py-8 sm:py-12">
        <EventRentSymbol className="pointer-events-none absolute right-3 bottom-3 -z-10 aspect-[569/296] w-[min(70vw,569px)] opacity-10 lg:right-10 lg:bottom-[38px]" />
        <section
          aria-labelledby="change-password-title"
          className="w-full max-w-md rounded-xl border border-landing-border bg-white px-6 py-8 shadow-xs sm:px-10 sm:py-10"
        >
          <div className="text-center">
            <EventRentSymbol className="mx-auto h-8 w-14" />
            <h1
              id="change-password-title"
              className="landing-title mt-6 text-2xl leading-8 font-semibold text-landing-ink"
            >
              Alterar senha
            </h1>
            <p className="mx-auto mt-2 max-w-xs text-sm/5 text-landing-muted">
              Defina uma nova senha para acessar a área de trabalho.
            </p>
          </div>
          <ChangePasswordForm />
        </section>
      </main>
    </AuthShell>
  );
}
