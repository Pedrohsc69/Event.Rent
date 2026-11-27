import type {
  ClientDetailsResult,
  ClientMutation,
  ClientMutationResult,
  ClientQuery,
  ClientsFailure,
  ClientsResult,
} from './client-types';
import { readWorkspaceAccess } from './workspace-session';

async function clientAccess() {
  const access = await readWorkspaceAccess();
  if (access.status !== 'ready') return { status: access.status } as const;
  if (access.session.mustChangePassword)
    return { status: 'forbidden' } as const;
  return {
    status: 'ready',
    Authorization: `Bearer ${access.accessToken}`,
  } as const;
}

function clientPath(id: unknown) {
  return typeof id === 'string' &&
    /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)
    ? `clients/${id}`
    : undefined;
}

function clientFailure(response: Response | null): ClientsFailure {
  if (!response) return { status: 'unavailable' };
  if (response.status === 401) return { status: 'expired' };
  if (response.status === 403) return { status: 'forbidden' };
  if (response.status === 404) return { status: 'not-found' };
  if (response.status === 409) return { status: 'conflict' };
  return { status: 'error' };
}

export async function readClients(query: ClientQuery): Promise<ClientsResult> {
  const access = await clientAccess();
  if (access.status !== 'ready') return { status: access.status };
  const params = new URLSearchParams({
    search: query.search,
    status: query.status,
    page: String(query.page),
    pageSize: String(query.pageSize),
  });
  if (query.nameOrder) params.set('nameOrder', query.nameOrder);
  const response = await identityRequest(`clients?${params}`, {
    headers: { Authorization: access.Authorization },
  });
  if (!response?.ok) return clientFailure(response);
  return (
    (await readIdentityJson<ClientsResult>(response)) ?? { status: 'error' }
  );
}

export async function readClient(id: string): Promise<ClientDetailsResult> {
  const access = await clientAccess();
  if (access.status !== 'ready') return { status: access.status };
  const path = clientPath(id);
  if (!path) return { status: 'not-found' };
  const response = await identityRequest(path, {
    headers: { Authorization: access.Authorization },
  });
  if (!response?.ok) return clientFailure(response);
  return (
    (await readIdentityJson<ClientDetailsResult>(response)) ?? {
      status: 'error',
    }
  );
}

export async function changeClient(
  change: ClientMutation,
): Promise<ClientMutationResult> {
  const access = await clientAccess();
  if (access.status !== 'ready') return { status: access.status };
  if (!change) return { status: 'invalid', errors: {} };

  const operation = change.operation;
  const path = operation === 'create' ? 'clients' : clientPath(change.id);
  if (!path) return { status: 'not-found' };
  let body: object;
  if (operation === 'create') body = { ...change.fields, kind: change.kind };
  else if (operation === 'update') body = change.fields;
  else if (operation === 'activate' || operation === 'deactivate') {
    body = { status: operation === 'activate' ? 'ATIVO' : 'INATIVO' };
  } else return { status: 'invalid', errors: {} };

  const statusChange = operation === 'activate' || operation === 'deactivate';
  const response = await identityRequest(
    statusChange ? `${path}/status` : path,
    {
      method: operation === 'create' ? 'POST' : 'PATCH',
      headers: {
        Authorization: access.Authorization,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    },
  );
  if (response?.status === (operation === 'create' ? 201 : 204))
    return { status: 'success' };
  if (response?.status === 400 || response?.status === 409) {
    const error = await readIdentityJson<{ message?: unknown }>(response);
    if (error?.message === 'invalid-document')
      return {
        status: 'invalid',
        errors: { document: 'Informe um CPF ou CNPJ válido.' },
      };
    if (error?.message === 'document-conflict')
      return {
        status: 'invalid',
        errors: { document: 'Já existe um cliente com este documento.' },
      };
    if (response.status === 400) return { status: 'invalid', errors: {} };
  }
  return clientFailure(response);
}
import 'server-only';

import { identityRequest, readIdentityJson } from './session-transport';
