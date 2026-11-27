import { Layers, SlidersVertical } from 'lucide-react';
import { SignupButton } from './signup-button';

export function CallToAction() {
  return (
    <section
      id="sobre"
      aria-labelledby="about-title"
      className="py-14 md:py-[76px] xl:py-24"
    >
      <div className="landing-container">
        <div className="relative isolate overflow-hidden rounded-3xl border border-[#dbeafe] bg-linear-to-b from-[#f4f8ff] to-landing-surface px-5 py-12 text-center shadow-xs md:px-10 md:py-16">
          <div
            aria-hidden="true"
            className="absolute right-8 top-6 -z-10 hidden size-24 rotate-6 place-items-center rounded-xl border border-[#dbeafe] bg-white/60 text-[#75a6ff] shadow-xs lg:grid"
          >
            <SlidersVertical className="size-8" />
          </div>
          <div
            aria-hidden="true"
            className="absolute bottom-6 left-8 -z-10 hidden size-24 -rotate-6 place-items-center rounded-xl border border-[#dbeafe] bg-white/60 text-[#75a6ff] shadow-xs lg:grid"
          >
            <Layers className="size-8" />
          </div>
          <h2
            id="about-title"
            className="landing-title mx-auto max-w-[650px] text-3xl leading-none font-extrabold text-landing-ink md:text-[40px]"
          >
            Tenha <span className="text-landing-blue">mais controle</span> sobre
            suas locações
          </h2>
          <p className="mx-auto mt-6 max-w-[670px] text-lg leading-7">
            Centralize as informações da sua empresa e acompanhe todo o processo
            de locação em um único lugar.
          </p>
          <SignupButton className="mt-10 h-14 px-8 text-base font-semibold shadow-lg shadow-blue-700/25">
            Criar minha conta
          </SignupButton>
          <p className="mt-8 text-xs leading-4 text-landing-muted">
            Sem taxa de adesão ou contrato de fidelidade.
          </p>
        </div>
      </div>
    </section>
  );
}
