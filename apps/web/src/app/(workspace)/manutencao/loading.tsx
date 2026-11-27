import { MaintenanceScreen } from '@/components/maintenance/maintenance-screen';

export default function LoadingMaintenance() {
  return <MaintenanceScreen initial={{ status: 'loading' }} />;
}
