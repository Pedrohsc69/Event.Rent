import type { Metadata } from 'next';
import { connection } from 'next/server';
import { CatalogScreen } from '@/components/catalog/catalog-screen';
import { readCatalog } from '@/services/catalog';
import { catalogQueries, type CatalogKind } from '@/services/catalog-types';
import { readWorkspaceSession } from '@/services/workspace-session';

export const metadata: Metadata = { title: 'Categorias e Kits | EventRent' };

export default async function CatalogPage() {
  await connection();
  const session = await readWorkspaceSession();
  if (session.status !== 'authenticated') {
    return (
      <CatalogScreen
        key={session.status}
        initial={{
          categories: { status: session.status },
          kits: { status: session.status },
        }}
      />
    );
  }
  const read = (kind: CatalogKind) =>
    readCatalog(kind, catalogQueries[kind]).catch(() => ({
      status: 'error' as const,
    }));
  const [categories, kits] = await Promise.all([
    read('categories'),
    read('kits'),
  ]);
  return (
    <CatalogScreen
      key={session.status}
      initial={{ categories, kits }}
      canQuery
    />
  );
}
