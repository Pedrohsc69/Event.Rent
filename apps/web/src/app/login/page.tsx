import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthShell, EventRentSymbol } from '@/components/auth/auth-shell';
import { LoginForm } from '@/components/auth/login-form';

export const metadata: Metadata = {
  title: 'Entrar | EventRent',
  description: 'Acesse sua conta corporativa no EventRent.',
};

const statusMessages = {
  cadastrada: 'Empresa cadastrada. Entre com a conta do administrador.',
  expirada: 'Sua sessão expirou. Entre novamente para continuar.',
  indisponivel: 'Não foi possível verificar a sessão. Tente entrar novamente.',
  'senha-alterada': 'Senha alterada. Entre novamente com a nova senha.',
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ estado?: string | string[] }>;
}) {
  const { estado } = await searchParams;
  const message =
    typeof estado === 'string' && Object.hasOwn(statusMessages, estado)
      ? statusMessages[estado as keyof typeof statusMessages]
      : undefined;
  return (
    <AuthShell title="Acessar sua conta">
      <main className="relative isolate grid flex-1 place-items-center overflow-hidden px-4 py-8 sm:py-12">
        <EventRentSymbol className="pointer-events-none absolute right-3 bottom-3 -z-10 aspect-[569/296] w-[min(70vw,569px)] opacity-10 lg:right-10 lg:bottom-[38px]" />

        <section
          aria-labelledby="login-title"
          className="w-full max-w-md rounded-xl border border-landing-border bg-white px-6 pt-10 pb-8 shadow-xs sm:px-10 sm:pt-14 sm:pb-10"
        >
          <div className="text-center">
            <EventRentSymbol className="mx-auto h-8 w-14" />
            <h1
              id="login-title"
              className="landing-title mt-8 text-2xl leading-8 font-semibold text-landing-ink"
            >
              Entrar
            </h1>
            <p className="mx-auto mt-2 max-w-xs text-sm/5 text-landing-muted">
              Entre com suas credenciais corporativas para continuar
            </p>
          </div>

          {message && (
            <p
              role="status"
              className="mt-5 rounded-lg bg-blue-50 p-3 text-sm text-landing-ink"
            >
              {message}
            </p>
          )}
          <LoginForm />

          <p className="mt-8 border-t border-slate-100 pt-6 text-center text-sm/5">
            Ainda não possui uma conta?{' '}
            <Link
              href="/cadastro"
              prefetch={false}
              className="rounded-sm font-medium text-landing-blue hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-landing-blue"
            >
              Criar conta
            </Link>
          </p>
        </section>
      </main>

      <footer className="grid min-h-12 place-items-center px-4 py-3 text-center text-xs text-landing-muted">
        <p>
          © 2026 EventRent. Todos os direitos reservados. Plataforma de Gestão
          de Locação.
        </p>
      </footer>
    </AuthShell>
  );
}
