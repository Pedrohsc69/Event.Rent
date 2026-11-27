import 'server-only';

import type { VerifiedWorkspaceSession } from './workspace-session';

export const accessCookie = 'eventrent_access';
export const refreshCookie = 'eventrent_refresh';
export const sessionCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  path: '/',
} as const;

type AccessResponse = {
  accessToken: string;
  accessExpiresIn: number;
  session: VerifiedWorkspaceSession;
};

export type LoginResponse = AccessResponse & {
  refreshToken: string;
  sessionExpiresAt: string;
};

export async function identityRequest(path: string, options?: RequestInit) {
  const base = process.env.NEXT_PUBLIC_API_URL;
  if (!base) return null;
  try {
    return await fetch(`${base}/${path}`, {
      ...options,
      cache: 'no-store',
      redirect: 'error',
    });
  } catch {
    return null;
  }
}

export function authRequest(path: string, options?: RequestInit) {
  return identityRequest(`auth/${path}`, options);
}

export async function readIdentityJson<T>(
  response: Response,
): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export async function renewAccess(refresh: string) {
  const response = await authRequest('session', {
    headers: { Authorization: `Refresh ${refresh}` },
  });
  if (response?.status === 401) return { status: 'expired' } as const;
  if (response?.ok) {
    const data = await readIdentityJson<AccessResponse>(response);
    if (data) {
      return {
        status: 'ready',
        data,
      } as const;
    }
  }
  return { status: 'unavailable' } as const;
}

export async function resolveWorkspaceSession(
  access?: string,
  refresh?: string,
) {
  if (access) {
    const response = await authRequest('session', {
      headers: { Authorization: `Bearer ${access}` },
    });
    if (response?.ok) {
      const session =
        await readIdentityJson<VerifiedWorkspaceSession>(response);
      if (session)
        return {
          status: 'ready',
          session,
          accessToken: access,
          renewedFor: undefined,
        } as const;
    }
    if (response?.status !== 401) return { status: 'unavailable' } as const;
  }
  if (refresh) {
    const renewed = await renewAccess(refresh);
    if (renewed.status !== 'ready') return renewed;
    return {
      status: 'ready',
      session: renewed.data.session,
      accessToken: renewed.data.accessToken,
      renewedFor: renewed.data.accessExpiresIn,
    } as const;
  }
  return { status: access ? 'expired' : 'signed-out' } as const;
}
