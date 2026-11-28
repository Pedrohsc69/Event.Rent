import 'dotenv/config';
import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { Role, type AuthContext } from '../src/common/types/auth-context';
import { configureApp } from '../src/configure-app';
import { hashPassword } from '../src/modules/identity/password';
import { KitsService } from '../src/modules/kits/kits.service';
import { PrismaService } from '../src/prisma/prisma.service';

const suite =
  process.env.EVENTRENT_IDENTITY_DB_TEST === '1' ? describe : describe.skip;
const password = 'senha-ficticia-kits-eventos';
const eventInput = {
  name: 'Evento de teste',
  location: 'Auditório Central',
  description: 'Descrição',
  startAt: '2026-12-12T18:00:00-03:00',
  endAt: '2026-12-13T02:00:00-03:00',
};
const kitInput = (ids: string[], quantity = 5) => ({
  name: 'Kit de teste',
  description: 'Composição cadastrada',
  dailyRateCents: 50000,
  items: ids.map((equipmentId) => ({ equipmentId, quantity })),
});

suite('Kits e Eventos no PostgreSQL real', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let admin: { actor: AuthContext; token: string };
  let employee: typeof admin;
  let foreign: typeof admin;
  let pending: typeof admin;
  let category: string;
  let foreignCategory: string;
  let customerId: string;
  let foreignCustomerId: string;
  const http = () => request(app.getHttpServer());
  const bearer = (token: string) => `Bearer ${token}`;
  const get = (path: string, token = admin.token) =>
    http().get(`/api/${path}`).set('Authorization', bearer(token));
  const post = (path: string, token = admin.token) =>
    http().post(`/api/${path}`).set('Authorization', bearer(token));
  const patch = (path: string, token = admin.token) =>
    http().patch(`/api/${path}`).set('Authorization', bearer(token));
  const status = (path: string, value: string, token = admin.token) =>
    patch(`${path}/status`, token).send({ status: value });
  async function equipment(owner = admin) {
    const { body } = await post('equipment', owner.token)
      .send({
        name: 'Equipamento de teste',
        characteristics: 'Descrição',
        categoryId: owner === foreign ? foreignCategory : category,
        initialQuantity: 3,
        dailyRateCents: 12050,
      })
      .expect(201);
    return (body as { id: string }).id;
  }
  async function kit(
    ids: string[],
    token = admin.token,
    name = 'Kit de teste',
  ) {
    const { body } = await post('kits', token)
      .send({ ...kitInput(ids), name })
      .expect(201);
    return (body as { id: string }).id;
  }
  async function event(token = admin.token, name = eventInput.name) {
    const { body } = await post('events', token)
      .send({
        ...eventInput,
        name,
        clientId: token === foreign.token ? foreignCustomerId : customerId,
      })
      .expect(201);
    return (body as { id: string }).id;
  }
  async function composition(id: string) {
    return prisma.itemKit.findMany({
      where: { empresaId: admin.actor.companyId, kitId: id },
      orderBy: { equipamentoId: 'asc' },
    });
  }

  async function customer(name: string, companyId = admin.actor.companyId) {
    const row = await prisma.cliente.create({
      data: {
        empresaId: companyId,
        tipo: 'PESSOA_FISICA',
        nome: name,
        documento: randomBytes(5).toString('hex'),
      },
      select: { id: true },
    });
    return row.id;
  }

  beforeAll(async () => {
    if (
      !/^\/eventrent_identity_test_[a-z0-9_]+$/.test(
        new URL(process.env.DATABASE_URL ?? '').pathname,
      )
    ) {
      throw new Error('Use um banco descartável.');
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
          nome: 'Empresa de testes',
          cnpj: randomBytes(7).toString('hex'),
        },
        select: { id: true },
      });
    const a = await company();
    const b = await company();
    const senhaHash = await hashPassword(password);
    async function signIn(
      companyId: string,
      role: Role,
      deveAlterarSenha = false,
    ) {
      const email = `${randomUUID()}@example.com`;
      const { id } = await prisma.usuario.create({
        data: {
          nome: 'Pessoa de teste',
          empresaId: companyId,
          perfil: role,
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
      return {
        actor: { companyId, userId: id, role },
        token: (body as { accessToken: string }).accessToken,
      };
    }
    admin = await signIn(a.id, Role.Administrator);
    employee = await signIn(a.id, Role.Employee);
    foreign = await signIn(b.id, Role.Administrator);
    pending = await signIn(a.id, Role.Employee, true);
    customerId = await customer('Cliente dos eventos');
    foreignCustomerId = await customer('Cliente externo', b.id);
    category = (
      await post('categories').send({ name: 'Categoria própria' }).expect(201)
    ).body.id as string;
    foreignCategory = (
      await post('categories', foreign.token)
        .send({ name: 'Categoria externa' })
        .expect(201)
    ).body.id as string;
  });
  afterAll(async () => {
    await app?.close();
  });

  it('persiste preço próprio e composição acima do saldo sem alterar o estoque mesmo ao editar', async () => {
    const a = await equipment();
    const b = await equipment();
    const c = await equipment();
    const one = await kit([a], employee.token);
    const id = await kit([a, b]);
    const detail = await get(`kits/${id}`, employee.token).expect(200);
    expect(detail.body.record).toMatchObject({
      dailyRateCents: 50000,
      status: 'active',
    });
    expect(detail.body.composition).toHaveLength(2);
    expect(detail.body.composition).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          equipmentId: a,
          quantity: 5,
          quantityTotal: 3,
          dailyRateCents: 12050,
        }),
      ]),
    );
    const kept = (await composition(id)).find(
      (item) => item.equipamentoId === a,
    );
    await patch(`kits/${id}`, employee.token)
      .send({
        name: 'Editado',
        description: null,
        items: [
          { equipmentId: a, quantity: 7 },
          { equipmentId: c, quantity: 1 },
        ],
      })
      .expect(204);
    const updated = await composition(id);
    expect(updated.map((item) => item.equipamentoId).sort()).toEqual(
      [a, c].sort(),
    );
    expect(updated.find((item) => item.equipamentoId === a)).toMatchObject({
      id: kept?.id,
      quantidade: 7,
    });
    await patch(`equipment/${a}`).send({ dailyRateCents: 20400 }).expect(204);
    const after = await get(`kits/${id}`).expect(200);
    expect(after.body.record).toMatchObject({
      name: 'Editado',
      dailyRateCents: 50000,
    });
    const owned = await prisma.equipamento.findMany({
      where: { id: { in: [a, b, c] } },
      select: {
        quantidadeTotal: true,
        _count: { select: { movimentacoes: true } },
      },
    });
    expect(
      owned.every(
        (row) => row.quantidadeTotal === 3 && row._count.movimentacoes === 1,
      ),
    ).toBe(true);
    await post(`equipment/${a}/stock-movements`)
      .send({ type: 'BAIXA', quantity: 2, reason: 'Teste' })
      .expect(201);
    const reduced = await get(`kits/${one}`).expect(200);
    expect(reduced.body.composition[0]).toMatchObject({
      quantity: 5,
      quantityTotal: 1,
    });
    expect(reduced.body.record.status).toBe('active');
  });

  it('valida valores, composição, equipamentos e vinculação em ambas as camadas', async () => {
    const id = await equipment();
    const base = kitInput([id]);
    for (const payload of [
      { items: [] },
      { items: undefined },
      {
        items: [
          base.items[0],
          { ...base.items[0], equipmentId: id.toUpperCase() },
        ],
      },
      ...[0, -1, 1.2, 2147483648].map((quantity) => ({
        items: [{ equipmentId: id, quantity }],
      })),
      { items: [null] },
      { dailyRateCents: -1 },
      { dailyRateCents: 1.2 },
      { dailyRateCents: 1000000000000 },
      { dailyRateCents: '123' },
      { dailyRateCents: undefined },
      { empresaId: foreign.actor.companyId },
    ])
      await post('kits')
        .send({ ...base, ...payload })
        .expect(400);
    await post('kits')
      .send(kitInput([randomUUID()]))
      .expect(404);
    const external = await equipment(foreign);
    await post('kits')
      .send(kitInput([external]))
      .expect(404);
    const kitId = await kit([id]);
    await patch(`kits/${kitId}`).send({ items: [] }).expect(400);
    await status(`kits/${kitId}`, 'INATIVO').expect(204);
    await status(`equipment/${id}`, 'INATIVO').expect(204);
    await post('kits').send(base).expect(409);
    const check = {
      code: 'P2010',
      meta: { driverAdapterError: { cause: { originalCode: '23514' } } },
    };
    await expect(
      prisma.$executeRaw`UPDATE kits SET valor_diaria=-1 WHERE id=${kitId}::uuid`,
    ).rejects.toMatchObject(check);
    await expect(
      prisma.$executeRaw`UPDATE kits SET valor_diaria='NaN'::numeric WHERE id=${kitId}::uuid`,
    ).rejects.toMatchObject(check);
    await expect(
      prisma.$executeRaw`UPDATE itens_kit SET quantidade=0 WHERE kit_id=${kitId}::uuid`,
    ).rejects.toMatchObject(check);
    const item = {
      empresaId: admin.actor.companyId,
      kitId,
      equipamentoId: id,
      quantidade: 1,
    };
    await expect(prisma.itemKit.create({ data: item })).rejects.toMatchObject({
      code: 'P2002',
    });
    await expect(
      prisma.itemKit.create({ data: { ...item, equipamentoId: external } }),
    ).rejects.toMatchObject({ code: 'P2003' });
    await expect(
      prisma.itemKit.create({
        data: {
          ...item,
          empresaId: foreign.actor.companyId,
          equipamentoId: external,
        },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
  });

  it('protege os kits ativos, preserva componentes inativos históricos e revalida na reativação', async () => {
    const a = await equipment();
    const b = await equipment();
    const c = await equipment();
    const first = await kit([a, b]);
    const second = await kit([a]);
    await status(`equipment/${a}`, 'INATIVO').expect(409, {
      statusCode: 409,
      message: 'equipment-in-active-kit',
    });
    await status(`kits/${second}`, 'INATIVO', employee.token).expect(204);
    await status(`equipment/${a}`, 'INATIVO').expect(409);
    await patch(`kits/${first}`)
      .send({ items: kitInput([b]).items })
      .expect(204);
    await status(`equipment/${a}`, 'INATIVO').expect(204);
    await status(`equipment/${c}`, 'INATIVO').expect(204);
    const historic = await get(`kits/${second}`).expect(200);
    expect(historic.body.composition[0]).toMatchObject({
      equipmentId: a,
      active: false,
    });
    await status(`kits/${second}`, 'ATIVO').expect(409);
    await patch(`kits/${second}`)
      .send({ items: kitInput([a, c]).items })
      .expect(409);
    await patch(`kits/${second}`)
      .send({ items: kitInput([a, b]).items })
      .expect(204);
    await patch(`kits/${second}`)
      .send({ items: kitInput([b]).items })
      .expect(204);
    await status(`kits/${second}`, 'ATIVO', employee.token).expect(204);
    await status(`equipment/${a}`, 'ATIVO').expect(204);
    expect(
      await prisma.equipamento.findUnique({
        where: { id: b },
        select: { status: true },
      }),
    ).toEqual({ status: 'ATIVO' });
    const options = await get('kits/equipment-options', employee.token).expect(
      200,
    );
    expect(
      options.body.equipment.some((row: { id: string }) => row.id === c),
    ).toBe(false);
  });

  it('serializa disputa com desativação em cadastro, edição e reativação de kit', async () => {
    const original = await equipment();
    const a = await equipment();
    const b = await equipment();
    const c = await equipment();
    const editing = await kit([original]);
    const reactivating = await kit([c]);
    await status(`kits/${reactivating}`, 'INATIVO').expect(204);
    const races = [
      [status(`equipment/${a}`, 'INATIVO'), post('kits').send(kitInput([a]))],
      [
        status(`equipment/${b}`, 'INATIVO'),
        patch(`kits/${editing}`).send({ items: kitInput([original, b]).items }),
      ],
      [
        status(`equipment/${c}`, 'INATIVO'),
        status(`kits/${reactivating}`, 'ATIVO'),
      ],
    ];
    for (const race of races) {
      const results = await Promise.all(race);
      expect(results.filter((row) => row.status === 409)).toHaveLength(1);
      expect(results.filter((row) => row.ok)).toHaveLength(1);
    }
    expect(
      await prisma.itemKit.count({
        where: {
          empresaId: admin.actor.companyId,
          kit: { status: 'ATIVO' },
          equipamento: { status: 'INATIVO' },
        },
      }),
    ).toBe(0);
  });

  it('edita composições concorrentes como conjuntos completos e faz rollback de componentes inválidos', async () => {
    const a = await equipment();
    const b = await equipment();
    const c = await equipment();
    const id = await kit([b]);
    const before = (await composition(id))[0];
    await Promise.all([
      patch(`kits/${id}`)
        .send({ items: kitInput([a, b]).items })
        .expect(204),
      patch(`kits/${id}`, employee.token)
        .send({ items: kitInput([b, c]).items })
        .expect(204),
    ]);
    const current = await composition(id);
    expect([[a, b].sort().join(','), [b, c].sort().join(',')]).toContain(
      current.map((row) => row.equipamentoId).join(','),
    );
    expect(current.find((row) => row.equipamentoId === b)?.id).toBe(before.id);
    const service = app.get(KitsService);
    const invalid = { ...kitInput([a], 0), name: 'Kit de rollback' };
    const invalidQuantity = { code: 'P2039' };
    await expect(service.create(admin.actor, invalid)).rejects.toMatchObject(
      invalidQuantity,
    );
    expect(
      await prisma.kit.count({
        where: { empresaId: admin.actor.companyId, nome: invalid.name },
      }),
    ).toBe(0);
    await expect(
      service.update(admin.actor, id, invalid),
    ).rejects.toMatchObject(invalidQuantity);
    expect(await composition(id)).toEqual(current);
    expect((await prisma.kit.findUniqueOrThrow({ where: { id } })).nome).toBe(
      'Kit de teste',
    );
  });

  it('coordena reativação concorrente com a remoção de um componente inativo', async () => {
    const retained = await equipment();
    const removed = await equipment();
    const id = await kit([retained, removed]);
    await status(`kits/${id}`, 'INATIVO').expect(204);
    await status(`equipment/${removed}`, 'INATIVO').expect(204);

    const [activation] = await Promise.all([
      status(`kits/${id}`, 'ATIVO'),
      patch(`kits/${id}`, employee.token)
        .send({ items: kitInput([retained]).items })
        .expect(204),
    ]);
    expect([204, 409]).toContain(activation.status);
    expect((await composition(id)).map((item) => item.equipamentoId)).toEqual([
      retained,
    ]);
    const result = await get(`kits/${id}`).expect(200);
    expect(result.body.record.status).toBe(
      activation.status === 204 ? 'active' : 'inactive',
    );
    await status(`kits/${id}`, 'ATIVO').expect(204);
  });

  it('preserva instantes de eventos de múltiplas horas, dias e edições parciais', async () => {
    const id = await event(employee.token);
    const detail = await get(`events/${id}`).expect(200);
    expect(detail.body.event).toMatchObject({
      startAt: '2026-12-12T21:00:00.000Z',
      endAt: '2026-12-13T05:00:00.000Z',
      location: eventInput.location,
    });
    await post('events')
      .send({
        ...eventInput,
        clientId: customerId,
        startAt: '2026-12-12T21:00:00Z',
        endAt: '2026-12-15T05:00:00Z',
      })
      .expect(201);
    for (const invalid of [
      { startAt: '2026-02-31T18:00:00Z' },
      { startAt: '2026-12-12T18:00:00' },
      { startAt: '2026-12-12T25:00:00Z' },
      { startAt: '2026-12-12' },
      { startAt: undefined },
      { endAt: undefined },
      { endAt: '2026-12-12T21:00:00Z' },
      { endAt: '2026-12-12T20:00:00Z' },
      { empresaId: foreign.actor.companyId },
    ])
      await post('events')
        .send({ ...eventInput, clientId: customerId, ...invalid })
        .expect(400);
    await patch(`events/${id}`, employee.token)
      .send({ startAt: '2026-12-14T21:00:00Z' })
      .expect(400);
    await patch(`events/${id}`)
      .send({
        endAt: '2026-12-15T05:00:00Z',
        name: 'Evento editado',
        location: null,
      })
      .expect(204);
    await status(`events/${id}`, 'INATIVO', employee.token).expect(204);
    const inactive = await get('events')
      .query({ status: 'inactive', search: 'editado' })
      .expect(200);
    expect(inactive.body.events).toMatchObject([{ id, status: 'inactive' }]);
    await status(`events/${id}`, 'ATIVO').expect(204);
    const saved = await prisma.evento.findUniqueOrThrow({ where: { id } });
    expect(saved).toMatchObject({
      status: 'ATIVO',
      local: null,
      dataFim: new Date('2026-12-15T05:00:00Z'),
    });
    await expect(
      prisma.$executeRaw`UPDATE eventos SET data_fim=data_inicio WHERE id=${id}::uuid`,
    ).rejects.toMatchObject({
      code: 'P2010',
      meta: { driverAdapterError: { cause: { originalCode: '23514' } } },
    });
  });

  it('vincula eventos a clientes ativos e retorna apenas opções autorizadas', async () => {
    const other = await customer('Outro cliente');
    const first = await event(admin.token, 'Evento dos dois perfis');
    const second = await event(employee.token);
    const inactive = await event();
    await status(`events/${inactive}`, 'INATIVO').expect(204);
    await post('events')
      .send({ ...eventInput, clientId: other })
      .expect(201);
    await event(foreign.token);
    await post('events').send(eventInput).expect(400);
    await post('events')
      .send({ ...eventInput, clientId: 'inválido' })
      .expect(400);
    const missing = await post('events')
      .send({ ...eventInput, clientId: randomUUID() })
      .expect(404);
    await post('events')
      .send({ ...eventInput, clientId: foreignCustomerId })
      .expect(404, missing.body);
    await get('events/options')
      .query({ clientId: foreignCustomerId })
      .expect(404);
    await get('events/options').query({ clientId: 'inválido' }).expect(400);
    const options = await get('events/options', employee.token)
      .query({ clientId: customerId })
      .expect(200);
    const returned = options.body.events as { id: string; clientId: string }[];
    expect(returned.map(({ id }) => id)).toEqual(
      expect.arrayContaining([first, second]),
    );
    expect(returned.some(({ id }) => id === inactive)).toBe(false);
    expect(returned.every(({ clientId }) => clientId === customerId)).toBe(
      true,
    );
    await patch(`events/${first}`).send({ clientId: other }).expect(400);
    const detail = await get(`events/${first}`).expect(200);
    expect(detail.body.event.client).toEqual({
      id: customerId,
      name: 'Cliente dos eventos',
    });
    await expect(
      prisma.$executeRaw`UPDATE eventos SET cliente_id=${foreignCustomerId}::uuid WHERE id=${first}::uuid`,
    ).rejects.toMatchObject({
      code: 'P2010',
      meta: { driverAdapterError: { cause: { originalCode: '23503' } } },
    });

    const deactivated = await customer('Cliente a desativar');
    const historical = (
      await post('events')
        .send({ ...eventInput, clientId: deactivated })
        .expect(201)
    ).body.id as string;
    await status(`clients/${deactivated}`, 'INATIVO').expect(204);
    await post('events')
      .send({ ...eventInput, clientId: deactivated })
      .expect(409);
    await get('events/options')
      .query({ clientId: deactivated })
      .expect(200, { status: 'ready', events: [] });
    const clientOptions = await get('clients/options', employee.token).expect(
      200,
    );
    expect(clientOptions.body.clients).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ id: deactivated })]),
    );
    expect(clientOptions.body.clients).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: foreignCustomerId }),
      ]),
    );
    const record = await get(`events/${historical}`).expect(200);
    expect(record.body.event).toMatchObject({
      status: 'active',
      client: { id: deactivated },
    });
    await patch(`events/${historical}`)
      .send({ name: 'Histórico editado' })
      .expect(204);
    await status(`events/${historical}`, 'INATIVO').expect(204);
    await status(`events/${historical}`, 'ATIVO').expect(204);
  });

  it('coordena cadastro com a desativação concorrente do cliente no PostgreSQL', async () => {
    const clientId = await customer('Cliente concorrente');
    const [creation, deactivation] = await Promise.all([
      post('events', employee.token).send({ ...eventInput, clientId }),
      status(`clients/${clientId}`, 'INATIVO'),
    ]);
    expect(deactivation.status).toBe(204);
    expect([201, 409]).toContain(creation.status);
    expect(await prisma.evento.count({ where: { clienteId: clientId } })).toBe(
      creation.status === 201 ? 1 : 0,
    );
    await post('events')
      .send({ ...eventInput, clientId })
      .expect(409);
  });

  it('pagina, filtra e isola ambos os domínios e preserva as permissões de Equipamentos', async () => {
    const ownEquipment = await equipment();
    const externalEquipment = await equipment(foreign);
    const ownKit = await kit(
      [ownEquipment],
      employee.token,
      'Página testes kit 0',
    );
    const ownEvent = await event(employee.token, 'Página testes evento 0');
    for (let i = 1; i <= 7; i++) {
      if (i <= 4)
        await kit([ownEquipment], admin.token, `Página testes kit ${i}`);
      await event(admin.token, `Página testes evento ${i}`);
    }
    await kit([externalEquipment], foreign.token, 'Página testes kit externo');
    await event(foreign.token, 'Página testes evento externo');
    const kits = await get('kits', employee.token)
      .query({ search: 'Página testes kit', page: 2 })
      .expect(200);
    expect(kits.body.filteredTotal).toBe(5);
    expect(kits.body.records).toHaveLength(1);
    const events = await get('events', employee.token)
      .query({ search: 'Auditório Central', page: 2 })
      .expect(200);
    expect(events.body.canCreate).toBe(true);
    expect(events.body.events).not.toHaveLength(0);
    const exactEvents = await get('events')
      .query({ search: 'Página testes evento', page: 2 })
      .expect(200);
    expect(exactEvents.body.filteredTotal).toBe(8);
    expect(exactEvents.body.events).toHaveLength(1);
    for (const route of [`kits/${ownKit}`, `events/${ownEvent}`]) {
      const missing = await get(
        route.replace(/[^/]+$/, randomUUID()),
        foreign.token,
      ).expect(404);
      await get(route, foreign.token).expect(404, missing.body);
      await patch(route, foreign.token)
        .send({ name: 'Invasivo' })
        .expect(404, missing.body);
      await status(route, 'INATIVO', foreign.token).expect(404, missing.body);
      await patch(route, employee.token)
        .send({ empresaId: foreign.actor.companyId })
        .expect(400);
    }
    await status(`equipment/${ownEquipment}`, 'INATIVO', employee.token).expect(
      409,
      {
        statusCode: 409,
        message: 'equipment-in-active-kit',
      },
    );
    await get('kits', 'sessao-invalida').expect(401);
    await get('events', pending.token).expect(403);
    await prisma.usuario.update({
      where: { id: employee.actor.userId },
      data: { status: 'INATIVO' },
    });
    await get('kits', employee.token).expect(401);
    await prisma.empresa.update({
      where: { id: foreign.actor.companyId },
      data: { status: 'INATIVA' },
    });
    await get('events', foreign.token).expect(401);
  });
});
