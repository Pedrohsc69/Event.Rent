import { ClientsScreen } from '@/components/clients/clients-screen';

export default function ClientsLoading() {
  return <ClientsScreen initial={{ status: 'loading' }} />;
}
