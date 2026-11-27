import { CatalogScreen } from '@/components/catalog/catalog-screen';

export default function CatalogLoading() {
  return (
    <CatalogScreen
      initial={{
        categories: { status: 'loading' },
        kits: { status: 'loading' },
      }}
    />
  );
}
