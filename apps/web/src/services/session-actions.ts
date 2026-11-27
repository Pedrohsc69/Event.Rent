'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import {
  accessCookie,
  authRequest,
  readIdentityJson,
  refreshCookie,
  sessionCookieOptions,
  type LoginResponse,
} from './session-transport';
import { readWorkspaceAccess } from './workspace-session';

type CookieStore = Awaited<ReturnType<typeof cookies>>;

function clearSession(store: CookieStore) {
  store.delete(accessCookie);
  store.delete(refreshCookie);
}

export async function startWorkspaceSession(email: string, password: string) {
  const response = await authRequest('login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (response?.status === 401 || response?.status === 400)
    return 'invalid-credentials';
  if (response?.status === 429) return 'rate-limited';
  if (!response?.ok) return 'unavailable';

  const data = await readIdentityJson<LoginResponse>(response);
  if (!data) return 'unavailable';
  const store = await cookies();
  store.set(accessCookie, data.accessToken, {
    ...sessionCookieOptions,
    maxAge: data.accessExpiresIn,
  });
  store.set(refreshCookie, data.refreshToken, {
    ...sessionCookieOptions,
    expires: new Date(data.sessionExpiresAt),
  });
  return data.session.mustChangePassword
    ? 'password-change-required'
    : 'authenticated';
}

export async function logoutWorkspace(): Promise<string> {
  const store = await cookies();
  const refresh = store.get(refreshCookie)?.value;
  const access = store.get(accessCookie)?.value;
  if (refresh || access) {
    const response = await authRequest('logout', {
      method: 'POST',
      headers: {
        Authorization: refresh ? `Refresh ${refresh}` : `Bearer ${access}`,
      },
    });
    if (!response?.ok && response?.status !== 401)
      return 'Não foi possível encerrar sua sessão. Tente novamente.';
  }
  clearSession(store);
  redirect('/login');
}

export async function changeWorkspacePassword(
  currentPassword: string,
  newPassword: string,
) {
  const access = await readWorkspaceAccess();
  if (access.status !== 'ready') return access.status;
  const response = await authRequest('change-password', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${access.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  if (response?.status === 400 || response?.status === 401) {
    const error = await readIdentityJson<{ message?: unknown }>(response);
    if (error?.message === 'invalid-credentials')
      return 'invalid-current-password';
    if (error?.message === 'password-must-change')
      return 'password-must-change';
    return response.status === 401 ? 'expired' : 'invalid';
  }
  if (!response?.ok) return 'unavailable';
  clearSession(await cookies());
  return 'changed';
}
