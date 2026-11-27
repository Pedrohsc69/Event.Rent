import { EmployeesScreen } from '@/components/employees/employees-screen';

export default function EmployeesLoading() {
  return <EmployeesScreen initial={{ status: 'loading' }} />;
}
