import 'server-only';

import { cookies } from 'next/headers';
import { cache } from 'react';
import {
  accessCookie,
  refreshCookie,
  resolveWorkspaceSession,
} from './session-transport';

export type WorkspaceUser = {
  name: string;
  role: 'ADMINISTRADOR' | 'FUNCIONARIO';
  avatarUrl?: string;
};

export type VerifiedWorkspaceSession = {
  status: 'authenticated';
  user: WorkspaceUser;
  mustChangePassword: boolean;
};

export type WorkspaceSession =
  | VerifiedWorkspaceSession
  | { status: 'unavailable' | 'signed-out' | 'expired' };

export const readWorkspaceAccess = cache(async () => {
  const store = await cookies();
  return resolveWorkspaceSession(
    store.get(accessCookie)?.value,
    store.get(refreshCookie)?.value,
  );
});

export async function readWorkspaceSession(): Promise<WorkspaceSession> {
  const access = await readWorkspaceAccess();
  return access.status === 'ready' ? access.session : { status: access.status };
}
