import 'server-only';

import { identityRequest, readIdentityJson } from './session-transport';
import { readWorkspaceAccess } from './workspace-session';

export function inventoryId(id: unknown): id is string {
  return (
    typeof id === 'string' &&
    /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)
  );
}

export async function inventoryRequest(path: string, options?: RequestInit) {
  const access = await readWorkspaceAccess();
  if (access.status !== 'ready') return { status: access.status } as const;
  if (access.session.mustChangePassword)
    return { status: 'forbidden' } as const;
  const headers = new Headers(options?.headers);
  headers.set('Authorization', `Bearer ${access.accessToken}`);
  const response = await identityRequest(path, { ...options, headers });
  if (!response) return { status: 'unavailable' } as const;
  if (response.status === 401) return { status: 'expired' } as const;
  if (response.status === 403) return { status: 'forbidden' } as const;
  if (response.status === 404) return { status: 'not-found' } as const;
  if (response.ok) return { status: 'ok', response } as const;
  if (response.status === 400 || response.status === 409) {
    const error = await readIdentityJson<{
      message?: unknown;
      shortages?: unknown;
      details?: unknown;
    }>(response);
    return {
      status: response.status === 409 ? 'conflict' : 'invalid',
      code: error?.message,
      shortages: error?.shortages,
      details: error?.details,
    } as const;
  }
  return { status: 'error' } as const;
}

export async function inventoryRead<T>(path: string) {
  const result = await inventoryRequest(path);
  if (result.status === 'ok')
    return (
      (await readIdentityJson<T>(result.response)) ?? {
        status: 'error' as const,
      }
    );
  if (result.status === 'invalid') return { status: 'error' } as const;
  return { status: result.status } as const;
}

export function inventoryWrite(
  path: string,
  method: 'POST' | 'PATCH',
  body: object,
) {
  return inventoryRequest(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}
