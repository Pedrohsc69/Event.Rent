import { createHash, randomBytes } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { AuthContext } from '../../common/types/auth-context';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { ChangePasswordDto, LoginDto } from './identity.dto';
import {
  activeAccount,
  concurrentChange,
  normalizeEmail,
} from './identity.service';
import { LoginAttempts } from './login-attempts';
import { hashPassword, verifyPassword } from './password';

const accessLifetimeSeconds = 15 * 60;
const sessionLifetimeMillis = 8 * 60 * 60 * 1000;
const opaqueToken = /^[A-Za-z0-9_-]{43}$/;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const tokenHash = (token: string) =>
  createHash('sha256').update(token).digest('hex');

const sessionSelection = {
  id: true,
  expiraEm: true,
  usuario: {
    select: {
      id: true,
      empresaId: true,
      nome: true,
      perfil: true,
      deveAlterarSenha: true,
    },
  },
} satisfies Prisma.SessaoSelect;
type SessionRecord = Prisma.SessaoGetPayload<{
  select: typeof sessionSelection;
}>;

export type CurrentSession = {
  id: string;
  actor: AuthContext;
  name: string;
  mustChangePassword: boolean;
};

export function publicSession(session: CurrentSession) {
  return {
    status: 'authenticated' as const,
    user: { name: session.name, role: session.actor.role },
    mustChangePassword: session.mustChangePassword,
  };
}

function toCurrentSession(record: SessionRecord): CurrentSession {
  const user = record.usuario;
  return {
    id: record.id,
    actor: { userId: user.id, companyId: user.empresaId, role: user.perfil },
    name: user.nome,
    mustChangePassword: user.deveAlterarSenha,
  };
}

@Injectable()
export class SessionService {
  private readonly loginAttempts = new LoginAttempts();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  private async issueAccess(record: SessionRecord) {
    const accessExpiresIn = Math.min(
      accessLifetimeSeconds,
      Math.floor((record.expiraEm.getTime() - Date.now()) / 1000),
    );
    if (accessExpiresIn < 1) throw new UnauthorizedException();
    const accessToken = await this.jwt.signAsync(
      { sub: record.usuario.id, sid: record.id },
      { expiresIn: accessExpiresIn },
    );
    return {
      accessToken,
      accessExpiresIn,
      session: publicSession(toCurrentSession(record)),
    };
  }

  login(input: LoginDto) {
    const address = normalizeEmail(input.email);
    return this.loginAttempts.check(address, () =>
      this.authenticate(address, input.password),
    );
  }

  private async authenticate(email: string, password: string) {
    const account = await this.prisma.usuario.findUnique({
      where: { email },
      select: { id: true, senhaHash: true },
    });
    const valid = await verifyPassword(password, account?.senhaHash);
    if (!account || !valid)
      throw new UnauthorizedException('invalid-credentials');

    const refreshToken = randomBytes(32).toString('base64url');
    const record = await this.prisma
      .$transaction(
        async (tx) => {
          const current = await tx.usuario.findFirst({
            where: {
              id: account.id,
              email,
              senhaHash: account.senhaHash,
              ...activeAccount,
            },
            select: { id: true },
          });
          if (!current) throw new UnauthorizedException('invalid-credentials');
          const now = new Date();
          await tx.sessao.deleteMany({
            where: { usuarioId: current.id, expiraEm: { lte: now } },
          });
          return tx.sessao.create({
            data: {
              usuarioId: current.id,
              tokenHash: tokenHash(refreshToken),
              expiraEm: new Date(now.getTime() + sessionLifetimeMillis),
            },
            select: sessionSelection,
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      )
      .catch(concurrentChange);
    return {
      ...(await this.issueAccess(record)),
      refreshToken,
      sessionExpiresAt: record.expiraEm.toISOString(),
    };
  }

  private async verifyAccess(token: string) {
    let claims: { sub?: string; sid?: string };
    try {
      claims = await this.jwt.verifyAsync<typeof claims>(token);
    } catch {
      throw new UnauthorizedException();
    }
    if (
      !claims.sub ||
      !claims.sid ||
      !uuid.test(claims.sub) ||
      !uuid.test(claims.sid)
    ) {
      throw new UnauthorizedException();
    }
    return { id: claims.sid, usuarioId: claims.sub };
  }

  private async findSession(where: Prisma.SessaoWhereInput) {
    const record = await this.prisma.sessao.findFirst({
      where: { ...where, expiraEm: { gt: new Date() }, usuario: activeAccount },
      select: sessionSelection,
    });
    if (!record) throw new UnauthorizedException();
    return record;
  }

  async readAccess(token: string) {
    return toCurrentSession(
      await this.findSession(await this.verifyAccess(token)),
    );
  }

  async refresh(token: string) {
    if (!opaqueToken.test(token)) throw new UnauthorizedException();
    return this.issueAccess(
      await this.findSession({ tokenHash: tokenHash(token) }),
    );
  }

  async logout(access?: string, refresh?: string) {
    if (refresh && opaqueToken.test(refresh)) {
      await this.prisma.sessao.deleteMany({
        where: { tokenHash: tokenHash(refresh) },
      });
    } else if (access) {
      await this.prisma.sessao.deleteMany({
        where: await this.verifyAccess(access),
      });
    }
  }

  async changePassword(session: CurrentSession, input: ChangePasswordDto) {
    const where: Prisma.UsuarioWhereInput = {
      id: session.actor.userId,
      empresaId: session.actor.companyId,
      ...activeAccount,
    };
    const account = await this.prisma.usuario.findFirst({
      where,
      select: { senhaHash: true },
    });
    const valid = await verifyPassword(
      input.currentPassword,
      account?.senhaHash,
    );
    if (!account || !valid)
      throw new UnauthorizedException('invalid-credentials');
    if (input.currentPassword === input.newPassword) {
      throw new BadRequestException('password-must-change');
    }
    const senhaHash = await hashPassword(input.newPassword);
    await this.prisma
      .$transaction(
        async (tx) => {
          const { count } = await tx.usuario.updateMany({
            where: {
              ...where,
              senhaHash: account.senhaHash,
              sessoes: {
                some: { id: session.id, expiraEm: { gt: new Date() } },
              },
            },
            data: { senhaHash, deveAlterarSenha: false },
          });
          if (count !== 1) throw new UnauthorizedException();
          await tx.sessao.deleteMany({
            where: { usuarioId: session.actor.userId },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      )
      .catch(concurrentChange);
  }
}
