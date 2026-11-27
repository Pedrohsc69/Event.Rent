import type { Metadata } from 'next';
import { connection } from 'next/server';
import { EventsScreen } from '@/components/events/events-screen';
import { initialEventQuery, type EventResult } from '@/services/event-types';
import { readEvents } from '@/services/events';
import { readWorkspaceSession } from '@/services/workspace-session';

export const metadata: Metadata = { title: 'Eventos | EventRent' };

export default async function EventsPage() {
  await connection();
  const session = await readWorkspaceSession();
  if (session.status !== 'authenticated') {
    return (
      <EventsScreen key={session.status} initial={{ status: session.status }} />
    );
  }
  let initial: EventResult;
  try {
    initial = await readEvents(initialEventQuery);
  } catch {
    initial = { status: 'error' };
  }
  return <EventsScreen key={session.status} initial={initial} canQuery />;
}
