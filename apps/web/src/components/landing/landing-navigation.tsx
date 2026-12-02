import Image from 'next/image';
import Link from 'next/link';
import { SignupButton } from './signup-button';

const sectionLinks = [
  { href: '#inicio', label: 'Início' },
  { href: '#recursos', label: 'Recursos' },
  { href: '#sobre', label: 'Sobre' },
];

const navigationLink = 'rounded-sm transition-colors hover:text-landing-blue';

function SectionLinks() {
  return sectionLinks.map(({ href, label }) => (
    <a key={href} href={href} className={navigationLink}>
      {label}
    </a>
  ));
}

export function LandingHeader() {
  return (
    <header className="border-b border-landing-border bg-[#fefefe]">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-4 focus:z-10 focus:rounded-md focus:bg-white focus:p-3"
      >
        Pular para o conteúdo
      </a>
      <div className="landing-container grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-4 py-4 text-sm font-medium md:min-h-20 md:grid-cols-[1fr_auto_1fr] md:gap-x-8 md:py-0">
        <a href="#inicio" className="w-fit rounded-sm">
          <Image
            src="/landing/eventrent-horizontal.webp"
            alt="EventRent"
            width={141}
            height={28}
            loading="eager"
            unoptimized
            className="h-auto w-28 min-[375px]:w-[141px]"
          />
        </a>
        <nav
          aria-label="Navegação principal"
          className="col-span-2 row-start-2 flex flex-wrap justify-center gap-x-8 gap-y-2 border-t border-landing-border pt-3 md:col-span-1 md:row-auto md:-translate-x-6 md:border-0 md:pt-0"
        >
          <SectionLinks />
        </nav>
        <div className="col-start-2 row-start-1 flex items-center justify-end gap-3 md:col-start-3 md:gap-7">
          <Link href="/login" prefetch={false} className={navigationLink}>
            Entrar
          </Link>
          <SignupButton className="whitespace-nowrap max-[374px]:px-3">
            Criar conta
          </SignupButton>
        </div>
      </div>
    </header>
  );
}

export function LandingFooter() {
  return (
    <footer className="border-t-2 border-landing-border bg-[#fefefe] text-sm">
      <div className="landing-container py-10 md:py-16">
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-6">
          <div>
            <a href="#inicio" className="inline-flex rounded-sm">
              <Image
                src="/landing/eventrent-vertical.webp"
                alt="EventRent"
                width={75}
                height={59}
                unoptimized
              />
            </a>
            <p className="mt-2">
              Sistema de gestão para locação de equipamentos
            </p>
          </div>
          <nav
            aria-label="Navegação do rodapé"
            className="flex flex-wrap gap-x-8 gap-y-3 font-medium"
          >
            <SectionLinks />
            <Link href="/login" prefetch={false} className={navigationLink}>
              Entrar
            </Link>
          </nav>
        </div>
        <p className="mt-10 border-t border-landing-border pt-8 text-center text-landing-muted">
          © 2026 EventRent. Todos os direitos reservados.
        </p>
      </div>
    </footer>
  );
}
