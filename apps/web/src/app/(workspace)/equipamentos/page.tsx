import type { Metadata } from 'next';
import { connection } from 'next/server';
import { EquipmentScreen } from '@/components/equipment/equipment-screen';
import { readEquipment, readEquipmentCategories } from '@/services/equipment';
import {
  initialEquipmentQuery,
  type EquipmentResult,
  type EquipmentCategoriesResult,
} from '@/services/equipment-types';
import { readWorkspaceSession } from '@/services/workspace-session';

export const metadata: Metadata = { title: 'Equipamentos | EventRent' };

export default async function EquipmentPage() {
  await connection();
  const session = await readWorkspaceSession();
  if (session.status !== 'authenticated') {
    return (
      <EquipmentScreen
        key={session.status}
        initial={{ status: session.status }}
      />
    );
  }
  let initial: EquipmentResult;
  let categories: EquipmentCategoriesResult | undefined;
  try {
    [initial, categories] = await Promise.all([
      readEquipment(initialEquipmentQuery),
      readEquipmentCategories(),
    ]);
  } catch {
    initial = { status: 'error' };
  }
  return (
    <EquipmentScreen
      key={session.status}
      initial={initial}
      categories={categories}
      canQuery
    />
  );
}
