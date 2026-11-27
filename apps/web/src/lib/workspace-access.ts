import type {
  VerifiedWorkspaceSession,
  WorkspaceSession,
} from '@/services/workspace-session';

export function canManageEmployees(
  session: WorkspaceSession,
): session is VerifiedWorkspaceSession {
  return (
    session.status === 'authenticated' &&
    !session.mustChangePassword &&
    session.user.role === 'ADMINISTRADOR'
  );
}
