import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'EventRent',
  description: 'Ambiente de desenvolvimento do EventRent',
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
