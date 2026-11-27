import type { Metadata } from 'next';
import { connection } from 'next/server';
import { EmployeesScreen } from '@/components/employees/employees-screen';
import {
  initialEmployeeQuery,
  type EmployeesResult,
} from '@/services/employee-types';
import { readEmployeeAccess, readEmployees } from '@/services/employees';

export const metadata: Metadata = { title: 'Funcionários | EventRent' };

export default async function EmployeesPage() {
  await connection();
  const access = await readEmployeeAccess();
  if (access !== 'authorized')
    return <EmployeesScreen key={access} initial={{ status: access }} />;

  let initial: EmployeesResult;
  try {
    initial = await readEmployees(initialEmployeeQuery);
  } catch {
    initial = { status: 'error' };
  }
  return <EmployeesScreen key={access} initial={initial} canQuery />;
}
