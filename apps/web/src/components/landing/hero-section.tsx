import { ArrowRight, CircleCheck, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DashboardPreview } from './dashboard-preview';
import { SignupButton } from './signup-button';

export function HeroSection() {
  return (
    <section
      aria-labelledby="hero-title"
      className="py-14 md:py-[76px] xl:py-24"
    >
      <div className="landing-container grid items-center gap-x-8 gap-y-10 lg:grid-cols-2">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-[#dbeafe] bg-landing-tint px-3 py-1.5 text-xs leading-4 font-semibold tracking-[0.02em] text-landing-link">
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-full bg-landing-blue"
            />
            PLATAFORMA ESPECIALIZADA PARA EVENTOS
          </p>
          <h1
            id="hero-title"
            className="landing-title mt-6 max-w-[530px] text-[clamp(2.125rem,4vw,3rem)] leading-none font-extrabold text-landing-ink"
          >
            Gestão de locação de equipamentos para eventos, de forma simples e
            organizada.
          </h1>
          <p className="mt-6 max-w-[510px] text-lg leading-[1.65]">
            Gerencie equipamentos, clientes, orçamentos, reservas e devoluções
            em um único sistema.
          </p>
          <div className="mt-8 flex flex-wrap gap-4">
            <SignupButton className="min-h-[54px] px-6 text-base font-semibold shadow-md shadow-blue-700/20">
              Começar Agora
              <ArrowRight aria-hidden="true" className="size-4" />
            </SignupButton>
            <Button
              asChild
              className="min-h-[54px] border border-[#cbd5e1] bg-white px-6 text-base font-semibold text-slate-700 shadow-xs hover:bg-landing-surface"
            >
              <a href="#recursos">Conhecer o Sistema</a>
            </Button>
          </div>
          <ul className="mt-6 flex flex-wrap gap-x-8 gap-y-3 border-t border-[#f1f5f9] pt-6 text-xs leading-4 text-landing-muted">
            <li className="flex items-center gap-1.5">
              <CircleCheck
                aria-hidden="true"
                className="size-4 text-emerald-600"
              />
              Controle de estoque e saídas
            </li>
            <li className="flex items-center gap-1.5">
              <ShieldCheck
                aria-hidden="true"
                className="size-4 text-landing-blue"
              />
              Organização de agendas e reservas
            </li>
          </ul>
        </div>
        <DashboardPreview />
      </div>
    </section>
  );
}
