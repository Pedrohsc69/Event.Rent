import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Role, type AuthContext } from '../../common/types/auth-context';
import {
  Prisma,
  StatusEmpresa,
  StatusUsuario,
} from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type {
  CreateEmployeeDto,
  ListEmployeesDto,
  RegisterDto,
  UpdateEmployeeDto,
} from './identity.dto';
import { hashPassword } from './password';

export const activeAccount = {
  status: StatusUsuario.ATIVO,
  empresa: { status: StatusEmpresa.ATIVA },
} satisfies Prisma.UsuarioWhereInput;

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function uniqueConflict(
  error: unknown,
  code: 'cnpj-conflict' | 'email-conflict',
): never {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  ) {
    throw new ConflictException(code);
  }
  throw error;
}

export function concurrentChange(error: unknown): never {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2034'
  ) {
    throw new ConflictException('identity-changed');
  }
  throw error;
}

function employeeScope(actor: AuthContext) {
  return { empresaId: actor.companyId, perfil: Role.Employee };
}

const employeeSelection = {
  id: true,
  nome: true,
  email: true,
  status: true,
} satisfies Prisma.UsuarioSelect;

function employeeRow(
  record: Prisma.UsuarioGetPayload<{ select: typeof employeeSelection }>,
) {
  const active = record.status === StatusUsuario.ATIVO;
  return {
    id: record.id,
    name: record.nome,
    email: record.email,
    status: active ? ('active' as const) : ('inactive' as const),
    actions: { view: true, edit: true, deactivate: active, activate: !active },
  };
}

@Injectable()
export class IdentityService {
  constructor(private readonly prisma: PrismaService) {}

  async register(input: RegisterDto) {
    const senhaHash = await hashPassword(input.password);
    return this.prisma.$transaction(async (tx) => {
      const empresa = await tx.empresa
        .create({
          data: {
            nome: input.companyName,
            cnpj: input.cnpj.trim().toUpperCase(),
          },
          select: { id: true },
        })
        .catch((error: unknown) => uniqueConflict(error, 'cnpj-conflict'));
      const administrador = await tx.usuario
        .create({
          data: {
            empresaId: empresa.id,
            nome: input.administratorName,
            email: normalizeEmail(input.email),
            perfil: Role.Administrator,
            senhaHash,
            deveAlterarSenha: false,
          },
          select: { id: true },
        })
        .catch((error: unknown) => uniqueConflict(error, 'email-conflict'));
      return { companyId: empresa.id, userId: administrador.id };
    });
  }

  private async requireAdministrator(
    tx: Prisma.TransactionClient,
    actor: AuthContext,
  ) {
    const account = await tx.usuario.findFirst({
      where: { id: actor.userId, empresaId: actor.companyId, ...activeAccount },
      select: { perfil: true, deveAlterarSenha: true },
    });
    if (!account) throw new UnauthorizedException();
    if (account.deveAlterarSenha)
      throw new ForbiddenException('password-change-required');
    if (
      account.perfil !== Role.Administrator ||
      actor.role !== Role.Administrator
    ) {
      throw new ForbiddenException();
    }
  }

  async createEmployee(actor: AuthContext, input: CreateEmployeeDto) {
    await this.requireAdministrator(this.prisma, actor);
    const senhaHash = await hashPassword(input.temporaryPassword);
    return this.prisma.$transaction(async (tx) => {
      await this.requireAdministrator(tx, actor);
      const employee = await tx.usuario
        .create({
          data: {
            empresaId: actor.companyId,
            nome: input.name,
            email: normalizeEmail(input.email),
            perfil: Role.Employee,
            senhaHash,
            deveAlterarSenha: true,
          },
          select: { id: true },
        })
        .catch((error: unknown) => uniqueConflict(error, 'email-conflict'));
      return { id: employee.id };
    });
  }

  listEmployees(actor: AuthContext, query: ListEmployeesDto) {
    const companyEmployees = employeeScope(actor);
    const where: Prisma.UsuarioWhereInput = {
      ...companyEmployees,
      ...(query.search && {
        OR: [
          { nome: { contains: query.search, mode: 'insensitive' } },
          { email: { contains: query.search, mode: 'insensitive' } },
        ],
      }),
      ...(query.status !== 'all' && {
        status:
          query.status === 'active'
            ? StatusUsuario.ATIVO
            : StatusUsuario.INATIVO,
      }),
    };
    return this.prisma.$transaction(
      async (tx) => {
        await this.requireAdministrator(tx, actor);
        const employees = await tx.usuario.findMany({
          where,
          orderBy: [{ nome: 'asc' }, { id: 'asc' }],
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
          select: employeeSelection,
        });
        const filteredTotal = await tx.usuario.count({ where });
        const total = await tx.usuario.count({ where: companyEmployees });
        const active = await tx.usuario.count({
          where: { ...companyEmployees, status: StatusUsuario.ATIVO },
        });
        return {
          status: 'ready' as const,
          employees: employees.map(employeeRow),
          filteredTotal,
          counts: { total, active, inactive: total - active },
          canCreate: true,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
    );
  }

  async readEmployee(actor: AuthContext, id: string) {
    await this.requireAdministrator(this.prisma, actor);
    const record = await this.prisma.usuario.findUnique({
      where: { id, ...employeeScope(actor) },
      select: employeeSelection,
    });
    if (!record) throw new NotFoundException();
    return {
      status: 'ready' as const,
      employee: employeeRow(record),
      editableFields: { name: record.nome, email: record.email },
    };
  }

  async updateEmployee(
    actor: AuthContext,
    id: string,
    input: UpdateEmployeeDto,
  ) {
    await this.prisma.$transaction(async (tx) => {
      await this.requireAdministrator(tx, actor);
      if (input.name === undefined && input.email === undefined) {
        throw new BadRequestException('Informe o nome ou o e-mail.');
      }
      try {
        await tx.usuario.update({
          where: { id, ...employeeScope(actor) },
          data: {
            ...(input.name !== undefined && { nome: input.name }),
            ...(input.email !== undefined && {
              email: normalizeEmail(input.email),
            }),
          },
          select: { id: true },
        });
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2025'
        ) {
          throw new NotFoundException();
        }
        uniqueConflict(error, 'email-conflict');
      }
    });
  }

  async changeEmployeeStatus(
    actor: AuthContext,
    id: string,
    status: StatusUsuario,
  ) {
    await this.prisma
      .$transaction(
        async (tx) => {
          await this.requireAdministrator(tx, actor);
          const where = { id, ...employeeScope(actor) };
          const record = await tx.usuario.findUnique({
            where,
            select: { status: true },
          });
          if (!record) throw new NotFoundException();
          if (record.status !== status) {
            await tx.usuario.update({
              where,
              data: { status },
              select: { id: true },
            });
          }
          // Also clear any older sessions left on an inactive account before reactivation.
          if (status === StatusUsuario.INATIVO || record.status !== status) {
            await tx.sessao.deleteMany({ where: { usuarioId: id } });
          }
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      )
      .catch(concurrentChange);
  }
}
