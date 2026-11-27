import { DeliveriesScreen } from '@/components/deliveries/deliveries-screen';

export default function LoadingDeliveries() {
  return <DeliveriesScreen initial={{ status: 'loading' }} />;
}
