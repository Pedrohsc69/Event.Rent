import 'dotenv/config';
import { randomBytes, randomUUID } from 'node:crypto';
import { setTimeout } from 'node:timers/promises';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request, { type Response } from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { hashPassword } from '../src/modules/identity/password';
import { Prisma } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';

const suite =
  process.env.EVENTRENT_IDENTITY_DB_TEST === '1' ? describe : describe.skip;
const time = (minutes: number) => new Date(Date.now() + minutes * 60000);
const password = 'senha-ficticia-handoffs';
type Account = { company: string; token: string; id: string };
suite('Entregas e devoluções no PostgreSQL real', () => {
  let app: INestApplication,
    db: PrismaService,
    admin: Account,
    employee: Account,
    foreign: Account,
    pending: Account;
  const http = () => request(app.getHttpServer());
  function api(
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    account = admin,
  ) {
    const client = http();
    return client[method]('/api/' + path).set(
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
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication({ logger: false });
    configureApp(app, 'http://localhost:3000');
    await app.init();
    db = app.get(PrismaService);
    const company = () =>
      db.empresa.create({
        data: { nome: 'Teste', cnpj: randomBytes(7).toString('hex') },
      });
    const a = await company(),
      b = await company(),
      senhaHash = await hashPassword(password);
    async function signIn(
      company: string,
      perfil: 'ADMINISTRADOR' | 'FUNCIONARIO',
      deveAlterarSenha = false,
    ) {
      const email = randomUUID() + '@example.com';
      const { id } = await db.usuario.create({
        data: {
          empresaId: company,
          perfil,
          nome: 'Pessoa teste',
          email,
          senhaHash,
          deveAlterarSenha,
        },
      });
      const r = await http()
        .post('/api/auth/login')
        .send({ email, password })
        .expect(200);
      return { company, id, token: r.body.accessToken as string };
    }
    admin = await signIn(a.id, 'ADMINISTRADOR');
    employee = await signIn(a.id, 'FUNCIONARIO');
    foreign = await signIn(b.id, 'ADMINISTRADOR');
    pending = await signIn(a.id, 'FUNCIONARIO', true);
  });
  afterAll(async () => {
    await app?.close();
  });

  async function fixture(stock = 10, owner = admin) {
    const empresaId = owner.company;
    const criadoEm = time(-2000);
    const nome = 'Handoff ' + randomBytes(4).toString('hex');
    const client = await db.cliente.create({
      data: {
        empresaId,
        nome,
        tipo: 'PESSOA_FISICA',
        documento: randomBytes(5).toString('hex'),
      },
    });
    const category = await db.categoria.create({ data: { empresaId, nome } });
    const equipment = await db.equipamento.create({
      data: {
        empresaId,
        nome: 'Caixa ' + nome,
        categoriaId: category.id,
        descricao: 'Teste',
        criadoEm,
        quantidadeTotal: stock,
        valorDiaria: 100,
      },
    });
    await db.movimentacaoEstoque.create({
      data: {
        empresaId,
        equipamentoId: equipment.id,
        registradoPorId: owner.id,
        criadoEm,
        tipo: 'ENTRADA',
        quantidade: stock,
        motivo: 'Abertura do estoque',
      },
    });
    const kit = await db.kit.create({
      data: { empresaId, nome: 'Kit ' + nome, valorDiaria: 250 },
    });
    await db.itemKit.create({
      data: {
        empresaId,
        kitId: kit.id,
        equipamentoId: equipment.id,
        quantidade: 2,
      },
    });
    return {
      empresaId,
      nome,
      customer: client.id,
      equipment: equipment.id,
      kit: kit.id,
    };
  }
  type F = Awaited<ReturnType<typeof fixture>>;
  async function reservation(
    f: F,
    begin: number,
    finish: number,
    amount: number,
    kits = 0,
    existing = true,
  ) {
    const empresaId = f.empresaId,
      dataInicio = time(begin),
      dataFim = time(finish),
      criadoEm = time(-1000);
    const days = Math.ceil(
      (dataFim.getTime() - dataInicio.getTime()) / 86400000,
    );
    const event = await db.evento.create({
      data: {
        empresaId,
        clienteId: f.customer,
        nome: 'Evento ' + f.nome,
        dataInicio,
        dataFim,
      },
    });
    const q = await db.orcamento.create({
      data: {
        empresaId,
        clienteId: f.customer,
        eventoId: event.id,
        dataInicioLocacao: dataInicio,
        dataFimLocacao: dataFim,
        numeroDiarias: days,
        valorTotal: (amount * 100 + kits * 250) * days,
        status: 'APROVADO',
      },
    });
    const r = existing
      ? await db.reserva.create({
          data: {
            empresaId,
            orcamentoId: q.id,
            dataInicio,
            dataFim,
            criadoEm,
            numeroDiarias: days,
            valorTotal: q.valorTotal,
          },
        })
      : undefined;
    const items: { itemId: string; quantity: number }[] = [];
    for (const [quantity, isKit] of [
      [amount, false],
      [kits, true],
    ] as const) {
      if (!quantity) continue;
      const data = {
        empresaId,
        tipoItem: isKit ? ('KIT' as const) : ('EQUIPAMENTO' as const),
        equipamentoId: isKit ? undefined : f.equipment,
        kitId: isKit ? f.kit : undefined,
        descricaoItem: isKit ? 'Kit comercial' : 'Caixa comercial',
        quantidade: quantity,
        valorDiaria: isKit ? 250 : 100,
        numeroDiarias: days,
        valorTotal: quantity * (isKit ? 250 : 100) * days,
      };
      const original = await db.itemOrcamento.create({
        data: { ...data, orcamentoId: q.id },
      });
      const part = {
        empresaId,
        equipamentoId: f.equipment,
        nomeEquipamento: 'Componente histórico',
        quantidadePorKit: 2,
      };
      if (isKit)
        await db.componenteItemOrcamento.create({
          data: { ...part, itemOrcamentoId: original.id },
        });
      if (r) {
        const item = await db.itemReserva.create({
          data: { ...data, reservaId: r.id, itemOrcamentoId: original.id },
        });
        if (isKit)
          await db.componenteItemReserva.create({
            data: { ...part, itemReservaId: item.id },
          });
        items.push({ itemId: item.id, quantity });
      }
    }
    return { id: r?.id ?? '', q, items, from: dataInicio, until: dataFim };
  }
  type R = Awaited<ReturnType<typeof reservation>>;
  const issue = (r: R, minutes = -0.02, who = admin) =>
    api('post', 'deliveries', who).send({
      reservationId: r.id,
      effectiveAt: time(minutes).toISOString(),
      receivedBy: ' Pessoa cliente ',
      items: r.items,
    });
  const line = (f: F, returned: number, damaged = 0, lost = 0) => ({
    equipmentId: f.equipment,
    returned,
    damaged,
    lost,
    damageDescription: damaged ? 'Conector danificado' : undefined,
    lossDescription: lost ? 'Unidade não localizada' : undefined,
  });
  const receive = (r: R, items: unknown, minutes = 0, who = admin) =>
    api('post', 'returns', who).send({
      reservationId: r.id,
      effectiveAt: time(minutes).toISOString(),
      items,
    });
  const stock = (f: F) =>
    api('get', 'equipment/' + f.equipment + '/stock-movements');
  const move = (f: F, type: string, quantity: number, who = admin) =>
    api('post', 'equipment/' + f.equipment + '/stock-movements', who).send({
      type,
      quantity,
      reason: 'Teste',
    });
  const disable = (f: F) =>
    api('patch', 'equipment/' + f.equipment + '/status').send({
      status: 'INATIVO',
    });

  it('registra entrega integral e devolução antecipada usando o snapshot do kit', async () => {
    const f = await fixture();
    const r = await reservation(f, 10, 120, 2, 2);
    await db.itemKit.updateMany({
      where: { kitId: f.kit },
      data: { quantidade: 8 },
    });
    const delivery = await issue(r, -1, employee).expect(201);
    const id = delivery.body.id as string;
    expect(
      (await db.reserva.findUniqueOrThrow({ where: { id: r.id } })).status,
    ).toBe('EM_ANDAMENTO');
    expect(
      (await db.itemEntrega.findMany({ where: { entregaId: id } })).map(
        (item) => item.quantidadeEntregue,
      ),
    ).toEqual([2, 2]);
    const now = await stock(f).expect(200);
    expect(now.body).toMatchObject({
      quantityTotal: 10,
      immediateAvailable: 4,
      externalQuantity: 6,
      filteredTotal: 1,
    });
    const forecast = await api(
      'get',
      'equipment/' + f.equipment + '/availability',
    )
      .query({ start: time(20).toISOString(), end: time(40).toISOString() })
      .expect(200);
    expect(forecast.body).toMatchObject({
      availableQuantity: 4,
      peakCommitted: 6,
    });
    const prepared = await api(
      'get',
      'returns/reservations/' + r.id,
      employee,
    ).expect(200);
    expect(prepared.body.details.items).toMatchObject([
      { id: f.equipment, expectedQuantity: 6 },
    ]);
    const result = await receive(r, [line(f, 6)], 0, employee).expect(201);
    await api('post', 'reservations/' + r.id + '/cancel')
      .send({})
      .expect(409);
    await issue(r).expect(409);
    await receive(r, [line(f, 6)]).expect(409);
    const final = await db.reserva.findUniqueOrThrow({ where: { id: r.id } });
    expect(final).toMatchObject({
      status: 'FINALIZADA',
      dataInicio: r.from,
      dataFim: r.until,
      orcamentoId: r.q.id,
    });
    expect(
      (await db.orcamento.findUniqueOrThrow({ where: { id: r.q.id } })).status,
    ).toBe('APROVADO');
    expect((await stock(f).expect(200)).body).toMatchObject({
      quantityTotal: 10,
      immediateAvailable: 10,
      externalQuantity: 0,
      filteredTotal: 1,
    });
    expect(
      (await api('get', 'returns/' + String(result.body.id)).expect(200)).body
        .details.items,
    ).toMatchObject([{ fit: 6, damaged: 0, lost: 0 }]);
  });

  it('valida conferência, horários, descrições, permissões e edições', async () => {
    const f = await fixture();
    const r = await reservation(f, -30, 60, 5);
    await receive(r, [line(f, 5)]).expect(409);
    for (const payload of [
      { receivedBy: '   ' },
      { items: [] },
      { items: [{ itemId: randomUUID(), quantity: 5 }] },
      { items: [{ itemId: 17, quantity: 5 }] },
      { items: [{ itemId: r.items[0].itemId, quantity: 4 }] },
      { effectiveAt: time(5).toISOString() },
      { empresaId: foreign.company },
      { registradoPorId: foreign.id },
    ])
      await api('post', 'deliveries')
        .send({
          reservationId: r.id,
          receivedBy: 'Teste',
          effectiveAt: time(-5).toISOString(),
          items: r.items,
          ...payload,
        })
        .expect(400);
    const { body } = await issue(r, -5).expect(201);
    const id = body.id as string;
    await api('patch', 'deliveries/' + id, employee)
      .send({
        receivedBy: 'Outra pessoa',
        effectiveAt: time(-4).toISOString(),
        notes: 'Ok',
      })
      .expect(204);
    await api('patch', 'deliveries/' + id)
      .send({ items: r.items })
      .expect(400);
    await receive(r, [line(f, 5)], -10).expect(409);
    for (const items of [
      [line(f, 4)],
      [line(f, 5, 6)],
      [line(f, 4, 0, 1), line(f, 5)],
      [{ ...line(f, 5, 1), damageDescription: '  ' }],
      [{ ...line(f, 4, 0, 1), lossDescription: '' }],
      [{ ...line(f, 5), returned: -1 }],
      [{ ...line(f, 5), returned: 4.2 }],
      [{ ...line(f, 5), equipmentId: 17 }],
    ])
      await receive(r, items).expect(400);
    const returned = await receive(r, [line(f, 5)], -1).expect(201);
    const returnId = returned.body.id as string;
    await api('patch', 'returns/' + returnId)
      .send({ effectiveAt: time(-2).toISOString(), notes: 'Conferido' })
      .expect(204);
    await api('patch', 'returns/' + returnId)
      .send({ items: [line(f, 5)] })
      .expect(400);
    await api('patch', 'deliveries/' + id)
      .send({ effectiveAt: time(-0.5).toISOString() })
      .expect(409);
    await api('patch', 'returns/' + returnId)
      .send({ effectiveAt: time(-10).toISOString() })
      .expect(409);
    await api('get', 'deliveries/' + id, foreign).expect(404);
    await api('get', 'returns/' + returnId, foreign).expect(404);
    await api('get', 'returns/reservations/' + r.id, foreign).expect(404);
    await api('patch', 'deliveries/' + id, foreign)
      .send({ notes: 'X' })
      .expect(404);
    await api('patch', 'returns/' + returnId, foreign)
      .send({ notes: 'X' })
      .expect(404);
    await api('patch', 'returns/' + returnId)
      .send({ reservationId: r.id })
      .expect(400);
    await issue(r, -4, foreign).expect(404);
    await receive(r, [line(f, 5)], 0, foreign).expect(404);
    await api('get', 'deliveries', pending).expect(403);
    await api('get', 'returns', { ...employee, token: 'inválido' }).expect(401);
    await db.usuario.update({
      where: { id: foreign.id },
      data: { status: 'INATIVO' },
    });
    try {
      await api('get', 'returns', foreign).expect(401);
    } finally {
      await db.usuario.update({
        where: { id: foreign.id },
        data: { status: 'ATIVO' },
      });
    }
    expect(
      (
        await api('get', 'deliveries', employee)
          .query({ search: f.nome, status: 'completed' })
          .expect(200)
      ).body.filteredTotal,
    ).toBe(1);
    expect(
      (await api('get', 'returns', foreign).expect(200)).body.rows,
    ).toEqual([]);
    await db.empresa.update({
      where: { id: foreign.company },
      data: { status: 'INATIVA' },
    });
    try {
      await api('get', 'deliveries', foreign).expect(401);
    } finally {
      await db.empresa.update({
        where: { id: foreign.company },
        data: { status: 'ATIVA' },
      });
    }
  });

  it('mantém avarias e perdas bloqueadas e protege estoque sem movimentações artificiais', async () => {
    const f = await fixture(20);
    const r = await reservation(f, -10, 45, 10);
    await issue(r).expect(201);
    const response = await receive(r, [line(f, 9, 2, 1)]).expect(201);
    const id = response.body.id as string;
    expect((await stock(f).expect(200)).body).toMatchObject({
      quantityTotal: 20,
      immediateAvailable: 17,
      damagedQuantity: 2,
      lostQuantity: 1,
      externalQuantity: 0,
      filteredTotal: 1,
    });
    await db.kit.update({ where: { id: f.kit }, data: { status: 'INATIVO' } });
    expect((await disable(f).expect(409)).body.message).toBe(
      'equipment-incident-pending',
    );
    expect((await move(f, 'BAIXA', 1).expect(409)).body.message).toBe(
      'equipment-incident-pending',
    );
    await move(f, 'AJUSTE', -1).expect(409);
    await move(f, 'ENTRADA', 1).expect(201);
    await move(f, 'AJUSTE', 1).expect(201);
    await move(f, 'BAIXA', 1, employee).expect(409);
    await move(f, 'ENTRADA', 1, employee).expect(201);
    expect((await stock(f).expect(200)).body).toMatchObject({
      quantityTotal: 23,
      immediateAvailable: 20,
      filteredTotal: 4,
      damagedQuantity: 2,
      lostQuantity: 1,
    });
    await expect(
      db.$executeRaw`UPDATE itens_devolucao SET quantidade_perdida=2 WHERE devolucao_id=${id}::uuid`,
    ).rejects.toMatchObject({
      code: 'P2010',
      meta: { driverAdapterError: { cause: { originalCode: '23001' } } },
    });
  });

  it('preserva reserva em risco por atraso e nunca libera unidades por término previsto', async () => {
    const f = await fixture();
    const a = await reservation(f, -60, -30, 8);
    await issue(a, 0).expect(409);
    await issue(a, -45).expect(201);
    const b = await reservation(f, -10, 60, 6);
    expect((await stock(f).expect(200)).body).toMatchObject({
      externalQuantity: 8,
      immediateAvailable: 2,
    });
    const risk = await api('get', 'reservations/' + b.id).expect(200);
    expect(risk.body.details.reservation.risk).toMatchObject([
      { equipmentId: f.equipment, shortageQuantity: 4 },
    ]);
    await issue(b).expect(409);
    const quote = await reservation(f, 80, 100, 6, 0, false);
    const before = await api(
      'get',
      'quotes/' + quote.q.id + '/availability',
    ).expect(200);
    expect(before.body).toMatchObject({
      available: false,
      equipment: [{ operationalDeficit: 0, availableQuantity: 2 }],
    });
    await api('post', 'quotes/' + quote.q.id + '/convert-to-reservation')
      .send({})
      .expect(409);
    const late = await receive(a, [line(f, 8)]).expect(201);
    expect(
      (await api('get', 'returns/' + String(late.body.id)).expect(200)).body
        .details.record.schedule.delayLabel,
    ).toBe('Atraso na devolução');
    expect(
      (await api('get', 'reservations/' + b.id).expect(200)).body.details
        .reservation.risk,
    ).toEqual([]);
    await issue(b, 0).expect(201);
  });

  it('mantém bloqueadas vistorias integralmente avariadas ou perdidas e soma devoluções', async () => {
    const f = await fixture();
    const first = await reservation(f, -60, -40, 3);
    await issue(first, -50).expect(201);
    const firstReturn = await api('post', 'returns')
      .send({
        reservationId: first.id,
        effectiveAt: first.until.toISOString(),
        items: [line(f, 3, 3)],
      })
      .expect(201);
    const details = await api(
      'get',
      'returns/' + String(firstReturn.body.id),
    ).expect(200);
    expect(details.body.details.record.schedule.delayLabel).toBeUndefined();
    expect(details.body.details.items[0]).toMatchObject({ fit: 0, damaged: 3 });

    const second = await reservation(f, -20, 50, 5);
    await issue(second, -5).expect(201);
    await receive(second, [line(f, 0, 0, 5)]).expect(201);
    expect((await stock(f).expect(200)).body).toMatchObject({
      quantityTotal: 10,
      immediateAvailable: 2,
      damagedQuantity: 3,
      lostQuantity: 5,
      externalQuantity: 0,
      filteredTotal: 1,
    });
  });

  it('bloqueia antecipação conflitante, histórico sem saldo rastreável e reserva cancelada', async () => {
    const f = await fixture();
    const a = await reservation(f, 30, 100, 6);
    await reservation(f, -20, 10, 6);
    await issue(a, -1).expect(409);
    expect(await db.entrega.count({ where: { reservaId: a.id } })).toBe(0);
    expect(
      (await db.reserva.findUniqueOrThrow({ where: { id: a.id } })).status,
    ).toBe('CONFIRMADA');
    const bad = await fixture();
    const r = await reservation(bad, 10, 60, 4);
    await db.equipamento.update({
      where: { id: bad.equipment },
      data: { quantidadeTotal: 9 },
    });
    expect((await issue(r, -5).expect(409)).body.message).toBe(
      'handoff-history-unavailable',
    );
    await api('post', 'reservations/' + r.id + '/cancel')
      .send({})
      .expect(204);
    await issue(r).expect(409);
  });

  async function concurrent(
    lock: Prisma.Sql,
    first: () => PromiseLike<Response>,
    second: () => PromiseLike<Response>,
  ) {
    let entered!: () => void, release!: () => void;
    const ready = new Promise<void>((resolve) => {
      entered = resolve;
    });
    const done = new Promise<void>((resolve) => {
      release = resolve;
    });
    const hold = db.$transaction(
      async (tx) => {
        await tx.$queryRaw(lock);
        entered();
        await done;
      },
      { timeout: 10000 },
    );
    const work: Promise<Response>[] = [];
    async function waitFor(n: number) {
      for (let i = 0; i < 150; i++) {
        const [status] = await db.$queryRaw<
          { n: number }[]
        >`SELECT count(*)::int n FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock'`;
        if (status.n >= n) return;
        await setTimeout(20);
      }
      throw Error('Não houve sobreposição dos bloqueios.');
    }
    try {
      await Promise.race([ready, hold]);
      work.push(Promise.resolve(first()));
      await waitFor(1);
      work.push(Promise.resolve(second()));
      await waitFor(2);
    } finally {
      release();
      await hold;
    }
    return Promise.all(work);
  }
  const lockEquipment = (id: string) =>
    Prisma.sql`SELECT id FROM equipamentos WHERE id=${id}::uuid FOR UPDATE`;
  const lockReservation = (id: string) =>
    Prisma.sql`SELECT id FROM reservas WHERE id=${id}::uuid FOR UPDATE`;

  it('serializa entrega duplicada, cancelamento e devolução duplicada com bloqueios reais', async () => {
    const f = await fixture();
    const r = await reservation(f, 10, 100, 6);
    const delivered = await concurrent(
      lockReservation(r.id),
      () => issue(r, 0),
      () => issue(r, 0, employee),
    );
    expect(delivered.map((row) => row.status)).toEqual([201, 409]);
    const returned = await concurrent(
      lockReservation(r.id),
      () => receive(r, [line(f, 6)], 0),
      () => receive(r, [line(f, 6)], 0, employee),
    );
    expect(returned.map((row) => row.status)).toEqual([201, 409]);
    const other = await reservation(f, 10, 100, 6);
    const cancel = await concurrent(
      lockReservation(other.id),
      () => issue(other, 0),
      () => api('post', 'reservations/' + other.id + '/cancel').send({}),
    );
    expect(cancel.map((row) => row.status)).toEqual([201, 409]);
    expect(await db.devolucao.count({ where: { reservaId: r.id } })).toBe(1);
  });

  it('serializa entrega com baixa/desativação e devolução com nova conversão', async () => {
    const f = await fixture();
    const r = await reservation(f, 10, 60, 8);
    const race = await concurrent(
      lockEquipment(f.equipment),
      () => issue(r, 0),
      () => move(f, 'BAIXA', 3),
    );
    expect(race.map((row) => row.status)).toEqual([201, 409]);
    const open = await reservation(f, 80, 110, 10, 0, false);
    const after = await concurrent(
      lockEquipment(f.equipment),
      () => receive(r, [line(f, 7, 1, 1)], 0),
      () =>
        api('post', 'quotes/' + open.q.id + '/convert-to-reservation').send({}),
    );
    expect(after.map((row) => row.status)).toEqual([201, 409]);
    const f2 = await fixture();
    const r2 = await reservation(f2, 10, 60, 6);
    await db.kit.update({ where: { id: f2.kit }, data: { status: 'INATIVO' } });
    const status = await concurrent(
      lockEquipment(f2.equipment),
      () => issue(r2, 0),
      () => disable(f2),
    );
    expect(status.map((row) => row.status)).toEqual([201, 409]);
  });

  it('serializa entregas de reservas distintas e entrega antecipada com conversão', async () => {
    const f = await fixture();
    const earlier = await reservation(f, 10, 50, 7);
    const later = await reservation(f, 60, 100, 7);
    const deliveries = await concurrent(
      lockEquipment(f.equipment),
      () => issue(earlier, 0),
      () => issue(later, 0, employee),
    );
    expect(deliveries.map((row) => row.status)).toEqual([201, 409]);
    expect((await stock(f)).body.immediateAvailable).toBe(3);
    expect(await db.entrega.count({ where: { reservaId: later.id } })).toBe(0);

    const movementFixture = await fixture();
    const committed = await reservation(movementFixture, 10, 50, 8);
    const movementAndDelivery = await concurrent(
      lockEquipment(movementFixture.equipment),
      () => move(movementFixture, 'BAIXA', 3, employee),
      () => issue(committed, 0),
    );
    expect(movementAndDelivery.map(({ status }) => status)).toEqual([409, 201]);
    expect((await stock(movementFixture)).body).toMatchObject({
      quantityTotal: 10,
      externalQuantity: 8,
    });

    for (const conversionFirst of [false, true]) {
      const g = await fixture();
      const future = await reservation(g, 30, 60, 6);
      const quote = await reservation(g, 5, 20, 6, 0, false);
      const deliver = () => issue(future, 0);
      const convert = () =>
        api('post', 'quotes/' + quote.q.id + '/convert-to-reservation').send(
          {},
        );
      const outcomes = await concurrent(
        lockEquipment(g.equipment),
        conversionFirst ? convert : deliver,
        conversionFirst ? deliver : convert,
      );
      expect(outcomes.map((row) => row.status)).toEqual([201, 409]);
      expect(await db.entrega.count({ where: { reservaId: future.id } })).toBe(
        conversionFirst ? 0 : 1,
      );
    }
  });

  it('libera somente unidades aptas em devolução concorrente com entrega ou baixa', async () => {
    for (const damaged of [0, 2]) {
      const f = await fixture();
      const earlier = await reservation(f, 10, 50, 8);
      const later = await reservation(f, 60, 100, 9);
      await issue(earlier).expect(201);
      const outcomes = await concurrent(
        lockEquipment(f.equipment),
        () => receive(earlier, [line(f, 8, damaged)], 0),
        () => issue(later, 0),
      );
      expect(outcomes.map((row) => row.status)).toEqual([
        201,
        damaged ? 409 : 201,
      ]);
      const state = (await stock(f)).body;
      expect(state.damagedQuantity).toBe(damaged);
      expect(state.externalQuantity).toBe(damaged ? 0 : 9);
    }
    const f = await fixture();
    const r = await reservation(f, 10, 50, 8);
    await issue(r).expect(201);
    const loss = await concurrent(
      lockEquipment(f.equipment),
      () => receive(r, [line(f, 7, 0, 1)], 0),
      () => move(f, 'BAIXA', 1),
    );
    expect(loss.map((row) => row.status)).toEqual([201, 409]);
    expect(loss[1].body.message).toBe('equipment-incident-pending');
    expect((await stock(f)).body).toMatchObject({
      quantityTotal: 10,
      lostQuantity: 1,
    });
  });

  it('mantém a situação e o histórico quando o PostgreSQL falha ao inserir itens ou mudar a reserva', async () => {
    const f = await fixture();
    const r = await reservation(f, 10, 50, 6);
    const setMarker = (observacoes: string | null) =>
      db.reserva.update({ where: { id: r.id }, data: { observacoes } });

    await db.$executeRaw`CREATE FUNCTION test_handoff_09_rollback() RETURNS trigger
      LANGUAGE plpgsql AS $function$
      DECLARE marker text;
      BEGIN
        IF TG_TABLE_NAME = 'reservas' THEN
          IF OLD.status <> NEW.status AND OLD.observacoes = 'test-handoff-status' THEN
            RAISE EXCEPTION 'Falha de teste na mudança de situação';
          END IF;
        ELSIF TG_TABLE_NAME = 'itens_entrega' THEN
          SELECT r.observacoes INTO marker FROM reservas r
          JOIN entregas e ON e.reserva_id = r.id WHERE e.id = NEW.entrega_id;
        ELSE
          SELECT r.observacoes INTO marker FROM reservas r
          JOIN devolucoes d ON d.reserva_id = r.id WHERE d.id = NEW.devolucao_id;
        END IF;
        IF marker = 'test-handoff-items' THEN
          RAISE EXCEPTION 'Falha de teste na gravação de itens';
        END IF;
        RETURN NEW;
      END;
      $function$`;
    try {
      await db.$executeRaw`CREATE TRIGGER test_handoff_09_delivery
        BEFORE INSERT ON itens_entrega FOR EACH ROW EXECUTE FUNCTION test_handoff_09_rollback()`;
      await db.$executeRaw`CREATE TRIGGER test_handoff_09_return
        BEFORE INSERT ON itens_devolucao FOR EACH ROW EXECUTE FUNCTION test_handoff_09_rollback()`;
      await db.$executeRaw`CREATE TRIGGER test_handoff_09_status
        BEFORE UPDATE ON reservas FOR EACH ROW EXECUTE FUNCTION test_handoff_09_rollback()`;
      for (const marker of ['test-handoff-items', 'test-handoff-status']) {
        await setMarker(marker);
        await issue(r).expect(500);
        expect(await db.entrega.count({ where: { reservaId: r.id } })).toBe(0);
        expect(
          (await db.reserva.findUniqueOrThrow({ where: { id: r.id } })).status,
        ).toBe('CONFIRMADA');
      }
      await setMarker(null);
      await issue(r).expect(201);
      for (const marker of ['test-handoff-items', 'test-handoff-status']) {
        await setMarker(marker);
        await receive(r, [line(f, 5, 0, 1)]).expect(500);
        expect(await db.devolucao.count({ where: { reservaId: r.id } })).toBe(
          0,
        );
        expect(
          (await db.reserva.findUniqueOrThrow({ where: { id: r.id } })).status,
        ).toBe('EM_ANDAMENTO');
        expect((await stock(f)).body).toMatchObject({
          externalQuantity: 6,
          lostQuantity: 0,
        });
      }
    } finally {
      await db.$executeRaw`DROP TRIGGER IF EXISTS test_handoff_09_delivery ON itens_entrega`;
      await db.$executeRaw`DROP TRIGGER IF EXISTS test_handoff_09_return ON itens_devolucao`;
      await db.$executeRaw`DROP TRIGGER IF EXISTS test_handoff_09_status ON reservas`;
      await db.$executeRaw`DROP FUNCTION test_handoff_09_rollback()`;
    }
    await receive(r, [line(f, 5, 0, 1)]).expect(201);
  });

  it('protege diretamente vínculo e unicidade no PostgreSQL', async () => {
    const f = await fixture(),
      r = await reservation(f, 10, 40, 4),
      other = await reservation(f, 40, 70, 4);
    const wrong = await fixture(10, foreign);
    const foreignKey = {
      code: 'P2010',
      meta: { driverAdapterError: { cause: { originalCode: '23503' } } },
    };
    await expect(db.$executeRaw`INSERT INTO devolucoes(empresa_id,reserva_id,registrado_por_id,data_devolucao)
      VALUES (${f.empresaId}::uuid,${r.id}::uuid,${admin.id}::uuid,now())`).rejects.toMatchObject(
      foreignKey,
    );
    const delivery = await issue(r).expect(201);
    const id = delivery.body.id as string;
    await expect(db.$executeRaw`INSERT INTO itens_entrega(empresa_id,entrega_id,item_reserva_id,quantidade_entregue)
      VALUES (${f.empresaId}::uuid,${id}::uuid,${other.items[0].itemId}::uuid,4)`).rejects.toMatchObject(
      foreignKey,
    );
    await expect(db.$executeRaw`INSERT INTO entregas(empresa_id,reserva_id,registrado_por_id,data_entrega,responsavel_recebimento)
      VALUES (${wrong.empresaId}::uuid,${other.id}::uuid,${foreign.id}::uuid,now(),'Teste')`).rejects.toMatchObject(
      foreignKey,
    );
    await expect(
      db.entrega.create({
        data: {
          empresaId: f.empresaId,
          reservaId: r.id,
          registradoPorId: admin.id,
          dataEntrega: new Date(),
          responsavelRecebimento: 'Teste',
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
    const ret = await receive(r, [line(f, 4)]).expect(201);
    await expect(db.$executeRaw`INSERT INTO itens_devolucao(empresa_id,devolucao_id,equipamento_id,quantidade_devolvida)
      VALUES (${f.empresaId}::uuid,${ret.body.id as string}::uuid,${wrong.equipment}::uuid,4)`).rejects.toMatchObject(
      foreignKey,
    );
    const sameReturn = ret.body.id as string;
    await expect(
      db.devolucao.create({
        data: {
          empresaId: f.empresaId,
          reservaId: r.id,
          registradoPorId: admin.id,
          dataDevolucao: new Date(),
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
    const checkConstraint = {
      code: 'P2010',
      meta: { driverAdapterError: { cause: { originalCode: '23514' } } },
    };
    for (const [returned, damaged, lost] of [
      [5, 0, -1],
      [4, 5, 0],
      [4, 1, 0],
      [3, 0, 1],
    ]) {
      await expect(db.$executeRaw`INSERT INTO itens_devolucao
        (empresa_id,devolucao_id,equipamento_id,quantidade_devolvida,quantidade_avariada,quantidade_perdida)
        VALUES (${f.empresaId}::uuid,${sameReturn}::uuid,${f.equipment}::uuid,${returned},${damaged},${lost})`).rejects.toMatchObject(
        checkConstraint,
      );
    }
    await expect(db.$executeRaw`INSERT INTO itens_devolucao
      (empresa_id,devolucao_id,equipamento_id,quantidade_devolvida)
      VALUES (${f.empresaId}::uuid,${sameReturn}::uuid,${f.equipment}::uuid,4)`).rejects.toMatchObject(
      {
        code: 'P2010',
        meta: { driverAdapterError: { cause: { originalCode: '23505' } } },
      },
    );
  });
});
