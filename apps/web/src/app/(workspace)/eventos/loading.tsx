import { EventsScreen } from '@/components/events/events-screen';

export default function EventsLoading() {
  return <EventsScreen initial={{ status: 'loading' }} />;
}
