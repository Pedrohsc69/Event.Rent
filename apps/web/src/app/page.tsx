import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { CallToAction } from '@/components/landing/call-to-action';
import { FeaturesSection } from '@/components/landing/features-section';
import { HeroSection } from '@/components/landing/hero-section';
import {
  LandingFooter,
  LandingHeader,
} from '@/components/landing/landing-navigation';

const inter = localFont({
  src: '../components/landing/fonts/InterVariable.woff2',
  weight: '100 900',
  display: 'swap',
});

export const metadata: Metadata = {
  description:
    'Gerencie equipamentos, clientes, orçamentos, reservas e devoluções em um único sistema com o EventRent.',
};

export default function Home() {
  return (
    <div
      id="inicio"
      className={`${inter.className} landing bg-white text-landing-copy`}
    >
      <LandingHeader />
      <main id="conteudo" tabIndex={-1}>
        <HeroSection />
        <FeaturesSection />
        <CallToAction />
      </main>
      <LandingFooter />
    </div>
  );
}
