import { DashboardContent } from '@/components/dashboard/dashboard-content';

export default function DashboardLoading() {
  return <DashboardContent result={{ status: 'loading' }} />;
}
