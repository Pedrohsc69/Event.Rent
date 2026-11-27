import 'dotenv/config';
import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { Role } from '../src/common/types/auth-context';
import { configureApp } from '../src/configure-app';
import { StatusCliente, TipoCliente } from '../src/generated/prisma/enums';
import { hashPassword } from '../src/modules/identity/password';
import { PrismaService } from '../src/prisma/prisma.service';

const suite =
  process.env.EVENTRENT_IDENTITY_DB_TEST === '1' ? describe : describe.skip;
const password = 'senha-ficticia-clientes';
const cpf = '52998224725';
const cnpj = '12ABC34501DE35';
const auth = (token: string) => `Bearer ${token}`;

function numberedCpf(number: number) {
  const base = String(318713700 + number);
  const digit = (digits: string) => {
    const sum = [...digits].reduce(
      (total, value, index) =>
        total + Number(value) * (digits.length + 1 - index),
      0,
    );
    const remainder = (sum * 10) % 11;
    return remainder === 10 ? 0 : remainder;
  };
  const first = base + digit(base);
  return first + digit(first);
}

suite('Clientes HTTP com PostgreSQL real', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let tenantA: string;
  let tenantB: string;
  let administrator: string;
  let employee: string;
  let otherAdmin: string;
  let otherEmployee: string;
  let pendingPassword: string;
  const http = () => request(app.getHttpServer());
  const create = (token = administrator) =>
    http().post('/api/clients').set('Authorization', auth(token));
  const list = (token = administrator) =>
    http().get('/api/clients').set('Authorization', auth(token));
  const detail = (id: string, token = administrator) =>
    http().get(`/api/clients/${id}`).set('Authorization', auth(token));
  const edit = (id: string, token = administrator) =>
    http().patch(`/api/clients/${id}`).set('Authorization', auth(token));
  const status = (id: string, token = administrator) =>
    http().patch(`/api/clients/${id}/status`).set('Authorization', auth(token));

  async function add(input: object, token = administrator) {
    const { body } = await create(token).send(input).expect(201);
    return (body as { id: string }).id;
  }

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
    const company = () =>
      prisma.empresa.create({
        data: {
          nome: 'Empresa de teste de clientes',
          cnpj: randomBytes(7).toString('hex').toUpperCase(),
        },
        select: { id: true },
      });
    tenantA = (await company()).id;
    tenantB = (await company()).id;
    const senhaHash = await hashPassword(password);
    async function signIn(
      empresaId: string,
      perfil: Role,
      deveAlterarSenha = false,
    ) {
      const email = `${randomUUID()}@example.com`;
      await prisma.usuario.create({
        data: {
          empresaId,
          perfil,
          nome: 'Pessoa de teste',
          email,
          senhaHash,
          deveAlterarSenha,
        },
        select: { id: true },
      });
      const { body } = await http()
        .post('/api/auth/login')
        .send({ email, password })
        .expect(200);
      return (body as { accessToken: string }).accessToken;
    }
    administrator = await signIn(tenantA, Role.Administrator);
    employee = await signIn(tenantA, Role.Employee);
    otherAdmin = await signIn(tenantB, Role.Administrator);
    otherEmployee = await signIn(tenantB, Role.Employee);
    pendingPassword = await signIn(tenantA, Role.Employee, true);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('exige sessão e bloqueia a troca pendente de senha', async () => {
    await http().get('/api/clients').expect(401);
    await create('sessao-invalida').send({}).expect(401);
    await list(pendingPassword).expect(403, {
      statusCode: 403,
      message: 'password-change-required',
    });
    await status(randomUUID(), pendingPassword)
      .send({ status: 'INATIVO' })
      .expect(403);
  });

  it('valida documentos e persistência, com unicidade documental por empresa', async () => {
    const person = {
      kind: 'individual',
      name: 'Pessoa Física',
      document: '529.982.247-25',
    };
    const id = await add(person);
    const company = await add(
      {
        kind: 'company',
        name: 'Pessoa Jurídica',
        document: '12.abc.345/01de-35',
        email: 'contato@example.com',
        phone: '(11) 4000-1234',
      },
      employee,
    );
    expect(
      await prisma.cliente.findUnique({
        where: { id },
        select: {
          empresaId: true,
          documento: true,
          email: true,
          telefone: true,
          cidade: true,
        },
      }),
    ).toEqual({
      empresaId: tenantA,
      documento: cpf,
      email: null,
      telefone: null,
      cidade: null,
    });
    expect(
      await prisma.cliente.findUnique({
        where: { id: company },
        select: { documento: true, tipo: true },
      }),
    ).toEqual({ documento: cnpj, tipo: TipoCliente.PESSOA_JURIDICA });
    await create(employee)
      .send({ ...person, document: cpf })
      .expect(409, {
        statusCode: 409,
        message: 'document-conflict',
      });
    const foreign = await add(person, otherEmployee);
    expect(
      await prisma.cliente.findUnique({
        where: { id: foreign },
        select: { empresaId: true },
      }),
    ).toEqual({ empresaId: tenantB });
    for (const input of [
      { ...person, document: '52998224726' },
      { ...person, document: '11111111111' },
      { ...person, kind: 'company' },
      { ...person, kind: 'company', document: '12ABC34501DE36' },
      { ...person, name: '   ' },
      { ...person, kind: undefined },
      { ...person, document: undefined },
      { ...person, email: 'invalido' },
      { ...person, empresaId: tenantB },
      { ...person, id: randomUUID() },
    ])
      await create().send(input).expect(400);

    const concurrent = { ...person, document: numberedCpf(50) };
    const outcomes = await Promise.all([
      create().send(concurrent),
      create(employee).send(concurrent),
    ]);
    expect(outcomes.map((response) => response.status).sort()).toEqual([
      201, 409,
    ]);
  });

  it('busca, filtra e ordena com paginação de base 1 e indicadores da empresa', async () => {
    for (let index = 1; index <= 8; index++) {
      await add({
        kind: 'individual',
        name: `Ordem ${index}`,
        document: numberedCpf(index),
      });
    }
    const first = await list(employee)
      .query({ search: 'ordem', nameOrder: 'asc', page: 1, pageSize: 7 })
      .expect(200);
    expect(
      first.body.clients.map((client: { name: string }) => client.name),
    ).toEqual([
      'Ordem 1',
      'Ordem 2',
      'Ordem 3',
      'Ordem 4',
      'Ordem 5',
      'Ordem 6',
      'Ordem 7',
    ]);
    expect(first.body.filteredTotal).toBe(8);
    expect(first.body.counts.total).toBe(
      await prisma.cliente.count({ where: { empresaId: tenantA } }),
    );
    const last = await list()
      .query({ search: 'ordem', nameOrder: 'asc', page: 2, pageSize: 7 })
      .expect(200);
    expect(last.body.clients).toMatchObject([{ name: 'Ordem 8' }]);
    const descending = await list()
      .query({ search: 'ordem', nameOrder: 'desc' })
      .expect(200);
    expect(descending.body.clients[0].name).toBe('Ordem 8');
    const formatted = numberedCpf(2).replace(
      /^(\d{3})(\d{3})(\d{3})(\d{2})$/,
      '$1.$2.$3-$4',
    );
    const searched = await list()
      .query({ search: formatted, status: 'active' })
      .expect(200);
    expect(searched.body.filteredTotal).toBe(1);
    expect(searched.body.clients[0].name).toBe('Ordem 2');
    const foreign = await list(otherAdmin)
      .query({ search: 'ordem' })
      .expect(200);
    expect(foreign.body.filteredTotal).toBe(0);
    for (const query of [
      { page: 0 },
      { pageSize: 100 },
      { empresaId: tenantB },
    ]) {
      await list().query(query).expect(400);
    }
  });

  it('isola detalhes e alterações e valida edição parcial ou troca do par tipo/documento', async () => {
    const document = numberedCpf(80);
    const id = await add({
      kind: 'individual',
      name: 'Antes',
      document,
      email: 'contato@example.com',
    });
    const duplicate = numberedCpf(81);
    await add({ kind: 'individual', name: 'Duplicado', document: duplicate });
    for (const token of [administrator, employee]) {
      const response = await detail(id, token)
        .expect(200)
        .expect('Cache-Control', 'no-store');
      expect(response.body).toEqual({
        status: 'ready',
        client: {
          id,
          name: 'Antes',
          documentLabel: document,
          email: 'contato@example.com',
          kind: 'individual',
          status: 'active',
          actions: {
            view: true,
            edit: true,
            activate: false,
            deactivate: true,
          },
        },
        editableFields: {
          name: 'Antes',
          document,
          email: 'contato@example.com',
          phone: '',
        },
      });
    }
    const missing = randomUUID();
    const absent = await detail(missing).expect(404);
    await edit(missing).send({ name: 'Não existe' }).expect(404, absent.body);
    for (const token of [otherAdmin, otherEmployee]) {
      await detail(id, token).expect(404, absent.body);
      await edit(id, token)
        .send({ name: 'Não autorizado' })
        .expect(404, absent.body);
      await status(id, token)
        .send({ status: 'INATIVO' })
        .expect(404, absent.body);
    }
    await edit(id, employee)
      .send({ name: '  Depois  ', email: '' })
      .expect(204);
    await edit(id).send({ document: duplicate }).expect(409);
    await edit(id).send({ kind: 'company' }).expect(400);
    await edit(id).send({ empresaId: tenantB }).expect(400);
    await edit(id).send({ id: missing }).expect(400);
    await edit(id).send({ status: 'INATIVO' }).expect(400);
    await edit(id)
      .send({ kind: 'company', document: '11.222.333/0001-81' })
      .expect(204);
    expect(
      await prisma.cliente.findUnique({
        where: { id },
        select: {
          empresaId: true,
          nome: true,
          documento: true,
          tipo: true,
          email: true,
          status: true,
        },
      }),
    ).toEqual({
      empresaId: tenantA,
      nome: 'Depois',
      documento: '11222333000181',
      tipo: TipoCliente.PESSOA_JURIDICA,
      email: null,
      status: StatusCliente.ATIVO,
    });
  });

  it('desativa e reativa sem apagar os dados nem liberar a unicidade', async () => {
    const input = {
      kind: 'individual',
      name: 'Histórico preservado',
      document: numberedCpf(99),
      phone: '11 4000-1234',
    };
    const id = await add(input, employee);
    const before = await prisma.cliente.findUniqueOrThrow({ where: { id } });
    await status(id, employee).send({ status: 'INATIVO' }).expect(204);
    const inactive = await list()
      .query({ status: 'inactive', search: input.name })
      .expect(200);
    expect(inactive.body.filteredTotal).toBe(1);
    expect(inactive.body.counts.inactive).toBeGreaterThanOrEqual(1);
    expect(inactive.body.clients).toMatchObject([
      {
        id,
        status: 'inactive',
        actions: { activate: true, deactivate: false },
      },
    ]);
    const active = await list()
      .query({ status: 'active', search: input.name })
      .expect(200);
    expect(active.body.filteredTotal).toBe(0);
    await create().send(input).expect(409);
    await status(id).send({ status: 'ATIVO' }).expect(204);
    const after = await prisma.cliente.findUniqueOrThrow({ where: { id } });
    expect(after).toEqual({ ...before, atualizadoEm: after.atualizadoEm });
    expect(after.atualizadoEm.getTime()).toBeGreaterThan(
      before.atualizadoEm.getTime(),
    );
  });
});
