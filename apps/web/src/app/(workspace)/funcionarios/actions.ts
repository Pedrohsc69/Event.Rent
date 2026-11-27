'use server';

import type { EmployeeChange, EmployeeQuery } from '@/services/employee-types';
import {
  changeEmployee,
  readEmployee,
  readEmployees,
} from '@/services/employees';

export async function queryEmployees({
  search,
  status,
  page,
  pageSize,
}: EmployeeQuery) {
  return readEmployees({
    search: typeof search === 'string' ? search.trim() : '',
    status,
    page,
    pageSize,
  });
}

export async function queryEmployee(id: string) {
  return readEmployee(id);
}

export async function submitEmployee(change: EmployeeChange) {
  return changeEmployee(change);
}
