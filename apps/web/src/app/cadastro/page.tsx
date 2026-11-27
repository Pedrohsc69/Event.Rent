import type { Metadata } from 'next';
import Link from 'next/link';
import { ShieldCheck } from 'lucide-react';
import { AuthShell, EventRentSymbol } from '@/components/auth/auth-shell';
import { RegistrationForm } from '@/components/auth/registration-form';

export const metadata: Metadata = {
  title: 'Criar Conta | EventRent',
  description:
    'Cadastro da empresa e do administrador responsável no EventRent.',
};

export default function RegistrationPage() {
  return (
    <AuthShell
      title="Cadastro da Empresa"
      headerClassName="min-h-[65px] lg:px-8"
      titleClassName="text-landing-copy"
    >
      <main className="relative isolate flex flex-1 flex-col items-center justify-center gap-3 overflow-hidden px-4 pt-8 pb-10 sm:pt-10 sm:pb-[52px]">
        <EventRentSymbol className="pointer-events-none absolute bottom-3 left-3 -z-10 aspect-[534/286] w-[min(70vw,534px)] opacity-10 lg:bottom-12 lg:left-[37px]" />

        <p className="flex items-center justify-center gap-2 text-center text-xs/4 text-landing-muted">
          <ShieldCheck
            aria-hidden="true"
            size={16}
            className="shrink-0 text-emerald-700"
          />
          Os dados ficam neste formulário enquanto o cadastro estiver
          indisponível.
        </p>

        <section
          aria-labelledby="registration-title"
          className="w-full max-w-xl rounded-2xl border border-landing-border bg-white px-5 pt-9 pb-8 shadow-xs sm:px-10 sm:pt-11 sm:pb-10"
        >
          <div className="text-center">
            <EventRentSymbol className="mx-auto h-8 w-14" />
            <h1
              id="registration-title"
              className="landing-title mt-4 text-2xl/8 font-bold text-landing-ink"
            >
              Criar Conta
            </h1>
            <p className="mt-1 text-sm/5 text-landing-muted">
              Preencha os dados da sua empresa e do administrador responsável.
            </p>
          </div>

          <RegistrationForm />

          <p className="mt-8 text-center text-sm/5">
            Já possui uma conta?{' '}
            <Link
              href="/login"
              className="rounded-sm font-medium text-landing-blue hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-landing-blue"
            >
              Entrar
            </Link>
          </p>
        </section>
      </main>

      <footer className="grid min-h-[65px] place-items-center border-t border-slate-100 bg-white px-4 py-4 text-center text-xs/4 text-landing-muted">
        <p>
          © 2026 EventRent Gestão de Equipamentos e Eventos. Todos os direitos
          reservados.
        </p>
      </footer>
    </AuthShell>
  );
}
