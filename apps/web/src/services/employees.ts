import 'server-only';

import { canManageEmployees } from '@/lib/workspace-access';
import { identityRequest, readIdentityJson } from './session-transport';
import { readWorkspaceAccess } from './workspace-session';
import type {
  EmployeeAccessFailure,
  EmployeeChange,
  EmployeeChangeResult,
  EmployeeDetailsResult,
  EmployeeFailure,
  EmployeeFields,
  EmployeeQuery,
  EmployeesResult,
} from './employee-types';

async function employeeAccess() {
  const access = await readWorkspaceAccess();
  if (access.status !== 'ready') return { status: access.status } as const;
  if (!canManageEmployees(access.session))
    return { status: 'forbidden' } as const;
  return {
    status: 'authorized',
    authorization: `Bearer ${access.accessToken}`,
  } as const;
}

export async function readEmployeeAccess(): Promise<
  'authorized' | EmployeeAccessFailure
> {
  return (await employeeAccess()).status;
}

function employeePath(id: string) {
  return `employees/${encodeURIComponent(id)}`;
}

function isEmployeeId(id: unknown): id is string {
  return (
    typeof id === 'string' &&
    /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)
  );
}

export async function readEmployee(id: string): Promise<EmployeeDetailsResult> {
  const access = await employeeAccess();
  if (access.status !== 'authorized') return { status: access.status };
  if (!isEmployeeId(id)) return { status: 'not-found' };
  const response = await identityRequest(employeePath(id), {
    headers: { Authorization: access.authorization },
  });
  if (!response?.ok) return employeeFailure(response);
  return (
    (await readIdentityJson<EmployeeDetailsResult>(response)) ?? {
      status: 'error',
    }
  );
}

function employeeFailure(response: Response | null): EmployeeFailure {
  if (!response) return { status: 'unavailable' };
  if (response.status === 401) return { status: 'expired' };
  if (response.status === 403) return { status: 'forbidden' };
  if (response.status === 404) return { status: 'not-found' };
  if (response.status === 409) return { status: 'conflict' };
  return { status: 'error' };
}

export async function readEmployees(
  query: EmployeeQuery,
): Promise<EmployeesResult> {
  const access = await employeeAccess();
  if (access.status !== 'authorized') return { status: access.status };
  const params = new URLSearchParams({
    search: query.search,
    status: query.status,
    page: String(query.page),
    pageSize: String(query.pageSize),
  });
  const response = await identityRequest(`employees?${params}`, {
    headers: { Authorization: access.authorization },
  });
  if (!response?.ok) return employeeFailure(response);
  return (
    (await readIdentityJson<EmployeesResult>(response)) ?? { status: 'error' }
  );
}

export async function changeEmployee(
  change: EmployeeChange,
): Promise<EmployeeChangeResult> {
  const access = await employeeAccess();
  if (access.status !== 'authorized') return { status: access.status };
  if (!change) return { status: 'invalid', errors: {} };
  const { operation } = change;
  const create = operation === 'create';
  if (!create && !isEmployeeId(change.id)) return { status: 'not-found' };

  let path: string;
  let body: object;
  if (operation === 'create' || operation === 'update') {
    const { fields } = change;
    const name = typeof fields?.name === 'string' ? fields.name.trim() : '';
    const email = typeof fields?.email === 'string' ? fields.email.trim() : '';
    const temporaryPassword =
      operation === 'create' ? change.fields?.temporaryPassword : undefined;
    const errors: EmployeeFields = {};
    if ((create || fields?.name !== undefined) && !name)
      errors.name = 'Informe o nome do funcionário.';
    if ((create || fields?.email !== undefined) && !email)
      errors.email = 'Informe o e-mail do funcionário.';
    if (
      create &&
      (typeof temporaryPassword !== 'string' ||
        Array.from(temporaryPassword).length < 8)
    )
      errors.temporaryPassword = 'Use pelo menos 8 caracteres.';
    if (Object.keys(errors).length) return { status: 'invalid', errors };
    path = operation === 'create' ? 'employees' : employeePath(change.id);
    body = {
      name: name || undefined,
      email: email || undefined,
      ...(create && { temporaryPassword }),
    };
  } else if (operation === 'activate' || operation === 'deactivate') {
    path = `${employeePath(change.id)}/status`;
    body = { status: operation === 'activate' ? 'ATIVO' : 'INATIVO' };
  } else {
    return { status: 'invalid', errors: {} };
  }

  const response = await identityRequest(path, {
    method: create ? 'POST' : 'PATCH',
    headers: {
      Authorization: access.authorization,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (response?.status === (create ? 201 : 204)) return { status: 'success' };
  if (response?.status === 409) {
    const error = await readIdentityJson<{ message?: unknown }>(response);
    if (error?.message === 'email-conflict')
      return {
        status: 'invalid',
        errors: { email: 'Este e-mail já está cadastrado.' },
      };
  }
  if (response?.status === 400) return { status: 'invalid', errors: {} };
  return employeeFailure(response);
}
