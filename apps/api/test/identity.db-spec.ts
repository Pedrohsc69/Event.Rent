import 'dotenv/config';
import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { Role } from '../src/common/types/auth-context';
import { configureApp } from '../src/configure-app';
import { StatusEmpresa, StatusUsuario } from '../src/generated/prisma/client';
import { isValidCnpj } from '../src/modules/identity/cnpj';
import { IdentityService } from '../src/modules/identity/identity.service';
import { hashPassword, verifyPassword } from '../src/modules/identity/password';
import { PrismaService } from '../src/prisma/prisma.service';

const testSuite =
  process.env.EVENTRENT_IDENTITY_DB_TEST === '1' ? describe : describe.skip;
const initialPassword = 'senha-ficticia-inicial';
const bearer = (token: string) => `Bearer ${token}`;
const refresh = (token: string) => `Refresh ${token}`;
const document = () => {
  const base = `A${randomBytes(6).toString('hex').slice(0, 11).toUpperCase()}`;
  for (let value = 0; value <= 99; value++) {
    const candidate = base + String(value).padStart(2, '0');
    if (isValidCnpj(candidate)) return candidate;
  }
  throw new Error('Não foi possível gerar o CNPJ de teste.');
};
const email = () => `${randomUUID()}@example.com`;

type Registered = { companyId: string; userId: string };
type LoginResult = {
  accessToken: string;
  refreshToken: string;
  accessExpiresIn: number;
  sessionExpiresAt: string;
  session: { mustChangePassword: boolean };
};

testSuite('Identidade HTTP com PostgreSQL real', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const http = () => request(app.getHttpServer());
  const input = () => ({
    companyName: 'Empresa de teste',
    cnpj: document(),
    administratorName: 'Administrador de teste',
    email: email(),
    password: initialPassword,
  });

  async function register(data = input()) {
    const { body } = await http()
      .post('/api/auth/register')
      .send(data)
      .expect(201);
    return { data, ...(body as Registered) };
  }

  async function login(address: string, password = initialPassword) {
    const { body } = await http()
      .post('/api/auth/login')
      .send({ email: address, password })
      .expect(200);
    return body as LoginResult;
  }

  async function employee(admin: LoginResult, name: string) {
    const address = email();
    const { body } = await http()
      .post('/api/employees')
      .set('Authorization', bearer(admin.accessToken))
      .send({ name, email: address, temporaryPassword: initialPassword })
      .expect(201);
    return { id: (body as { id: string }).id, email: address };
  }

  const session = (token: string) =>
    http().get('/api/auth/session').set('Authorization', token);
  const employees = (token: string) =>
    http().get('/api/employees').set('Authorization', bearer(token));

  beforeAll(async () => {
    const database = new URL(process.env.DATABASE_URL ?? '');
    if (!/^\/eventrent_identity_test_[a-z0-9_]+$/.test(database.pathname)) {
      throw new Error('Use um banco descartável eventrent_identity_test_*.');
    }
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication({ logger: false });
    configureApp(app, 'http://localhost:3000');
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('valida os dígitos do CNPJ numérico e alfanumérico antes de persistir', async () => {
    expect(isValidCnpj('11222333000181')).toBe(true);
    expect(isValidCnpj('12ABC34501DE35')).toBe(true);
    expect(isValidCnpj('00000000000000')).toBe(false);
    for (const cnpj of ['11222333000182', '12ABC34501DE36']) {
      await http()
        .post('/api/auth/register')
        .send({ ...input(), cnpj })
        .expect(400);
      expect(await prisma.empresa.count({ where: { cnpj } })).toBe(0);
    }
  });

  it('limita tentativas de login agrupando variações de caixa do e-mail', async () => {
    const address = email();
    for (let attempt = 0; attempt < 5; attempt++) {
      await http()
        .post('/api/auth/login')
        .send({ email: address, password: initialPassword })
        .expect(401);
    }
    await http()
      .post('/api/auth/login')
      .send({ email: address.toUpperCase(), password: initialPassword })
      .expect(429, { statusCode: 429, message: 'login-rate-limited' });
  });

  it('persiste o cadastro atômico com administrador ativo e CNPJ alfanumérico', async () => {
    const data = input();
    const { companyId, userId } = await register({
      ...data,
      email: data.email.toUpperCase(),
    });
    const company = await prisma.empresa.findUniqueOrThrow({
      where: { id: companyId },
      include: { usuarios: true },
    });
    const [{ senhaHash, ...admin }] = company.usuarios;
    expect(company.status).toBe(StatusEmpresa.ATIVA);
    expect(company.cnpj).toBe(data.cnpj);
    expect(company.usuarios).toHaveLength(1);
    expect(admin).toMatchObject({
      id: userId,
      empresaId: companyId,
      email: data.email,
      perfil: Role.Administrator,
      status: StatusUsuario.ATIVO,
      deveAlterarSenha: false,
    });
    expect(await verifyPassword(initialPassword, senhaHash)).toBe(true);
    expect(senhaHash === initialPassword).toBe(false);
    expect(admin.criadoEm).toBeInstanceOf(Date);
  });

  it('rejeita CNPJ e e-mail duplicados e reverte a empresa quando o administrador falha', async () => {
    const { data } = await register();
    await http()
      .post('/api/auth/register')
      .send({ ...input(), cnpj: data.cnpj.toLowerCase() })
      .expect(409, { statusCode: 409, message: 'cnpj-conflict' });
    const duplicateEmail = { ...input(), email: data.email.toUpperCase() };
    await http()
      .post('/api/auth/register')
      .send(duplicateEmail)
      .expect(409, { statusCode: 409, message: 'email-conflict' });
    expect(
      await prisma.empresa.count({ where: { cnpj: duplicateEmail.cnpj } }),
    ).toBe(0);
  });

  it('aplica a chave estrangeira e as duas unicidades diretamente no banco', async () => {
    const cnpj = document();
    const company = await prisma.empresa.create({
      data: { nome: 'Empresa', cnpj },
    });
    const other = await prisma.empresa.create({
      data: { nome: 'Outra', cnpj: document() },
    });
    const address = email();
    const data = {
      nome: 'Usuário',
      email: address,
      perfil: Role.Employee,
      senhaHash: await hashPassword(initialPassword),
    };
    const first = await prisma.usuario.create({
      data: { ...data, empresaId: company.id },
    });
    const second = await prisma.usuario.create({
      data: { ...data, email: email(), empresaId: company.id },
    });
    const related = await prisma.empresa.findUniqueOrThrow({
      where: { id: company.id },
      include: { usuarios: { select: { id: true } } },
    });
    expect(related.usuarios.map(({ id }) => id).sort()).toEqual(
      [first.id, second.id].sort(),
    );
    await expect(
      prisma.empresa.create({ data: { nome: 'Duplicada', cnpj } }),
    ).rejects.toMatchObject({ code: 'P2002' });
    await expect(
      prisma.usuario.create({ data: { ...data, empresaId: other.id } }),
    ).rejects.toMatchObject({ code: 'P2002' });
    await expect(
      prisma.usuario.create({
        data: { ...data, email: email(), empresaId: randomUUID() },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
  });

  it('isola listagens, grava funcionários com senha temporária e rejeita empresa forjada', async () => {
    const a = await register();
    const b = await register();
    const admin = await login(a.data.email);
    const otherAdmin = await login(b.data.email);
    const own = await employee(admin, 'Alfa');
    await employee(admin, 'Beta');
    const foreign = await employee(otherAdmin, 'Alfa');
    const { senhaHash, ...record } = await prisma.usuario.findUniqueOrThrow({
      where: { id: own.id },
    });
    expect(record).toMatchObject({
      empresaId: a.companyId,
      perfil: Role.Employee,
      deveAlterarSenha: true,
    });
    expect(await verifyPassword(initialPassword, senhaHash)).toBe(true);
    expect(senhaHash === initialPassword).toBe(false);
    const { body } = await employees(admin.accessToken)
      .query({ search: 'Alfa', page: 1, pageSize: 6 })
      .expect(200);
    expect(body).toEqual({
      status: 'ready',
      employees: [
        {
          id: own.id,
          name: 'Alfa',
          email: own.email,
          status: 'active',
          actions: {
            view: true,
            edit: true,
            deactivate: true,
            activate: false,
          },
        },
      ],
      filteredTotal: 1,
      counts: { total: 2, active: 2, inactive: 0 },
      canCreate: true,
    });
    await employees(admin.accessToken)
      .query({ empresaId: b.companyId })
      .expect(400);
    const payload = {
      name: 'Indevido',
      email: email(),
      temporaryPassword: initialPassword,
    };
    await http()
      .post('/api/employees')
      .set('Authorization', bearer(admin.accessToken))
      .send({ ...payload, empresaId: b.companyId })
      .expect(400);
    await http()
      .post('/api/employees')
      .set('Authorization', bearer(admin.accessToken))
      .send({ ...payload, email: foreign.email })
      .expect(409);
    await expect(
      app.get(IdentityService).createEmployee(
        {
          userId: a.userId,
          companyId: b.companyId,
          role: Role.Administrator,
        },
        payload,
      ),
    ).rejects.toMatchObject({ status: 401 });
  });

  it('bloqueia credenciais incorretas, usuário inativo e empresa inativa', async () => {
    const account = await register();
    const activeSession = await login(account.data.email);
    const invalid = { statusCode: 401, message: 'invalid-credentials' };
    const attempt = (address: string, password: string) =>
      http()
        .post('/api/auth/login')
        .send({ email: address, password })
        .expect(401, invalid);
    await attempt(account.data.email, 'senha-incorreta');
    await attempt(email(), initialPassword);
    await prisma.usuario.update({
      where: { id: account.userId },
      data: { status: StatusUsuario.INATIVO },
    });
    await attempt(account.data.email, initialPassword);
    await employees(activeSession.accessToken).expect(401);
    await prisma.usuario.update({
      where: { id: account.userId },
      data: { status: StatusUsuario.ATIVO },
    });
    await prisma.empresa.update({
      where: { id: account.companyId },
      data: { status: StatusEmpresa.INATIVA },
    });
    await attempt(account.data.email, initialPassword);
    await session(refresh(activeSession.refreshToken)).expect(401);
    await employees(activeSession.accessToken).expect(401);
  });

  it('exige troca antes de operações normais, valida a senha atual e revoga ambas as sessões', async () => {
    const { data } = await register();
    const admin = await login(data.email);
    const user = await employee(admin, 'Funcionário');
    const temp = await login(user.email);
    const second = await login(user.email);
    expect(temp.session.mustChangePassword).toBe(true);
    await employees(temp.accessToken).expect(403, {
      statusCode: 403,
      message: 'password-change-required',
    });
    const change = (payload: object) =>
      http()
        .post('/api/auth/change-password')
        .set('Authorization', bearer(temp.accessToken))
        .send(payload);
    const nextPassword = 'senha-ficticia-alterada';
    await change({
      userId: user.id,
      currentPassword: initialPassword,
      newPassword: nextPassword,
    }).expect(400);
    await change({
      currentPassword: 'incorreta',
      newPassword: nextPassword,
    }).expect(401);
    await change({
      currentPassword: initialPassword,
      newPassword: initialPassword,
    }).expect(400);
    await change({
      currentPassword: initialPassword,
      newPassword: nextPassword,
    }).expect(204);
    await session(bearer(temp.accessToken)).expect(401);
    await session(refresh(second.refreshToken)).expect(401);
    const changed = await login(user.email, nextPassword);
    expect(changed.session.mustChangePassword).toBe(false);
    const create = await http()
      .post('/api/employees')
      .set('Authorization', bearer(changed.accessToken))
      .send({
        name: 'Outro',
        email: email(),
        temporaryPassword: initialPassword,
      })
      .expect(403);
    expect((create.body as { message: string }).message).not.toBe(
      'password-change-required',
    );
    await http()
      .post('/api/auth/login')
      .send({ email: user.email, password: initialPassword })
      .expect(401);
  });

  it('renova dentro do limite absoluto, rejeita refresh em operações de negócio e revoga no logout', async () => {
    const { data } = await register();
    const current = await login(data.email);
    const jwt = app.get(JwtService);
    const claims = jwt.decode<{
      sub: string;
      sid: string;
      exp: number;
      iat: number;
    }>(current.accessToken);
    expect(claims.exp - claims.iat).toBeLessThanOrEqual(900);
    const expiresAt = Date.parse(current.sessionExpiresAt);
    expect(expiresAt - Date.now()).toBeLessThanOrEqual(8 * 60 * 60 * 1000);
    expect(expiresAt).toBeGreaterThan(Date.now());
    const expiredAccess = await jwt.signAsync(
      { sub: claims.sub, sid: claims.sid },
      { expiresIn: -5 },
    );
    await session(bearer(expiredAccess)).expect(401);
    await http()
      .get('/api/employees')
      .set('Authorization', refresh(current.refreshToken))
      .expect(401);
    const renewed = await session(refresh(current.refreshToken))
      .expect(200)
      .expect('Cache-Control', 'no-store');
    const { accessToken } = renewed.body as Pick<LoginResult, 'accessToken'>;
    await employees(accessToken).expect(200);
    await http()
      .post('/api/auth/logout')
      .set('Authorization', refresh(current.refreshToken))
      .expect(204);
    await session(refresh(current.refreshToken)).expect(401);
    await session(bearer(accessToken)).expect(401);

    const next = await login(data.email);
    const { sid } = jwt.decode<{ sid: string }>(next.accessToken);
    await prisma.sessao.update({
      where: { id: sid },
      data: { expiraEm: new Date(0) },
    });
    await session(refresh(next.refreshToken)).expect(401);
    await session(bearer(next.accessToken)).expect(401);
  });

  it('restringe consulta e gerenciamento à própria empresa e ao perfil funcionário', async () => {
    const a = await register();
    const b = await register();
    const admin = await login(a.data.email);
    const otherAdmin = await login(b.data.email);
    const own = await employee(admin, 'Funcionário próprio');
    const foreign = await employee(otherAdmin, 'Funcionário externo');
    const path = (id: string) => `/api/employees/${id}`;
    const fetchDetail = (id: string, token = admin.accessToken) =>
      http().get(path(id)).set('Authorization', bearer(token));
    const available = await fetchDetail(own.id)
      .expect(200)
      .expect('Cache-Control', 'no-store');
    expect(available.body).toEqual({
      status: 'ready',
      employee: {
        id: own.id,
        name: 'Funcionário próprio',
        email: own.email,
        status: 'active',
        actions: { view: true, edit: true, deactivate: true, activate: false },
      },
      editableFields: { name: 'Funcionário próprio', email: own.email },
    });
    await http().get(path(own.id)).expect(401);
    const missing = await fetchDetail(randomUUID()).expect(404);
    for (const id of [foreign.id, a.userId, b.userId]) {
      await fetchDetail(id).expect(404, missing.body);
      await http()
        .patch(path(id))
        .set('Authorization', bearer(admin.accessToken))
        .send({ name: 'Nome recusado' })
        .expect(404, missing.body);
      await http()
        .patch(`${path(id)}/status`)
        .set('Authorization', bearer(admin.accessToken))
        .send({ status: StatusUsuario.INATIVO })
        .expect(404, missing.body);
    }
    await prisma.usuario.update({
      where: { id: own.id },
      data: { deveAlterarSenha: false },
    });
    const employeeSession = await login(own.email);
    await fetchDetail(own.id, employeeSession.accessToken).expect(403);
    await http()
      .patch(path(own.id))
      .set('Authorization', bearer(employeeSession.accessToken))
      .send({ name: 'Nome recusado' })
      .expect(403);
    await http()
      .patch(`${path(own.id)}/status`)
      .set('Authorization', bearer(employeeSession.accessToken))
      .send({ status: StatusUsuario.INATIVO })
      .expect(403);
    expect(
      await prisma.usuario.findUnique({
        where: { id: foreign.id },
        select: { nome: true, status: true },
      }),
    ).toEqual({ nome: 'Funcionário externo', status: StatusUsuario.ATIVO });
  });

  it('edita nome e e-mail separadamente, mantém os demais campos e rejeita conflitos', async () => {
    const a = await register();
    const b = await register();
    const admin = await login(a.data.email);
    const own = await employee(admin, 'Antes');
    const update = (payload: object) =>
      http()
        .patch(`/api/employees/${own.id}`)
        .set('Authorization', bearer(admin.accessToken))
        .send(payload);
    const before = await prisma.usuario.findUniqueOrThrow({
      where: { id: own.id },
    });
    await update({ name: '  Depois  ' }).expect(204);
    const address = email();
    await update({ email: `  ${address.toUpperCase()}  ` }).expect(204);
    await update({
      name: 'Sem persistência',
      email: b.data.email.toUpperCase(),
    }).expect(409, { statusCode: 409, message: 'email-conflict' });
    for (const data of [
      {},
      { name: null },
      { name: '   ' },
      { name: 'x'.repeat(151) },
      { email: 'inválido' },
      { name: 'Recusado', empresaId: b.companyId },
      { perfil: Role.Administrator },
      { senhaHash: 'recusado' },
      { deveAlterarSenha: false },
      { status: StatusUsuario.INATIVO },
    ])
      await update(data).expect(400);
    const { senhaHash, ...after } = await prisma.usuario.findUniqueOrThrow({
      where: { id: own.id },
    });
    expect(after).toMatchObject({
      nome: 'Depois',
      email: address,
      perfil: Role.Employee,
      empresaId: a.companyId,
      deveAlterarSenha: true,
      status: StatusUsuario.ATIVO,
      criadoEm: before.criadoEm,
    });
    expect(senhaHash === before.senhaHash).toBe(true);
    expect(after.atualizadoEm.getTime()).toBeGreaterThan(
      before.atualizadoEm.getTime(),
    );
    await http()
      .post('/api/auth/login')
      .send({ email: own.email, password: initialPassword })
      .expect(401);
    expect((await login(address)).session.mustChangePassword).toBe(true);
  });

  it('desativa e revoga todas as sessões; reativa sem restaurá-las ou mudar credenciais', async () => {
    const a = await register();
    const admin = await login(a.data.email);
    const own = await employee(admin, 'Mantido no histórico');
    const oldSessions = [await login(own.email), await login(own.email)];
    const path = `/api/employees/${own.id}/status`;
    const patchStatus = (status: string) =>
      http()
        .patch(path)
        .set('Authorization', bearer(admin.accessToken))
        .send({ status });
    await patchStatus('desconhecido').expect(400);
    const before = await prisma.usuario.findUniqueOrThrow({
      where: { id: own.id },
    });
    await patchStatus(StatusUsuario.INATIVO).expect(204);
    await patchStatus(StatusUsuario.INATIVO).expect(204);
    expect(await prisma.sessao.count({ where: { usuarioId: own.id } })).toBe(0);
    for (const prior of oldSessions) {
      await session(bearer(prior.accessToken)).expect(401);
      await session(refresh(prior.refreshToken)).expect(401);
    }
    await http()
      .post('/api/auth/login')
      .send({ email: own.email, password: initialPassword })
      .expect(401);
    expect(
      await prisma.usuario.findUnique({
        where: { id: own.id },
        select: { status: true, nome: true, empresaId: true },
      }),
    ).toEqual({
      status: StatusUsuario.INATIVO,
      nome: before.nome,
      empresaId: a.companyId,
    });
    const inactive = await employees(admin.accessToken)
      .query({ status: 'inactive' })
      .expect(200);
    expect(inactive.body).toMatchObject({
      counts: { total: 1, active: 0, inactive: 1 },
      employees: [
        { id: own.id, actions: { activate: true, deactivate: false } },
      ],
    });

    await patchStatus(StatusUsuario.ATIVO).expect(204);
    expect(await prisma.sessao.count({ where: { usuarioId: own.id } })).toBe(0);
    for (const prior of oldSessions) {
      await session(bearer(prior.accessToken)).expect(401);
      await session(refresh(prior.refreshToken)).expect(401);
    }
    const { senhaHash, ...after } = await prisma.usuario.findUniqueOrThrow({
      where: { id: own.id },
    });
    expect(after).toMatchObject({
      status: StatusUsuario.ATIVO,
      nome: before.nome,
      email: before.email,
      empresaId: before.empresaId,
      perfil: before.perfil,
      criadoEm: before.criadoEm,
      deveAlterarSenha: true,
    });
    expect(senhaHash === before.senhaHash).toBe(true);
    const renewedLogin = await login(own.email);
    expect(renewedLogin.session.mustChangePassword).toBe(true);
    await patchStatus(StatusUsuario.ATIVO).expect(204);
    await session(bearer(renewedLogin.accessToken)).expect(200);
  });
});
