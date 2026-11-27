import { NextResponse, type NextRequest } from 'next/server';
import {
  accessCookie,
  refreshCookie,
  resolveWorkspaceSession,
  sessionCookieOptions,
} from '@/services/session-transport';

export async function proxy(request: NextRequest) {
  if (request.method !== 'GET' && request.method !== 'HEAD')
    return NextResponse.next();
  const access = await resolveWorkspaceSession(
    request.cookies.get(accessCookie)?.value,
    request.cookies.get(refreshCookie)?.value,
  );
  if (access.status !== 'ready') {
    const path =
      access.status === 'expired'
        ? '/login?estado=expirada'
        : access.status === 'unavailable'
          ? '/login?estado=indisponivel'
          : '/login';
    const response = NextResponse.redirect(new URL(path, request.url));
    if (access.status === 'expired') {
      response.cookies.delete(accessCookie);
      response.cookies.delete(refreshCookie);
    }
    return response;
  }

  if (access.renewedFor) request.cookies.set(accessCookie, access.accessToken);
  const response = access.session.mustChangePassword
    ? NextResponse.redirect(new URL('/alterar-senha', request.url))
    : access.renewedFor
      ? NextResponse.next({ request: { headers: request.headers } })
      : NextResponse.next();
  if (access.renewedFor) {
    response.cookies.set(accessCookie, access.accessToken, {
      ...sessionCookieOptions,
      maxAge: access.renewedFor,
    });
  }
  return response;
}

export const config = {
  matcher: [
    '/dashboard',
    '/clientes',
    '/funcionarios',
    '/equipamentos',
    '/categorias-kits',
    '/eventos',
    '/orcamentos/:path*',
    '/reservas',
    '/entregas',
    '/devolucoes',
    '/ocorrencias-cobrancas',
    '/manutencao',
  ],
};
