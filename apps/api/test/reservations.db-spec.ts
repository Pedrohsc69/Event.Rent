import 'dotenv/config';
import { randomBytes, randomUUID } from 'node:crypto';
import { setTimeout } from 'node:timers/promises';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request, { type Response } from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { Prisma } from '../src/generated/prisma/client';
import { hashPassword } from '../src/modules/identity/password';
import { PrismaService } from '../src/prisma/prisma.service';

const suite =
  process.env.EVENTRENT_IDENTITY_DB_TEST === '1' ? describe : describe.skip;
const password = 'senha-ficticia-reservas';
type Account = { company: string; token: string; id: string };
type Fixture = Awaited<ReturnType<typeof makeFixture>>;

async function makeFixture(db: PrismaService, empresaId: string) {
  const nome = 'Teste ' + randomBytes(4).toString('hex');
  const [client, category] = await Promise.all([
    db.cliente.create({
      data: {
        empresaId,
        nome,
        tipo: 'PESSOA_FISICA',
        documento: randomBytes(5).toString('hex'),
      },
    }),
    db.categoria.create({ data: { empresaId, nome } }),
  ]);
  const equipment = (name: string) =>
    db.equipamento.create({
      data: {
        empresaId,
        categoriaId: category.id,
        nome: name + ' ' + nome,
        descricao: 'Descrição',
        quantidadeTotal: 10,
        valorDiaria: '100.00',
      },
    });
  const first = await equipment('Caixa');
  const second = await equipment('Microfone');
  const kit = await db.kit.create({
    data: { empresaId, nome: 'Kit ' + nome, valorDiaria: '200.00' },
  });
  await db.itemKit.create({
    data: { empresaId, kitId: kit.id, equipamentoId: first.id, quantidade: 2 },
  });
  return { client, first, second, kit, nome };
}

const base = Date.now() + 48 * 3600000;
const instant = (hours: number) => new Date(base + hours * 3600000);
type Line = {
  equipmentId?: string;
  kitId?: string;
  quantity: number;
  components?: { id: string; name: string; perKit: number }[];
};

suite('Reservas no PostgreSQL real', () => {
  let db: PrismaService;
  let app: INestApplication;
  let admin: Account;
  let employee: Account;
  let foreign: Account;
  let pending: Account;
  const http = () => request(app.getHttpServer());
  function api(
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    account = admin,
  ) {
    const agent = http();
    return agent[method]('/api/' + path).set(
      'Authorization',
      'Bearer ' + account.token,
    );
  }

  beforeAll(async () => {
    if (
      !/^\/eventrent_identity_test_[a-z0-9_]+$/.test(
        new URL(process.env.DATABASE_URL ?? '').pathname,
      )
    )
      throw new Error('Use um banco descartável.');
    const container = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = container.createNestApplication({ logger: false });
    configureApp(app, 'http://localhost:3000');
    await app.init();
    db = app.get(PrismaService);
    const company = () =>
      db.empresa.create({
        data: { nome: 'Empresa reserva', cnpj: randomBytes(7).toString('hex') },
      });
    const a = await company();
    const b = await company();
    const senhaHash = await hashPassword(password);
    async function account(
      company: string,
      perfil: 'ADMINISTRADOR' | 'FUNCIONARIO',
      deveAlterarSenha = false,
    ) {
      const email = randomUUID() + '@example.com';
      const { id } = await db.usuario.create({
        data: {
          empresaId: company,
          nome: 'Pessoa teste',
          email,
          senhaHash,
          perfil,
          deveAlterarSenha,
        },
      });
      const response = await http()
        .post('/api/auth/login')
        .send({ email, password })
        .expect(200);
      return { company, id, token: response.body.accessToken as string };
    }
    admin = await account(a.id, 'ADMINISTRADOR');
    employee = await account(a.id, 'FUNCIONARIO');
    foreign = await account(b.id, 'ADMINISTRADOR');
    pending = await account(a.id, 'FUNCIONARIO', true);
  });
  afterAll(async () => {
    await app?.close();
  });

  const fixture = (account = admin) => makeFixture(db, account.company);
  const line = (f: Fixture, quantity = 1) => ({
    equipmentId: f.first.id,
    quantity,
  });
  const kit = (f: Fixture, quantity = 1, perKit = 2) => ({
    kitId: f.kit.id,
    quantity,
    components: [{ id: f.first.id, name: 'Caixa histórica', perKit }],
  });
  async function quote(
    f: Fixture,
    lines: Line[],
    from = 0,
    to = 4,
    status: 'APROVADO' | 'RASCUNHO' | 'CANCELADO' = 'APROVADO',
  ) {
    const empresaId = f.client.empresaId;
    const start = instant(from);
    const end = instant(to);
    const event = await db.evento.create({
      data: {
        empresaId,
        clienteId: f.client.id,
        nome: 'Evento ' + f.nome,
        dataInicio: start,
        dataFim: end,
      },
    });
    const days = Math.ceil((to - from) / 24);
    const total = lines.reduce(
      (sum, item) => sum + item.quantity * days * 123,
      0,
    );
    const record = await db.orcamento.create({
      data: {
        empresaId,
        clienteId: f.client.id,
        eventoId: event.id,
        dataInicioLocacao: start,
        dataFimLocacao: end,
        numeroDiarias: days,
        valorTotal: total,
        status,
        observacoes: 'Observação comercial',
      },
    });
    const items = [];
    for (const item of lines) {
      const saved = await db.itemOrcamento.create({
        data: {
          empresaId,
          orcamentoId: record.id,
          tipoItem: item.kitId ? 'KIT' : 'EQUIPAMENTO',
          equipamentoId: item.equipmentId,
          kitId: item.kitId,
          descricaoItem: item.kitId ? 'Kit histórico' : 'Avulso histórico',
          quantidade: item.quantity,
          valorDiaria: 123,
          numeroDiarias: days,
          valorTotal: item.quantity * days * 123,
        },
      });
      for (const part of item.components ?? [])
        await db.componenteItemOrcamento.create({
          data: {
            empresaId,
            itemOrcamentoId: saved.id,
            equipamentoId: part.id,
            nomeEquipamento: part.name,
            quantidadePorKit: part.perKit,
          },
        });
      items.push(saved);
    }
    return { ...record, event, items };
  }
  const convert = (id: string, account = admin) =>
    api('post', 'quotes/' + id + '/convert-to-reservation', account).send({});
  const report = (id: string, account = admin) =>
    api('get', 'quotes/' + id + '/availability', account);
  const cancel = (id: string, account = admin) =>
    api('post', 'reservations/' + id + '/cancel', account).send({});
  const notes = (id: string, value: string, account = admin) =>
    api('patch', 'reservations/' + id, account).send({ notes: value });
  const movement = (
    id: string,
    type: string,
    quantity: number,
    account = admin,
  ) =>
    api('post', 'equipment/' + id + '/stock-movements', account).send({
      type,
      quantity,
      reason: 'Teste de saldo',
    });
  const equipmentStatus = (id: string, status = 'INATIVO') =>
    api('patch', 'equipment/' + id + '/status').send({ status });
  async function reserve(quoteId: string, account = admin) {
    return (await convert(quoteId, account).expect(201)).body.id as string;
  }

  // Hold the row in a third session until the first writer and its competitor are waiting.
  async function race(
    lock: Prisma.Sql,
    first: () => PromiseLike<Response>,
    second: () => PromiseLike<Response>,
  ) {
    let acquired!: () => void;
    let release!: () => void;
    const ready = new Promise<void>((resolve) => {
      acquired = resolve;
    });
    const finish = new Promise<void>((resolve) => {
      release = resolve;
    });
    const holder = db.$transaction(
      async (tx) => {
        await tx.$queryRaw(lock);
        acquired();
        await finish;
      },
      { timeout: 10000 },
    );
    async function waitForLocks(minimum: number) {
      for (let attempt = 0; attempt < 150; attempt++) {
        const [row] = await db.$queryRaw<{ waiting: number }[]>`
          SELECT count(*)::int AS waiting FROM pg_stat_activity
          WHERE datname=current_database() AND wait_event_type='Lock'
        `;
        if (row.waiting >= minimum) return;
        await setTimeout(20);
      }
      throw new Error('As transações não aguardaram o bloqueio esperado.');
    }
    const requests: Promise<Response>[] = [];
    try {
      await Promise.race([ready, holder]);
      requests.push(Promise.resolve(first()));
      await waitForLocks(1);
      requests.push(Promise.resolve(second()));
      await waitForLocks(2);
    } finally {
      release();
      await holder;
    }
    return Promise.all(requests);
  }

  const lockEquipment = (id: string) =>
    Prisma.sql`SELECT id FROM equipamentos WHERE id=${id}::uuid FOR UPDATE`;
  const lockQuote = (id: string) =>
    Prisma.sql`SELECT id FROM orcamentos WHERE id=${id}::uuid FOR UPDATE`;
  const lockReservation = (id: string) =>
    Prisma.sql`SELECT id FROM reservas WHERE id=${id}::uuid FOR UPDATE`;

  it('converte a versão aprovada com snapshots e sem efeitos sobre saldo e movimentação', async () => {
    const f = await fixture();
    const q = await quote(f, [line(f, 2), kit(f, 2)], 0, 25);
    await db.kit.update({
      where: { id: f.kit.id },
      data: { nome: 'Kit atual', valorDiaria: '999.99' },
    });
    await db.itemKit.updateMany({
      where: { kitId: f.kit.id },
      data: { quantidade: 9 },
    });
    const response = await report(q.id, employee).expect(200);
    expect(response.body).toMatchObject({
      available: true,
      canConvert: true,
      equipment: [{ requestedQuantity: 6, peakCommitted: 0 }],
      kitOptions: [{ isolatedCapacity: 5 }],
    });
    expect(await db.reserva.count({ where: { orcamentoId: q.id } })).toBe(0);
    const id = await reserve(q.id, employee);
    const detail = await api('get', 'reservations/' + id).expect(200);
    expect(detail.body.details).toMatchObject({
      notes: '',
      sourceQuote: { id: q.id },
      reservation: {
        billingUnits: 2,
        totalCents: 98400,
        situation: { tone: 'reserved' },
      },
      items: expect.arrayContaining([
        {
          id: expect.any(String),
          name: 'Kit histórico',
          kindLabel: 'Kit',
          quantity: 2,
          unitPriceCents: 12300,
          totalCents: 49200,
          components: [{ name: 'Caixa histórica', perKit: 2, quantity: 4 }],
        },
      ]),
    });
    expect(
      await db.orcamento.findUnique({
        where: { id: q.id },
        select: { status: true, observacoes: true },
      }),
    ).toEqual({ status: 'APROVADO', observacoes: 'Observação comercial' });
    expect(
      await db.movimentacaoEstoque.count({
        where: { equipamentoId: f.first.id },
      }),
    ).toBe(0);
    expect(
      (await db.equipamento.findUniqueOrThrow({ where: { id: f.first.id } }))
        .quantidadeTotal,
    ).toBe(10);
    const repeated = await convert(q.id).expect(409);
    expect(repeated.body).toMatchObject({
      message: 'quote-already-reserved',
      details: { reservationId: id },
    });
  });

  it('usa o pico simultâneo e permite a fronteira semiaberta', async () => {
    const f = await fixture();
    await reserve((await quote(f, [line(f, 6)], 0, 4)).id);
    await reserve((await quote(f, [line(f, 6)], 4, 8)).id);
    const spanning = await quote(f, [line(f, 4)], 0, 8);
    expect((await report(spanning.id).expect(200)).body.equipment).toEqual([
      expect.objectContaining({ peakCommitted: 6, availableQuantity: 4 }),
    ]);
    await reserve(spanning.id);
    const insufficient = await quote(f, [line(f)], 0, 8);
    const blocked = await convert(insufficient.id).expect(409);
    expect(blocked.body).toMatchObject({
      message: 'reservation-insufficient-availability',
      details: { equipment: [{ shortageQuantity: 1, peakCommitted: 10 }] },
    });
    expect((await report(insufficient.id).expect(200)).body.canConvert).toBe(
      false,
    );
  });

  it('bloqueia impedimentos cadastrais, período retroativo ou incompatível e snapshots incompletos', async () => {
    const f = await fixture();
    const draft = await quote(f, [line(f)], 0, 4, 'RASCUNHO');
    expect((await report(draft.id).expect(200)).body).toMatchObject({
      available: true,
      canConvert: false,
    });
    await convert(draft.id).expect(409, {
      statusCode: 409,
      message: 'quote-not-approved',
    });
    const past = await quote(f, [line(f)], -52, -47);
    expect((await convert(past.id).expect(409)).body.message).toBe(
      'quote-rental-period-started',
    );
    const mismatch = await quote(f, [line(f)]);
    await db.evento.update({
      where: { id: mismatch.event.id },
      data: { dataFim: instant(5) },
    });
    expect((await convert(mismatch.id).expect(409)).body.message).toBe(
      'quote-event-period-mismatch',
    );
    const invalid = await quote(f, [{ kitId: f.kit.id, quantity: 1 }]);
    expect((await convert(invalid.id).expect(409)).body.message).toBe(
      'reservation-invalid-snapshot',
    );
    await convert((await quote(f, [])).id).expect(409);
    const q = await quote(f, [line(f), kit(f)]);
    for (const target of [
      'client',
      'event',
      'equipment',
      'kit',
      'component',
    ] as const) {
      const item = target === 'component' ? await quote(f, [kit(f)]) : q;
      const restore = async (status: 'ATIVO' | 'INATIVO') => {
        if (target === 'client')
          await db.cliente.update({
            where: { id: f.client.id },
            data: { status },
          });
        if (target === 'event')
          await db.evento.update({
            where: { id: q.event.id },
            data: { status },
          });
        if (target === 'kit')
          await db.kit.update({ where: { id: f.kit.id }, data: { status } });
        if (target === 'equipment' || target === 'component')
          await db.equipamento.update({
            where: { id: f.first.id },
            data: { status },
          });
      };
      await restore('INATIVO');
      const response = await convert(item.id).expect(409);
      expect(response.body.message).toBe('reservation-inactive-entity');
      await restore('ATIVO');
    }
  });

  it('protege saldo físico e desativação usando o snapshot e libera após cancelamento', async () => {
    const f = await fixture();
    const q = await quote(f, [kit(f, 4)]);
    const id = await reserve(q.id);
    await movement(f.first.id, 'ENTRADA', 1).expect(201);
    await movement(f.first.id, 'AJUSTE', 1).expect(201);
    await movement(f.first.id, 'BAIXA', 3).expect(201);
    await movement(f.first.id, 'AJUSTE', -1).expect(201);
    const rejected = await movement(f.first.id, 'BAIXA', 1).expect(409);
    expect(rejected.body).toMatchObject({
      message: 'stock-reduction-conflicts-with-reservations',
      details: {
        physicalStock: 8,
        resultingStock: 7,
        peakCommitted: 8,
        maximumReduction: 0,
      },
    });
    await movement(f.first.id, 'AJUSTE', -1).expect(409);
    await movement(f.first.id, 'BAIXA', 1, employee).expect(409, rejected.body);
    await equipmentStatus(f.first.id).expect(409, {
      statusCode: 409,
      message: 'equipment-in-active-kit',
    });
    await db.kit.update({
      where: { id: f.kit.id },
      data: { status: 'INATIVO' },
    });
    await equipmentStatus(f.first.id).expect(409, {
      statusCode: 409,
      message: 'equipment-in-active-reservation',
    });
    await cancel(id, employee).expect(204);
    expect(
      (await db.orcamento.findUniqueOrThrow({ where: { id: q.id } })).status,
    ).toBe('CANCELADO');
    expect(await db.itemReserva.count({ where: { reservaId: id } })).toBe(1);
    expect(
      await db.componenteItemReserva.count({
        where: { item: { reservaId: id } },
      }),
    ).toBe(1);
    expect(
      await db.movimentacaoEstoque.count({
        where: { equipamentoId: f.first.id },
      }),
    ).toBe(4);
    await equipmentStatus(f.first.id).expect(204);
    await movement(f.first.id, 'BAIXA', 1).expect(201);
    await convert(q.id).expect(409);
    await cancel(id).expect(409);
    await notes(id, 'Cancelada').expect(409);
    await api('delete', 'reservations/' + id).expect(404);
  });

  it('mantém vencidas confirmadas, libera o período e isola dados entre empresas', async () => {
    const f = await fixture();
    const q = await quote(f, [line(f, 8)]);
    const id = await reserve(q.id);
    await notes(id, '  observação operacional  ', employee).expect(204);
    await api('patch', 'reservations/' + id)
      .send({ notes: 'inválido', status: 'FINALIZADA' })
      .expect(400);
    await db.reserva.update({
      where: { id },
      data: { dataInicio: instant(-60), dataFim: instant(-58) },
    });
    const d = await api('get', 'reservations/' + id, employee).expect(200);
    expect(d.body.details).toMatchObject({
      notes: 'observação operacional',
      reservation: {
        periodNote: 'Período encerrado — entrega não registrada',
        situation: { tone: 'reserved' },
      },
    });
    const listed = await api('get', 'reservations', employee)
      .query({ search: f.nome, status: 'reserved' })
      .expect(200);
    expect(listed.body).toMatchObject({ filteredTotal: 1, rows: [{ id }] });
    expect(
      (await api('get', 'reservations', foreign).expect(200)).body.counts.total,
    ).toBe(0);
    await api('get', 'reservations/' + id, foreign).expect(404);
    await notes(id, 'Não permitido', foreign).expect(404);
    await cancel(id, foreign).expect(404);
    await convert(q.id, foreign).expect(404);
    await report(q.id, foreign).expect(404);
    await api('get', 'equipment/' + f.first.id + '/availability', foreign)
      .query({ start: instant(0).toISOString(), end: instant(4).toISOString() })
      .expect(404);
    await api('get', 'reservations', pending).expect(403);
    await api('get', 'reservations', { ...admin, token: 'inválido' }).expect(
      401,
    );
    await movement(f.first.id, 'BAIXA', 10).expect(201);
    await cancel(id).expect(204);
  });

  it('rejeita adulteração do payload, origens incompatíveis e cancelamento direto', async () => {
    const f = await fixture();
    const q = await quote(f, [line(f)]);
    await api('post', 'quotes/' + q.id + '/convert-to-reservation')
      .send({ empresaId: foreign.company, quantity: 2, price: 0 })
      .expect(400);
    const id = await reserve(q.id);
    const now = await db.orcamento.findUniqueOrThrow({ where: { id: q.id } });
    await api('post', 'quotes/' + q.id + '/cancel')
      .send({ version: now.atualizadoEm.toISOString() })
      .expect(409);
    const another = await quote(f, [line(f)]);
    const item = await db.itemReserva.findFirstOrThrow({
      where: { reservaId: id },
    });
    await expect(
      db.$executeRaw`UPDATE itens_reserva SET item_orcamento_id=${another.items[0].id}::uuid WHERE id=${item.id}::uuid`,
    ).rejects.toMatchObject({
      code: 'P2010',
      meta: { driverAdapterError: { cause: { originalCode: '23503' } } },
    });
    await expect(
      db.$executeRaw`UPDATE reservas SET valor_total='NaN'::numeric WHERE id=${id}::uuid`,
    ).rejects.toMatchObject({
      code: 'P2010',
      meta: { driverAdapterError: { cause: { originalCode: '23514' } } },
    });
    const outsider = await fixture(foreign);
    await expect(
      db.$executeRaw`UPDATE itens_reserva SET equipamento_id=${outsider.first.id}::uuid WHERE id=${item.id}::uuid`,
    ).rejects.toMatchObject({
      code: 'P2010',
      meta: { driverAdapterError: { cause: { originalCode: '23503' } } },
    });
  });

  it('serializa capacidade conflitante e capacidade exata em ordens diferentes de itens', async () => {
    for (const [a, b, expected] of [
      [8, 8, [201, 409]],
      [5, 5, [201, 201]],
    ] as const) {
      const f = await fixture();
      const q1 = await quote(f, [
        line(f, a),
        { equipmentId: f.second.id, quantity: 1 },
      ]);
      const q2 = await quote(f, [
        { equipmentId: f.second.id, quantity: 1 },
        line(f, b),
      ]);
      await report(q2.id).expect(200);
      const out = await race(
        lockEquipment([f.first.id, f.second.id].sort()[0]),
        () => convert(q1.id),
        () => convert(q2.id, employee),
      );
      expect(out.map((r) => r.status).sort()).toEqual(expected);
      if (a === 8)
        expect((await report(q2.id).expect(200)).body.canConvert).toBe(false);
    }
  });

  it('serializa duas conversões do mesmo orçamento e a corrida com cancelamento comercial', async () => {
    const f = await fixture();
    const q = await quote(f, [line(f)]);
    const [first, second] = await race(
      lockQuote(q.id),
      () => convert(q.id),
      () => convert(q.id, employee),
    );
    expect(first.status).toBe(201);
    expect(second.body).toMatchObject({
      message: 'quote-already-reserved',
      details: { reservationId: first.body.id },
    });
    expect(await db.reserva.count({ where: { orcamentoId: q.id } })).toBe(1);
    expect(
      await db.itemReserva.count({
        where: { reservaId: first.body.id as string },
      }),
    ).toBe(1);
    const q2 = await quote(f, [line(f)]);
    const [reserveResult, cancelled] = await race(
      lockQuote(q2.id),
      () => convert(q2.id),
      () =>
        api('post', 'quotes/' + q2.id + '/cancel').send({
          version: q2.atualizadoEm.toISOString(),
        }),
    );
    expect([reserveResult.status, cancelled.status]).toEqual([201, 409]);
  });

  it('coordena baixa, ajuste negativo e desativação em ambas as ordens de chegada', async () => {
    for (const operation of ['BAIXA', 'AJUSTE', 'status'] as const) {
      for (const reserveFirst of [true, false]) {
        const f = await fixture();
        const q = await quote(f, [line(f, 8)]);
        if (operation === 'status')
          await db.kit.update({
            where: { id: f.kit.id },
            data: { status: 'INATIVO' },
          });
        const mutate = () =>
          operation === 'status'
            ? equipmentStatus(f.first.id)
            : movement(f.first.id, operation, operation === 'BAIXA' ? 3 : -3);
        const confirmation = () => convert(q.id, employee);
        const rs = await race(
          lockEquipment(f.first.id),
          reserveFirst ? confirmation : mutate,
          reserveFirst ? mutate : confirmation,
        );
        expect(rs.map((r) => r.status)).toEqual([
          !reserveFirst && operation === 'status' ? 204 : 201,
          409,
        ]);
        const saved = await db.equipamento.findUniqueOrThrow({
          where: { id: f.first.id },
        });
        expect(saved.quantidadeTotal).toBe(
          !reserveFirst && operation !== 'status' ? 7 : 10,
        );
        expect(await db.reserva.count({ where: { orcamentoId: q.id } })).toBe(
          reserveFirst ? 1 : 0,
        );
      }
    }
  }, 30000);

  it('serializa desativação de cliente, evento e kit com a conversão', async () => {
    for (const entity of ['cliente', 'evento', 'kit'] as const) {
      const f = await fixture();
      const q = await quote(f, [kit(f)]);
      const id =
        entity === 'cliente'
          ? f.client.id
          : entity === 'evento'
            ? q.event.id
            : f.kit.id;
      const lock =
        entity === 'cliente'
          ? Prisma.sql`SELECT id FROM clientes WHERE id=${id}::uuid FOR UPDATE`
          : entity === 'evento'
            ? Prisma.sql`SELECT id FROM eventos WHERE id=${id}::uuid FOR UPDATE`
            : Prisma.sql`SELECT id FROM kits WHERE id=${id}::uuid FOR UPDATE`;
      const kind = { cliente: 'clients', evento: 'events', kit: 'kits' }[
        entity
      ];
      const rs = await race(
        lock,
        () =>
          api('patch', kind + '/' + id + '/status').send({ status: 'INATIVO' }),
        () => convert(q.id),
      );
      expect(rs.map((r) => r.status)).toEqual([204, 409]);
      expect(rs[1].body.message).toBe('reservation-inactive-entity');
    }
  });

  it('coordena a liberação com nova conversão e bloqueia edição posterior ao cancelamento', async () => {
    const f = await fixture();
    const old = await quote(f, [line(f, 10)]);
    const id = await reserve(old.id);
    const next = await quote(f, [line(f, 10)]);
    const [freed, converted] = await race(
      lockEquipment(f.first.id),
      () => cancel(id),
      () => convert(next.id),
    );
    expect([freed.status, converted.status]).toEqual([204, 201]);
    const nextId = converted.body.id as string;
    const out = await race(
      lockReservation(nextId),
      () => cancel(nextId),
      () => notes(nextId, 'Não deve gravar'),
    );
    expect(out.map((r) => r.status)).toEqual([204, 409]);
    expect(
      (await db.reserva.findUniqueOrThrow({ where: { id: nextId } }))
        .observacoes,
    ).toBeNull();
  });

  it('considera apenas a janela restante e o maior pico futuro na proteção do estoque', async () => {
    const f = await fixture();
    const current = await reserve((await quote(f, [line(f, 6)], 0, 2)).id);
    await db.reserva.update({
      where: { id: current },
      data: { dataInicio: instant(-49), dataFim: instant(-46) },
    });
    await reserve((await quote(f, [line(f, 7)], 4, 6)).id);
    await reserve((await quote(f, [line(f, 7)], 6, 8)).id);
    const ignored = await reserve((await quote(f, [line(f, 10)], 9, 11)).id);
    await db.reserva.update({
      where: { id: ignored },
      data: { status: 'FINALIZADA' },
    });
    const window = {
      start: instant(4).toISOString(),
      end: instant(8).toISOString(),
    };
    const checked = await api(
      'get',
      'equipment/' + f.first.id + '/availability',
    )
      .query(window)
      .expect(200);
    expect(checked.body).toMatchObject({
      physicalStock: 10,
      peakCommitted: 7,
      availableQuantity: 3,
    });
    await movement(f.first.id, 'BAIXA', 3).expect(201);
    await movement(f.first.id, 'BAIXA', 1).expect(409);
    await api('get', 'equipment/' + f.first.id + '/availability')
      .query({ ...window, start: instant(-52).toISOString() })
      .expect(400);
  });

  it('reverte reserva parcial e cancelamento parcial quando a persistência falha', async () => {
    const f = await fixture();
    const q = await quote(f, [kit(f)]);
    const doomed = await quote(f, [kit(f)], 4, 8);
    await db.orcamento.update({
      where: { id: doomed.id },
      data: { observacoes: 'Simular falha 08' },
    });
    await db.$executeRaw`
      CREATE FUNCTION test_reserva08_falha_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF EXISTS (SELECT 1 FROM itens_reserva i JOIN reservas r ON i.reserva_id=r.id
          JOIN orcamentos o ON r.orcamento_id=o.id
          WHERE i.id=NEW.item_reserva_id AND o.observacoes='Simular falha 08')
        THEN RAISE EXCEPTION 'falha induzida no snapshot'; END IF;
        RETURN NEW;
      END $$`;
    try {
      await db.$executeRaw`CREATE TRIGGER test_reserva08_falha_snapshot BEFORE INSERT ON componentes_item_reserva FOR EACH ROW EXECUTE FUNCTION test_reserva08_falha_snapshot()`;
      await convert(doomed.id).expect(500);
      expect(
        await db.reserva.count({ where: { orcamentoId: doomed.id } }),
      ).toBe(0);
      expect(
        await db.itemReserva.count({
          where: { itemOrcamentoId: doomed.items[0].id },
        }),
      ).toBe(0);
    } finally {
      await db.$executeRaw`DROP TRIGGER IF EXISTS test_reserva08_falha_snapshot ON componentes_item_reserva`;
      await db.$executeRaw`DROP FUNCTION test_reserva08_falha_snapshot()`;
    }
    const id = await reserve(q.id);
    await db.orcamento.update({
      where: { id: q.id },
      data: { observacoes: 'Simular falha 08' },
    });
    await db.$executeRaw`
      CREATE FUNCTION test_reserva08_falha_cancelamento() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.status='CANCELADO' AND OLD.observacoes='Simular falha 08' THEN
          RAISE EXCEPTION 'falha induzida no cancelamento';
        END IF;
        RETURN NEW;
      END $$`;
    try {
      await db.$executeRaw`CREATE TRIGGER test_reserva08_falha_cancelamento BEFORE UPDATE ON orcamentos FOR EACH ROW EXECUTE FUNCTION test_reserva08_falha_cancelamento()`;
      await cancel(id).expect(500);
      expect(
        (await db.reserva.findUniqueOrThrow({ where: { id } })).status,
      ).toBe('CONFIRMADA');
      expect(
        (await db.orcamento.findUniqueOrThrow({ where: { id: q.id } })).status,
      ).toBe('APROVADO');
    } finally {
      await db.$executeRaw`DROP TRIGGER IF EXISTS test_reserva08_falha_cancelamento ON orcamentos`;
      await db.$executeRaw`DROP FUNCTION test_reserva08_falha_cancelamento()`;
    }
  });
});
