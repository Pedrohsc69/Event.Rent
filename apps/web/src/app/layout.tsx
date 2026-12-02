import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'EventRent',
  description: 'Sistema de Gestão de Locação de Equipamentos para Eventos.',
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
