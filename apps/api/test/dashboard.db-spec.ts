import 'dotenv/config';
import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { isValidCnpj } from '../src/modules/identity/cnpj';
import { PrismaService } from '../src/prisma/prisma.service';

const suite =
  process.env.EVENTRENT_IDENTITY_DB_TEST === '1' ? describe : describe.skip;
const password = 'teste-sintetico-eventrent';
const email = () => randomUUID() + '@example.com';
const time = (offset: number) =>
  new Date(Date.now() + offset * 60_000).toISOString();
const getCnpj = () => {
  const prefix =
    'A' + randomBytes(6).toString('hex').slice(0, 11).toUpperCase();
  const suffix = Array.from({ length: 100 }, (_, i) =>
    String(i).padStart(2, '0'),
  ).find((digits) => isValidCnpj(prefix + digits));
  if (!suffix) throw new Error('CNPJ sintético inválido');
  return prefix + suffix;
};

suite('Dashboard e fluxo integrado de locação no PostgreSQL', () => {
  let app: INestApplication;
  let db: PrismaService;
  const api = (
    method: 'get' | 'post' | 'patch',
    path: string,
    token?: string,
  ) => {
    const call = request(app.getHttpServer())[method]('/api/' + path);
    return token ? call.set('Authorization', 'Bearer ' + token) : call;
  };
  async function login(address: string, secret = password) {
    return (
      await api('post', 'auth/login')
        .send({ email: address, password: secret })
        .expect(200)
    ).body.accessToken as string;
  }
  async function register() {
    const address = email();
    const { body } = await api('post', 'auth/register')
      .send({
        companyName: 'Empresa sintética de homologação',
        cnpj: getCnpj(),
        administratorName: 'Admin de homologação',
        email: address,
        password,
      })
      .expect(201);
    return { companyId: body.companyId as string, token: await login(address) };
  }
  async function read(token: string, suffix = '') {
    return (
      await api('get', 'dashboard' + suffix, token)
        .expect(200)
        .expect('Cache-Control', 'no-store')
    ).body;
  }

  beforeAll(async () => {
    if (
      !/^\/eventrent_identity_test_[a-z0-9_]+$/.test(
        new URL(process.env.DATABASE_URL ?? '').pathname,
      )
    )
      throw new Error('Use um banco descartável para homologação.');
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication({ logger: false });
    configureApp(app, 'http://localhost:3000');
    await app.init();
    db = app.get(PrismaService);
  });
  afterAll(async () => {
    await app?.close();
  });

  it('consolida contratos, kits, risco e regularizações igualmente para os dois perfis', async () => {
    const admin = await register();
    const other = await register();
    const adminToken = admin.token;
    const staffEmail = email();
    const { body: employee } = await api('post', 'employees', adminToken)
      .send({
        email: staffEmail,
        name: 'Funcionário de teste',
        temporaryPassword: password,
      })
      .expect(201);
    const temporary = await login(staffEmail);
    await api('get', 'dashboard', temporary).expect(403);
    const newPassword = password + '-nova';
    await api('post', 'auth/change-password', temporary)
      .send({ currentPassword: password, newPassword })
      .expect(204);
    const staff = await login(staffEmail, newPassword);
    await api('post', 'employees', staff)
      .send({
        name: 'Cadastro vedado',
        email: email(),
        temporaryPassword: password,
      })
      .expect(403);
    await api('patch', 'employees/' + employee.id, staff)
      .send({ role: 'ADMINISTRADOR' })
      .expect(400);
    await api('patch', 'employees/' + employee.id + '/status', staff)
      .send({ status: 'ATIVO' })
      .expect(403);
    const getDashboard = () => read(adminToken);
    const post = (
      path: string,
      data: object,
      status = 201,
      token = adminToken,
    ) =>
      api('post', path, token)
        .send(data)
        .expect((response) => {
          if (response.status !== status)
            throw new Error(
              `${path}: esperado ${status}, recebido ${response.status} ${JSON.stringify(response.body)}`,
            );
        });
    const initial = await getDashboard();
    expect(initial).toMatchObject({
      counts: { clients: 0, equipment: 0, quotes: 0, reservations: 0 },
      stock: { registered: 0, available: 0 },
      upcomingRentals: [],
      reservationsCreated: [],
      moneyCents: {
        contracted: '0',
        actualMaintenance: null,
        estimatedMaintenance: null,
      },
    });
    await api('get', 'dashboard?month=2026-13', adminToken).expect(400);
    await api(
      'get',
      'dashboard?month=2026-10&month=2026-11',
      adminToken,
    ).expect(400);
    await api(
      'get',
      'dashboard?empresaId=' + other.companyId,
      adminToken,
    ).expect(400);
    const { body: client } = await post(
      'clients',
      {
        name: 'Cliente sintético',
        kind: 'individual',
        document: '52998224725',
      },
      201,
      staff,
    );
    const { body: category } = await post(
      'categories',
      { name: 'Som' },
      201,
      staff,
    );
    const { body: equipment } = await post(
      'equipment',
      {
        name: 'Caixa de som',
        characteristics: 'Modelo sintético',
        categoryId: category.id,
        dailyRateCents: 1234,
        initialQuantity: 7,
      },
      201,
      staff,
    );
    const move = (type: string, quantity: number) =>
      post(
        'equipment/' + equipment.id + '/stock-movements',
        {
          type,
          quantity,
          reason: 'Movimentação de homologação',
        },
        201,
        staff,
      );
    await move('ENTRADA', 2);
    await move('BAIXA', 1);
    await move('AJUSTE', 1);
    await move('AJUSTE', -1);
    const stockHistory = await db.movimentacaoEstoque.findMany({
      where: { equipamentoId: equipment.id },
    });
    expect(stockHistory).toHaveLength(5);
    expect(
      stockHistory.every((item) => item.registradoPorId === employee.id),
    ).toBe(true);
    const { body: kit } = await post('kits', {
      name: 'Par de caixas',
      dailyRateCents: 4133,
      items: [{ equipmentId: equipment.id, quantity: 2 }],
    });
    expect(await getDashboard()).toMatchObject({
      counts: { clients: 1, equipment: 1 },
      stock: { available: 8, registered: 8 },
    });
    async function prepareQuote(
      startAt: string,
      endAt: string,
      lines: object[],
    ) {
      const { body: event } = await post('events', {
        name: 'Evento sintético',
        clientId: client.id,
        startAt,
        endAt,
      });
      const { body: quote } = await post(
        'quotes',
        { clientId: client.id, eventId: event.id, startAt, endAt, lines },
        201,
        staff,
      );
      const quotePath = 'quotes/' + quote.id;
      const currentVersion = async () =>
        (await api('get', quotePath, staff).expect(200)).body.details.quote
          .version as string;
      await post(
        quotePath + '/send',
        { version: await currentVersion() },
        200,
        staff,
      );
      expect((await getDashboard()).counts.quotes).toBe(1);
      await post(
        quotePath + '/approve',
        { version: await currentVersion() },
        200,
        staff,
      );
      expect((await getDashboard()).counts.quotes).toBe(0);
      await api('get', quotePath + '/availability', staff).expect(200);
      return (await post(quotePath + '/convert-to-reservation', {}, 201, staff))
        .body.id as string;
    }
    const start = time(2),
      end = time(4);
    const first = await prepareQuote(start, end, [
      { equipmentId: equipment.id, quantity: 2 },
      { kitId: kit.id, quantity: 1 },
    ]);
    const future = await prepareQuote(time(10), time(30), [
      { equipmentId: equipment.id, quantity: 7 },
    ]);
    const cancelled = await prepareQuote(time(40), time(60), [
      { equipmentId: equipment.id, quantity: 1 },
    ]);
    await post('reservations/' + cancelled + '/cancel', {}, 204);
    const pre = await getDashboard();
    expect(pre).toMatchObject({
      reservationStatus: { CONFIRMADA: 2, CANCELADA: 1 },
      moneyCents: { contracted: '15239', operationsTotal: '15239' },
    });
    const items = await db.itemReserva.findMany({
      where: { reservaId: first, empresaId: admin.companyId },
    });
    await post(
      'deliveries',
      {
        reservationId: first,
        receivedBy: 'Destinatário sintético',
        effectiveAt: time(0),
        items: items.map((item) => ({
          itemId: item.id,
          quantity: item.quantidade,
        })),
      },
      201,
      staff,
    );
    expect(await getDashboard()).toMatchObject({
      stock: { external: 4, available: 4 },
      reservationStatus: { EM_ANDAMENTO: 1 },
    });
    await post(
      'returns',
      {
        reservationId: first,
        effectiveAt: time(0),
        items: [
          {
            equipmentId: equipment.id,
            returned: 3,
            damaged: 1,
            lost: 1,
            damageDescription: 'Avaria sintética',
            lossDescription: 'Perda sintética',
          },
        ],
      },
      201,
      staff,
    );
    const incidents = await db.ocorrencia.findMany({
      where: { reservaId: first, empresaId: admin.companyId },
    });
    const damaged = incidents.find((item) => item.tipo === 'AVARIA')!;
    const lost = incidents.find((item) => item.tipo === 'PERDA')!;
    const risks = await getDashboard();
    expect(risks).toMatchObject({
      stock: { external: 0, available: 6, damaged: 1, lost: 1 },
      pending: { pendingIncidents: 2, reservationsAtRisk: 1 },
      upcomingRentals: [{ id: future, atRisk: true }],
    });
    await api('patch', 'incidents/' + damaged.id, staff)
      .send({ estimatedCostCents: 901 })
      .expect(204);
    await post('incidents/' + damaged.id + '/charges', {
      description: 'Cobrança ativa',
      valueCents: 333,
    });
    const { body: cancelledCharge } = await post(
      'incidents/' + damaged.id + '/charges',
      { description: 'Cobrança cancelada', valueCents: 199 },
    );
    await post(
      'additional-charges/' + cancelledCharge.id + '/cancel',
      { reason: 'Cancelamento de teste' },
      403,
      staff,
    );
    await post(
      'additional-charges/' + cancelledCharge.id + '/cancel',
      { reason: 'Cancelamento de teste' },
      204,
    );
    const beforeTransfer = await getDashboard();
    const transfer = post(
      'maintenance',
      {
        equipmentId: equipment.id,
        incidentId: damaged.id,
        quantity: 1,
        description: 'Reparo de teste',
      },
      201,
      staff,
    ).then(({ body }) => body);
    const [maintenance, observed] = await Promise.all([
      transfer,
      getDashboard(),
    ]);
    expect(observed.stock.available).toBe(6);
    expect(observed.stock.damaged + observed.stock.maintenance).toBe(1);
    expect(observed.pending.ongoingMaintenance).toBe(
      observed.stock.maintenance,
    );
    expect(beforeTransfer.stock).toMatchObject({ damaged: 1, maintenance: 0 });
    expect(await getDashboard()).toMatchObject({
      stock: { available: 6, damaged: 0, maintenance: 1 },
      moneyCents: {
        contracted: '15239',
        activeCharges: '333',
        cancelledCharges: '199',
        operationsTotal: '15572',
        estimatedMaintenance: '901',
        actualMaintenance: null,
      },
    });
    await post(
      'maintenance/' + maintenance.id + '/complete',
      { recovered: 0, unrecoverable: 1, costCents: 0, effectiveAt: time(0) },
      200,
      staff,
    );
    expect(await getDashboard()).toMatchObject({
      stock: { available: 6, unrecoverable: 1, maintenance: 0 },
      moneyCents: { actualMaintenance: '0' },
    });
    const paths = ['maintenance/' + maintenance.id, 'incidents/' + lost.id];
    for (const path of paths) {
      await post(path + '/write-off', { quantity: 1, reason: ' ' }, 400, staff);
      await post(
        path + '/write-off',
        { quantity: 2, reason: 'Acima do limite' },
        409,
        staff,
      );
      await post(
        path + '/write-off',
        { quantity: 1, reason: 'Outra empresa' },
        404,
        other.token,
      );
      const { body: result } = await post(
        path + '/write-off',
        { quantity: 1, reason: 'Baixa de homologação' },
        201,
        staff,
      );
      const regularization = await db.regularizacaoOcorrencia.findUniqueOrThrow(
        {
          where: { id: result.id },
          include: { movimentacaoEstoque: true },
        },
      );
      expect(regularization).toMatchObject({
        empresaId: admin.companyId,
        registradoPorId: employee.id,
        quantidade: 1,
        movimentacaoEstoque: {
          registradoPorId: employee.id,
          criadoEm: regularization.dataRegularizacao,
        },
      });
      await api('get', path, adminToken).expect(200);
      await post(
        path + '/write-off',
        { quantity: 1, reason: 'Baixa duplicada' },
        409,
        staff,
      );
    }
    expect(await getDashboard()).toMatchObject({
      stock: { registered: 6, available: 6, unrecoverable: 0, lost: 0 },
      pending: { reservationsAtRisk: 1 },
    });
    await move('ENTRADA', 1);
    const final = await getDashboard();
    expect(final).toMatchObject({
      stock: { registered: 7, available: 7, unrecoverable: 0, lost: 0 },
      reservationStatus: {
        CONFIRMADA: 1,
        EM_ANDAMENTO: 0,
        FINALIZADA: 1,
        CANCELADA: 1,
      },
      pending: { reservationsAtRisk: 0 },
      upcomingRentals: [{ id: future, atRisk: false }],
    });
    expect(
      final.reservationsCreated.reduce(
        (sum: number, row: { count: number }) => sum + row.count,
        0,
      ),
    ).toBe(3);
    expect(await read(staff)).toEqual({
      ...final,
      referenceAt: expect.any(String),
    });
    const outside = await read(other.token);
    expect(outside).toMatchObject({
      counts: initial.counts,
      stock: initial.stock,
      moneyCents: initial.moneyCents,
      upcomingRentals: [],
    });
    const free = await api(
      'get',
      'equipment/' + equipment.id + '/stock-movements',
      staff,
    ).expect(200);
    expect(free.body.immediateAvailable).toBe(final.stock.available);

    await db.$executeRaw`
      INSERT INTO cobrancas_adicionais (empresa_id, ocorrencia_id, registrado_por_id, descricao, valor, status)
      SELECT ${admin.companyId}::uuid, ${damaged.id}::uuid, ${damaged.registradoPorId}::uuid,
        'Valor sintético para precisão', 9999999999.99, 'ATIVA'::status_cobranca
      FROM generate_series(1, 10000)
    `;
    expect((await getDashboard()).moneyCents).toMatchObject({
      activeCharges: '9999999999990333',
      operationsTotal: '10000000000005572',
    });
  }, 30000);

  it('usa limites mensais semiabertos no horário de São Paulo', async () => {
    const { token } = await register();
    const civil = await read(token, '?month=2018-11');
    expect(civil).toMatchObject({
      month: '2018-11',
      start: '2018-11-01T03:00:00.000Z',
      end: '2018-12-01T02:00:00.000Z',
    });
    const after = await read(token, '?month=2026-12');
    expect(after).toMatchObject({
      start: '2026-12-01T03:00:00.000Z',
      end: '2027-01-01T03:00:00.000Z',
      moneyCents: { contracted: '0' },
    });
  });
});
