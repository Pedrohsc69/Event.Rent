import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  createParamDecorator,
} from '@nestjs/common';
import type { Request } from 'express';
import { SessionService, type CurrentSession } from './session.service';

export function sessionCredentials(authorization?: string) {
  const [, scheme, token] =
    /^(Bearer|Refresh) ([^\s]+)$/i.exec(authorization ?? '') ?? [];
  return scheme?.toLowerCase() === 'bearer'
    ? { access: token }
    : { refresh: token };
}

type AuthenticatedRequest = Request & { currentSession: CurrentSession };

export const SessionActor = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().currentSession
      .actor,
);

@Injectable()
export class BusinessSessionGuard implements CanActivate {
  constructor(private readonly sessions: SessionService) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const { access } = sessionCredentials(request.headers.authorization);
    if (!access) throw new UnauthorizedException();
    const session = await this.sessions.readAccess(access);
    if (session.mustChangePassword) {
      throw new ForbiddenException('password-change-required');
    }
    request.currentSession = session;
    return true;
  }
}
