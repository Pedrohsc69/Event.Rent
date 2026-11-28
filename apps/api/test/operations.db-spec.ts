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
import {
  operationalWindows,
  peakCommitted,
} from '../src/modules/reservations/availability';

const gate =
  process.env.EVENTRENT_IDENTITY_DB_TEST === '1' ? describe : describe.skip;
const time = (minutes: number) => new Date(Date.now() + minutes * 60000);
type Actor = { companyId: string; userId: string; access: string };
gate('Tratamento operacional no PostgreSQL', () => {
  let app: INestApplication,
    db: PrismaService,
    admin: Actor,
    staff: Actor,
    foreign: Actor;
  const api = (
    method: 'get' | 'post' | 'patch',
    path: string,
    actor = admin,
  ) => {
    const client = request(app.getHttpServer());
    return client[method]('/api/' + path).set(
      'Authorization',
      'Bearer ' + actor.access,
    );
  };
  beforeAll(async () => {
    if (
      !/^\/eventrent_identity_test_[a-z0-9_]+$/.test(
        new URL(process.env.DATABASE_URL ?? '').pathname,
      )
    )
      throw Error('Use um banco descartável para os testes operacionais.');
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication({ logger: false });
    configureApp(app, 'http://localhost:3000');
    await app.init();
    db = app.get(PrismaService);
    const company = () =>
      db.empresa.create({
        data: {
          nome: 'Empresa operações',
          cnpj: randomBytes(7).toString('hex'),
        },
      });
    const [a, b] = await Promise.all([company(), company()]);
    const password = 'senha de teste operacional',
      senhaHash = await hashPassword(password);
    async function actor(
      companyId: string,
      perfil: 'ADMINISTRADOR' | 'FUNCIONARIO',
    ) {
      const email = randomUUID() + '@example.com';
      const user = await db.usuario.create({
        data: {
          empresaId: companyId,
          perfil,
          nome: 'Pessoa teste',
          email,
          senhaHash,
          deveAlterarSenha: false,
        },
      });
      const result = await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email, password })
        .expect(200);
      return {
        companyId,
        userId: user.id,
        access: result.body.accessToken as string,
      };
    }
    admin = await actor(a.id, 'ADMINISTRADOR');
    staff = await actor(a.id, 'FUNCIONARIO');
    foreign = await actor(b.id, 'ADMINISTRADOR');
  });
  afterAll(async () => {
    await app?.close();
  });

  async function fixture(stock = 10, actor = admin) {
    const empresaId = actor.companyId,
      nome = 'Operação ' + randomBytes(5).toString('hex');
    const category = await db.categoria.create({ data: { empresaId, nome } });
    const customer = await db.cliente.create({
      data: {
        empresaId,
        nome,
        tipo: 'PESSOA_FISICA',
        documento: randomBytes(5).toString('hex'),
      },
    });
    const equipment = await db.equipamento.create({
      data: {
        empresaId,
        nome,
        categoriaId: category.id,
        descricao: 'Material',
        quantidadeTotal: stock,
        valorDiaria: 100,
        criadoEm: time(-1440),
      },
    });
    await db.movimentacaoEstoque.create({
      data: {
        empresaId,
        registradoPorId: actor.userId,
        equipamentoId: equipment.id,
        tipo: 'ENTRADA',
        quantidade: stock,
        motivo: 'Saldo inicial',
        criadoEm: equipment.criadoEm,
      },
    });
    return { empresaId, equipment: equipment.id, customer: customer.id, nome };
  }
  type Fixture = Awaited<ReturnType<typeof fixture>>;
  async function reservation(
    f: Fixture,
    n: number,
    from = -30,
    until = 30,
    converted = true,
  ) {
    const { empresaId } = f,
      dataInicio = time(from),
      dataFim = time(until);
    const event = await db.evento.create({
      data: {
        empresaId,
        clienteId: f.customer,
        nome: f.nome,
        dataInicio,
        dataFim,
      },
    });
    const total = n * 100;
    const quote = await db.orcamento.create({
      data: {
        empresaId,
        clienteId: f.customer,
        eventoId: event.id,
        dataInicioLocacao: dataInicio,
        dataFimLocacao: dataFim,
        numeroDiarias: 1,
        valorTotal: total,
        status: 'APROVADO',
      },
    });
    const line = {
      empresaId,
      tipoItem: 'EQUIPAMENTO' as const,
      equipamentoId: f.equipment,
      descricaoItem: f.nome,
      quantidade: n,
      valorDiaria: 100,
      numeroDiarias: 1,
      valorTotal: total,
    };
    const item = await db.itemOrcamento.create({
      data: { ...line, orcamentoId: quote.id },
    });
    if (!converted)
      return { id: quote.id, item: item.id, deadline: dataFim, n };
    const r = await db.reserva.create({
      data: {
        empresaId,
        orcamentoId: quote.id,
        dataInicio,
        dataFim,
        numeroDiarias: 1,
        valorTotal: total,
        criadoEm: time(-1000),
      },
    });
    const rItem = await db.itemReserva.create({
      data: { ...line, reservaId: r.id, itemOrcamentoId: item.id },
    });
    return { id: r.id, item: rItem.id, deadline: dataFim, n };
  }
  type Reservation = Awaited<ReturnType<typeof reservation>>;
  const deliver = (r: Reservation, at = time(-2)) =>
    api('post', 'deliveries').send({
      reservationId: r.id,
      receivedBy: 'Responsável',
      effectiveAt: at.toISOString(),
      items: [{ itemId: r.item, quantity: r.n }],
    });
  const receive = (
    f: Fixture,
    r: Reservation,
    damaged: number,
    lost: number,
    at = new Date(),
    reconciliation?: unknown,
  ) =>
    api('post', 'returns', staff).send({
      reservationId: r.id,
      effectiveAt: at.toISOString(),
      reconciliation,
      items: [
        {
          equipmentId: f.equipment,
          returned: r.n - lost,
          damaged,
          lost,
          damageDescription: damaged ? 'Gabinete trincado' : undefined,
          lossDescription: lost ? 'Extravio' : undefined,
        },
      ],
    });
  const report = (
    f: Fixture,
    r: Reservation,
    type: string,
    quantity?: number,
    actor = staff,
  ) =>
    api('post', 'incidents', actor).send({
      reservationId: r.id,
      type,
      equipmentId: type === 'ATRASO' ? undefined : f.equipment,
      quantity,
      description: 'Relato antes da vistoria',
    });
  const stock = async (f: Fixture) =>
    (
      await api('get', 'equipment/' + f.equipment + '/stock-movements').expect(
        200,
      )
    ).body;
  const idOf = (out: Response) => out.body.id as string;
  const getIncidents = (f: Fixture, r: Reservation) =>
    db.ocorrencia.findMany({
      where: { empresaId: f.empresaId, reservaId: r.id },
    });
  const maintenance = (
    f: Fixture,
    quantity: number,
    incidentId?: string,
    actor = staff,
  ) =>
    api('post', 'maintenance', actor).send({
      equipmentId: f.equipment,
      incidentId,
      quantity,
      description: 'Reparo técnico',
    });
  const complete = (
    id: string,
    recovered: number,
    unrecoverable: number,
    effectiveAt = new Date(),
  ) =>
    api('post', 'maintenance/' + id + '/complete', staff).send({
      recovered,
      unrecoverable,
      costCents: 0,
      effectiveAt: effectiveAt.toISOString(),
    });
  const writeOff = (
    kind: 'incidents' | 'maintenance',
    id: string,
    quantity: number,
    actor = admin,
  ) =>
    api('post', kind + '/' + id + '/write-off', actor).send({
      quantity,
      reason: 'Baixa comprovada',
    });

  it('o Dashboard sinaliza devoluções atrasadas durante a posse e limpa o alerta na devolução', async () => {
    const f = await fixture(),
      r = await reservation(f, 2, -45, -15);
    const dashboard = async () =>
      (await api('get', 'dashboard').expect(200)).body;
    const before = await dashboard();
    expect(before.pending.missedDeliveries).toBe(1);
    await deliver(r, time(-20)).expect(201);
    const afterDelivery = await dashboard();
    expect(afterDelivery.pending).toMatchObject({
      overdueReturns: before.pending.overdueReturns + 1,
      missedDeliveries: before.pending.missedDeliveries - 1,
    });
    expect(afterDelivery.stock.external).toBe(before.stock.external + 2);
    await receive(f, r, 0, 0).expect(201);
    const afterReturn = await dashboard();
    expect(afterReturn.pending.overdueReturns).toBe(
      before.pending.overdueReturns,
    );
    expect(afterReturn.stock.external).toBe(before.stock.external);
    expect(afterReturn.reservationStatus.FINALIZADA).toBe(
      before.reservationStatus.FINALIZADA + 1,
    );
  });

  it('concilia relatos compatíveis, exige decisão em divergências e registra avaria e perda atomicamente', async () => {
    const f = await fixture(),
      r = await reservation(f, 8);
    await report(f, r, 'AVARIA', 3).expect(409);
    await deliver(r).expect(201);
    await report(f, r, 'ATRASO').expect(409);
    await report(f, r, 'PERDA', 9).expect(409);
    const matching = idOf(await report(f, r, 'AVARIA', 3).expect(201));
    const divergent = idOf(await report(f, r, 'PERDA', 1).expect(201));
    await api('post', 'incidents/' + divergent + '/charges')
      .send({ description: 'Preliminar', valueCents: 100 })
      .expect(409);
    await maintenance(f, 1, matching).expect(409);
    expect(await stock(f)).toMatchObject({
      externalQuantity: 8,
      damagedQuantity: 0,
      lostQuantity: 0,
      immediateAvailable: 2,
    });
    await receive(f, r, 3, 2).expect(409);
    expect(await db.devolucao.count({ where: { reservaId: r.id } })).toBe(0);
    expect(
      (await db.reserva.findUniqueOrThrow({ where: { id: r.id } })).status,
    ).toBe('EM_ANDAMENTO');
    await receive(f, r, 3, 2, new Date(), [
      {
        incidentId: divergent,
        decision: 'discard',
        reason: 'Vistoria encontrou duas unidades ausentes.',
      },
    ]).expect(201);
    const rows = await getIncidents(f, r);
    expect(rows).toHaveLength(3);
    expect(rows.find((i) => i.id === matching)).toMatchObject({
      origem: 'PRELIMINAR',
      status: 'PENDENTE',
      descricao: 'Relato antes da vistoria',
      itemDevolucaoId: expect.any(String),
    });
    expect(rows.find((i) => i.id === divergent)).toMatchObject({
      status: 'DESCARTADA',
      confirmadoEm: null,
    });
    expect(rows.find((i) => i.origem === 'VISTORIA')).toMatchObject({
      tipo: 'PERDA',
      quantidadeAfetada: 2,
    });
    expect(await stock(f)).toMatchObject({
      externalQuantity: 0,
      damagedQuantity: 3,
      lostQuantity: 2,
      immediateAvailable: 5,
      quantityTotal: 10,
    });
    expect(
      (await db.reserva.findUniqueOrThrow({ where: { id: r.id } })).status,
    ).toBe('FINALIZADA');
  });

  it('preserva o relato escolhido quando há múltiplos preliminares e bloqueia duplicação definitiva', async () => {
    const f = await fixture(),
      r = await reservation(f, 5);
    await deliver(r).expect(201);
    const first = idOf(await report(f, r, 'AVARIA', 2).expect(201));
    const second = idOf(await report(f, r, 'AVARIA', 2).expect(201));
    const both = [
      { incidentId: first, decision: 'confirm' },
      { incidentId: second, decision: 'confirm' },
    ];
    await receive(f, r, 2, 0, new Date(), both).expect(409);
    await receive(f, r, 2, 0, new Date(), [
      both[0],
      {
        incidentId: second,
        decision: 'discard',
        reason: 'Relato duplicado da mesma avaria.',
      },
    ]).expect(201);
    const rows = await getIncidents(f, r);
    expect(rows.filter((i) => i.confirmadoEm)).toHaveLength(1);
    expect(rows.find((i) => i.id === first)?.confirmadoEm).toBeInstanceOf(Date);
    expect(rows.find((i) => i.id === second)?.status).toBe('DESCARTADA');
    await receive(f, r, 2, 0).expect(409);
  });

  it('trata atraso efetivo, correção cronológica e cobranças sem alterar o contrato', async () => {
    const f = await fixture(),
      r = await reservation(f, 4, -60, -30);
    await deliver(r, time(-40)).expect(201);
    const ret = idOf(await receive(f, r, 0, 0, r.deadline).expect(201));
    expect(await getIncidents(f, r)).toHaveLength(0);
    await api('patch', 'returns/' + ret, staff)
      .send({ effectiveAt: time(-28).toISOString() })
      .expect(204);
    const [delay] = await getIncidents(f, r);
    expect(delay.tipo).toBe('ATRASO');
    await api('post', 'incidents/' + delay.id + '/resolve', staff)
      .send({ reason: 'Contato registrado.' })
      .expect(204);
    const charge = idOf(
      await api('post', 'incidents/' + delay.id + '/charges', staff)
        .send({ description: 'Valor adicional', valueCents: 1650 })
        .expect(201),
    );
    const second = idOf(
      await api('post', 'incidents/' + delay.id + '/charges')
        .send({ description: 'Complemento', valueCents: 1500 })
        .expect(201),
    );
    await api('post', 'additional-charges/' + charge + '/cancel', staff)
      .send({ reason: 'Revisão' })
      .expect(403);
    const before = (await api('get', 'reservations/' + r.id).expect(200)).body
      .details;
    expect(before.reservation.totalCents).toBe(40000);
    expect(before.operational).toMatchObject({
      activeChargesCents: 3150,
      operationTotalCents: 43150,
    });
    const cancel = () =>
      api('post', 'additional-charges/' + charge + '/cancel').send({
        reason: 'Valor revisado',
      });
    const outcomes = await blockedRace(
      Prisma.sql`SELECT id FROM reservas WHERE id=${r.id}::uuid FOR UPDATE`,
      cancel,
      cancel,
    );
    expect(outcomes.map((x) => x.status)).toEqual([204, 409]);
    expect(
      (await api('get', 'additional-charges/' + charge).expect(200)).body
        .details,
    ).toMatchObject({
      status: 'CANCELADA',
      valueCents: 1650,
      cancellationReason: 'Valor revisado',
    });
    await api('get', 'additional-charges/' + second, foreign).expect(404);
    const after = (await api('get', 'reservations/' + r.id).expect(200)).body
      .details;
    expect(after.operational).toMatchObject({
      activeChargesCents: 1500,
      operationTotalCents: 41500,
    });
    await api('patch', 'returns/' + ret)
      .send({ effectiveAt: r.deadline.toISOString() })
      .expect(409);
  });

  it('move bloqueios de avaria para manutenção parcial, aplica reparo e baixa sem dupla contagem', async () => {
    const f = await fixture(),
      r = await reservation(f, 6);
    await deliver(r).expect(201);
    const ret = idOf(await receive(f, r, 5, 0).expect(201));
    const [damage] = await getIncidents(f, r);
    const a = idOf(await maintenance(f, 2, damage.id).expect(201));
    expect(await stock(f)).toMatchObject({
      damagedQuantity: 3,
      maintenanceQuantity: 2,
      immediateAvailable: 5,
    });
    const b = idOf(await maintenance(f, 3, damage.id).expect(201));
    await maintenance(f, 1, damage.id).expect(409);
    await api('patch', 'maintenance/' + b, staff)
      .send({ description: 'Inspeção e reparo' })
      .expect(204);
    await api('patch', 'maintenance/' + b)
      .send({ quantity: 1 })
      .expect(400);
    await complete(a, 1, 0).expect(409);
    await complete(a, 1, 1, time(-10)).expect(400);
    await complete(a, 1, 1).expect(200);
    await complete(a, 1, 1).expect(409);
    expect(await stock(f)).toMatchObject({
      damagedQuantity: 0,
      maintenanceQuantity: 3,
      unrecoverableQuantity: 1,
      immediateAvailable: 6,
    });
    expect(
      (await api('get', 'maintenance/' + a, staff).expect(200)).body.details
        .permissions.writeOff,
    ).toBe(true);
    const result = await writeOff('maintenance', a, 1, staff).expect(201);
    expect(await stock(f)).toMatchObject({
      quantityTotal: 9,
      maintenanceQuantity: 3,
      unrecoverableQuantity: 0,
      immediateAvailable: 6,
    });
    const movement = await db.movimentacaoEstoque.findUniqueOrThrow({
      where: { id: result.body.movementId as string },
    });
    expect(movement).toMatchObject({
      ocorrenciaId: damage.id,
      quantidade: 1,
      tipo: 'BAIXA',
      registradoPorId: staff.userId,
    });
    await complete(b, 3, 0).expect(200);
    expect(
      (await api('get', 'incidents/' + damage.id).expect(200)).body.details,
    ).toMatchObject({
      status: 'RESOLVIDA',
      balance: { pending: 0, recovered: 4, writtenOff: 1 },
    });
    await api('patch', 'returns/' + ret)
      .send({ effectiveAt: new Date().toISOString() })
      .expect(409);
    expect(await stock(f)).toMatchObject({
      quantityTotal: 9,
      immediateAvailable: 9,
    });
  });

  it('recupera perdas aptas, transfere com avaria e baixa unidades sem entrada fictícia', async () => {
    const f = await fixture(),
      r = await reservation(f, 8);
    await deliver(r).expect(201);
    await receive(f, r, 0, 5).expect(201);
    const [loss] = await getIncidents(f, r);
    const recover = (quantity: number, damaged: boolean) =>
      api('post', 'incidents/' + loss.id + '/recover', staff).send({
        quantity,
        damaged,
        reason: 'Localizadas',
        damageDescription: damaged ? 'Conector quebrado' : undefined,
      });
    await recover(1, false).expect(201);
    expect(await stock(f)).toMatchObject({
      quantityTotal: 10,
      lostQuantity: 4,
      immediateAvailable: 6,
    });
    const transfer = await recover(2, true).expect(201);
    expect(await stock(f)).toMatchObject({
      quantityTotal: 10,
      lostQuantity: 2,
      damagedQuantity: 2,
      immediateAvailable: 6,
    });
    const destination = (
      await api(
        'get',
        'incidents/' + (transfer.body.destinationId as string),
      ).expect(200)
    ).body.details;
    expect(destination).toMatchObject({
      origin: 'RECUPERACAO_COM_AVARIA',
      type: 'AVARIA',
      balance: { pending: 2 },
      transferFrom: loss.id,
    });
    await writeOff('incidents', loss.id, 2).expect(201);
    await recover(1, false).expect(409);
    expect(await stock(f)).toMatchObject({
      quantityTotal: 8,
      lostQuantity: 0,
      damagedQuantity: 2,
      immediateAvailable: 6,
      filteredTotal: 2,
    });
    expect(
      (await api('get', 'incidents/' + loss.id).expect(200)).body.details,
    ).toMatchObject({
      status: 'RESOLVIDA',
      balance: { pending: 0, recovered: 1, transferred: 2, writtenOff: 2 },
    });
  });

  it('respeita reservas em manutenção independente e preserva reservas afetadas por perdas reais', async () => {
    const f = await fixture(),
      r = await reservation(f, 7, -30, 30);
    const future = await reservation(f, 9, 40, 80);
    await maintenance(f, 2).expect(409);
    await deliver(r).expect(201);
    await receive(f, r, 0, 4).expect(201);
    const [loss] = await getIncidents(f, r);
    const report = (await api('get', 'reservations/' + future.id).expect(200))
      .body.details.reservation;
    expect(report).toMatchObject({
      situation: { tone: 'reserved' },
      risk: [{ equipmentId: f.equipment, shortageQuantity: 3 }],
    });
    await writeOff('incidents', loss.id, 2).expect(201);
    const updated = (await api('get', 'reservations/' + future.id).expect(200))
      .body.details.reservation;
    expect(updated.risk).toMatchObject([
      { equipmentId: f.equipment, shortageQuantity: 3 },
    ]);
    expect(await stock(f)).toMatchObject({
      quantityTotal: 8,
      lostQuantity: 2,
      immediateAvailable: 6,
    });
    const separate = await fixture();
    const id = idOf(await maintenance(separate, 4).expect(201));
    await complete(id, 2, 2).expect(200);
    const result = await writeOff('maintenance', id, 2).expect(201);
    const movement = await db.movimentacaoEstoque.findUniqueOrThrow({
      where: { id: result.body.movementId as string },
      include: { regularizacao: true },
    });
    expect(movement).toMatchObject({
      ocorrenciaId: null,
      regularizacao: { manutencaoId: id },
    });
    expect(await stock(separate)).toMatchObject({
      quantityTotal: 8,
      immediateAvailable: 8,
      unrecoverableQuantity: 0,
    });
  });

  it('reconstrói os intervalos históricos de avaria, manutenção e reparo', async () => {
    const f = await fixture(),
      r = await reservation(f, 6, -80, 40);
    const begin = time(-30);
    await deliver(r, time(-40)).expect(201);
    await receive(f, r, 3, 0, begin).expect(201);
    const [damage] = await getIncidents(f, r);
    const id = idOf(await maintenance(f, 2, damage.id).expect(201));
    const start = (await db.manutencao.findUniqueOrThrow({ where: { id } }))
      .dataInicio;
    await setTimeout(15);
    const end = new Date();
    await complete(id, 1, 1, end).expect(200);
    const windows = await operationalWindows(
      db,
      f.empresaId,
      [f.equipment],
      begin,
      new Date(end.getTime() + 1),
      new Date(),
      'history',
    );
    expect(peakCommitted(windows, begin, start)).toBe(3n);
    expect(peakCommitted(windows, start, end)).toBe(3n);
    expect(peakCommitted(windows, end, new Date(end.getTime() + 1))).toBe(2n);
    expect(windows.filter((item) => item.kind === 'maintenance')).toMatchObject(
      [{ id: f.equipment, start, end, quantity: 2n }],
    );
  });

  it('valida escopo, campos imutáveis e contexto autenticado', async () => {
    const f = await fixture(),
      r = await reservation(f, 5);
    const other = await fixture(10, foreign);
    await deliver(r).expect(201);
    await report(f, r, 'PERDA', 1, foreign).expect(404);
    await report(other, r, 'AVARIA', 1).expect(404);
    await receive(f, r, 2, 0).expect(201);
    const [damage] = await getIncidents(f, r);
    await api('patch', 'incidents/' + damage.id, foreign)
      .send({ note: 'externo' })
      .expect(404);
    await api('patch', 'incidents/' + damage.id)
      .send({ quantity: 8, empresaId: foreign.companyId })
      .expect(400);
    await api('patch', 'incidents/' + damage.id, staff)
      .send({ note: 'Laudo recebido', estimatedCostCents: 12345 })
      .expect(204);
    const result = (await api('get', 'incidents/' + damage.id).expect(200)).body
      .details;
    expect(result).toMatchObject({
      description: 'Gabinete trincado',
      estimatedCostCents: 12345,
      annotations: [{ text: 'Laudo recebido', registeredById: staff.userId }],
    });
    const id = idOf(await maintenance(f, 1, damage.id).expect(201));
    await api('get', 'maintenance/' + id, foreign).expect(404);
    await api('get', 'incidents/' + damage.id, foreign).expect(404);
    await api('get', 'incidents', { ...admin, access: 'inválido' }).expect(401);
    await request(app.getHttpServer()).get('/api/maintenance').expect(401);
  });

  async function blockedRace(
    lock: Prisma.Sql,
    first: () => PromiseLike<Response>,
    second: () => PromiseLike<Response>,
  ) {
    let acquired!: () => void, release!: () => void;
    const ready = new Promise<void>((resolve) => {
      acquired = resolve;
    });
    const resume = new Promise<void>((resolve) => {
      release = resolve;
    });
    const blocker = db.$transaction(
      async (tx) => {
        await tx.$queryRaw(lock);
        acquired();
        await resume;
      },
      { timeout: 10000 },
    );
    const replies: Promise<Response>[] = [];
    async function waitFor(n: number) {
      for (let attempt = 0; attempt < 150; attempt++) {
        const [row] = await db.$queryRaw<
          { n: number }[]
        >`SELECT count(*)::int n FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock'`;
        if (row.n >= n) return;
        await setTimeout(20);
      }
      throw Error('Concorrência sem bloqueio observado.');
    }
    try {
      await Promise.race([ready, blocker]);
      replies.push(Promise.resolve(first()));
      await waitFor(1);
      replies.push(Promise.resolve(second()));
      await waitFor(2);
    } finally {
      release();
      await blocker;
    }
    return Promise.all(replies);
  }

  it('serializa alocação e recuperação pelo mesmo saldo', async () => {
    const f = await fixture(),
      r = await reservation(f, 8);
    await deliver(r).expect(201);
    await receive(f, r, 3, 3).expect(201);
    const rows = await getIncidents(f, r);
    const damage = rows.find((item) => item.tipo === 'AVARIA')!,
      loss = rows.find((item) => item.tipo === 'PERDA')!;
    const lock = Prisma.sql`SELECT id FROM reservas WHERE id=${r.id}::uuid FOR UPDATE`;
    const allocated = await blockedRace(
      lock,
      () => maintenance(f, 2, damage.id),
      () => maintenance(f, 2, damage.id),
    );
    expect(allocated.map((item) => item.status)).toEqual([201, 409]);
    const recovered = await blockedRace(
      lock,
      () =>
        api('post', 'incidents/' + loss.id + '/recover', staff).send({
          quantity: 2,
          damaged: false,
          reason: 'Achado',
        }),
      () => writeOff('incidents', loss.id, 2),
    );
    expect(recovered.map((item) => item.status)).toEqual([201, 409]);
    expect(await stock(f)).toMatchObject({
      damagedQuantity: 1,
      maintenanceQuantity: 2,
      lostQuantity: 1,
      quantityTotal: 10,
    });
  });

  it('serializa devoluções duplicadas e devolução concorrente com relato preliminar', async () => {
    const f = await fixture(),
      r = await reservation(f, 5);
    await deliver(r).expect(201);
    const key = Prisma.sql`SELECT id FROM reservas WHERE id=${r.id}::uuid FOR UPDATE`;
    const calls = await blockedRace(
      key,
      () => receive(f, r, 1, 1),
      () => receive(f, r, 1, 1),
    );
    expect(calls.map((item) => item.status)).toEqual([201, 409]);
    expect(await getIncidents(f, r)).toHaveLength(2);
    const a = await fixture(),
      returnFirst = await reservation(a, 6);
    await deliver(returnFirst).expect(201);
    const returned = await blockedRace(
      Prisma.sql`SELECT id FROM reservas WHERE id=${returnFirst.id}::uuid FOR UPDATE`,
      () => receive(a, returnFirst, 1, 0),
      () => report(a, returnFirst, 'AVARIA', 1),
    );
    expect(returned.map((item) => item.status)).toEqual([201, 409]);
    expect(
      (await getIncidents(a, returnFirst)).map((row) => row.origem),
    ).toEqual(['VISTORIA']);
    const b = await fixture(),
      reportFirst = await reservation(b, 6);
    await deliver(reportFirst).expect(201);
    const reported = await blockedRace(
      Prisma.sql`SELECT id FROM reservas WHERE id=${reportFirst.id}::uuid FOR UPDATE`,
      () => report(b, reportFirst, 'AVARIA', 1),
      () => receive(b, reportFirst, 1, 0),
    );
    expect(reported.map((item) => item.status)).toEqual([201, 201]);
    expect(await getIncidents(b, reportFirst)).toMatchObject([
      { origem: 'PRELIMINAR', confirmadoEm: expect.any(Date) },
    ]);
  });

  const equipmentLock = (f: Fixture) =>
    Prisma.sql`SELECT id FROM equipamentos WHERE id=${f.equipment}::uuid FOR UPDATE`;
  const reduction = (f: Fixture, quantity: number) =>
    api('post', 'equipment/' + f.equipment + '/stock-movements').send({
      type: 'BAIXA',
      quantity,
      reason: 'Baixa manual',
    });
  const deactivation = (f: Fixture) =>
    api('patch', 'equipment/' + f.equipment + '/status', staff).send({
      status: 'INATIVO',
    });

  it('observa bloqueio concorrente de entradas e baixas manuais dos dois perfis', async () => {
    const f = await fixture();
    const move = (actor: Actor, type: string, quantity: number) =>
      api('post', 'equipment/' + f.equipment + '/stock-movements', actor).send({
        type,
        quantity,
        reason: 'Disputa de estoque',
      });
    const entries = await blockedRace(
      equipmentLock(f),
      () => move(admin, 'ENTRADA', 1),
      () => move(staff, 'ENTRADA', 2),
    );
    expect(entries.map(({ status }) => status)).toEqual([201, 201]);
    const reductions = await blockedRace(
      equipmentLock(f),
      () => move(staff, 'BAIXA', 8),
      () => move(admin, 'BAIXA', 8),
    );
    expect(reductions.map(({ status }) => status)).toEqual([201, 409]);
    expect(await stock(f)).toMatchObject({
      quantityTotal: 5,
      filteredTotal: 4,
    });
    const ledger = await db.movimentacaoEstoque.findMany({
      where: { equipamentoId: f.equipment },
    });
    expect(ledger).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          tipo: 'ENTRADA',
          quantidade: 1,
          registradoPorId: admin.userId,
        }),
        expect.objectContaining({
          tipo: 'ENTRADA',
          quantidade: 2,
          registradoPorId: staff.userId,
        }),
        expect.objectContaining({
          tipo: 'BAIXA',
          quantidade: 8,
          registradoPorId: staff.userId,
        }),
      ]),
    );
  });

  it('serializa baixas definitivas de perda e manutenção sobre o mesmo equipamento', async () => {
    const f = await fixture();
    const reservationWithLoss = await reservation(f, 5);
    await deliver(reservationWithLoss).expect(201);
    await receive(f, reservationWithLoss, 0, 2).expect(201);
    const [loss] = await getIncidents(f, reservationWithLoss);
    const repair = idOf(await maintenance(f, 3).expect(201));
    await complete(repair, 1, 2).expect(200);
    const results = await blockedRace(
      equipmentLock(f),
      () => writeOff('maintenance', repair, 1, staff),
      () => writeOff('incidents', loss.id, 1),
    );
    expect(results.map(({ status }) => status)).toEqual([201, 201]);
    const afterFirst = await stock(f);
    expect(afterFirst).toMatchObject({
      quantityTotal: 8,
      lostQuantity: 1,
      unrecoverableQuantity: 1,
      immediateAvailable: 6,
    });
    const maintenanceRace = await blockedRace(
      equipmentLock(f),
      () => writeOff('maintenance', repair, 1, staff),
      () => writeOff('maintenance', repair, 1),
    );
    expect(maintenanceRace.map(({ status }) => status)).toEqual([201, 409]);
    await writeOff('maintenance', repair, 1, staff).expect(409);
    expect(await stock(f)).toMatchObject({
      quantityTotal: 7,
      unrecoverableQuantity: 0,
      immediateAvailable: 6,
    });
  });

  it('revalida cadastro e reativação de equipamento na disputa pela categoria', async () => {
    for (const reactivate of [false, true]) {
      const f = await fixture();
      const equipment = await db.equipamento.findUniqueOrThrow({
        where: { id: f.equipment },
      });
      await deactivation(f).expect(204);
      const add = () =>
        api('post', 'equipment', staff).send({
          name: 'Equipamento concorrente',
          characteristics: 'Homologação',
          categoryId: equipment.categoriaId,
          dailyRateCents: 1050,
          initialQuantity: 0,
        });
      const reopen = () =>
        api('patch', 'equipment/' + f.equipment + '/status', staff).send({
          status: 'ATIVO',
        });
      const replies = await blockedRace(
        Prisma.sql`SELECT id FROM categorias WHERE id=${equipment.categoriaId}::uuid FOR UPDATE`,
        () =>
          api('patch', 'categories/' + equipment.categoriaId + '/status').send({
            status: 'INATIVA',
          }),
        reactivate ? reopen : add,
      );
      expect(replies.map(({ status }) => status)).toEqual([204, 409]);
      expect(
        await db.equipamento.count({
          where: { categoriaId: equipment.categoriaId, status: 'ATIVO' },
        }),
      ).toBe(0);
    }
  });

  it('serializa manutenção independente, conclusão e conversão concorrentes', async () => {
    const f = await fixture();
    const independent = await blockedRace(
      equipmentLock(f),
      () => maintenance(f, 7),
      () => maintenance(f, 7),
    );
    expect(independent.map((item) => item.status)).toEqual([201, 409]);
    const id = idOf(independent[0]);
    const finishes = await blockedRace(
      equipmentLock(f),
      () => complete(id, 5, 2),
      () => complete(id, 5, 2),
    );
    expect(finishes.map((item) => item.status)).toEqual([200, 409]);
    expect(await stock(f)).toMatchObject({
      unrecoverableQuantity: 2,
      immediateAvailable: 8,
    });
    expect(
      await db.regularizacaoOcorrencia.count({
        where: { manutencaoId: id, tipo: 'REPARO' },
      }),
    ).toBe(1);
    for (const conversionFirst of [false, true]) {
      const g = await fixture(),
        q = await reservation(g, 8, 20, 40, false);
      const convert = () =>
        api('post', 'quotes/' + q.id + '/convert-to-reservation').send({});
      const start = () => maintenance(g, 4);
      const outcomes = await blockedRace(
        equipmentLock(g),
        conversionFirst ? convert : start,
        conversionFirst ? start : convert,
      );
      expect(outcomes.map((item) => item.status)).toEqual([201, 409]);
    }
  });

  it('serializa baixa com recuperação, estoque e desativação', async () => {
    const f = await fixture(),
      r = await reservation(f, 6);
    await deliver(r).expect(201);
    await receive(f, r, 0, 5).expect(201);
    const [loss] = await getIncidents(f, r);
    const recover = () =>
      api('post', 'incidents/' + loss.id + '/recover', staff).send({
        quantity: 3,
        damaged: false,
        reason: 'Material localizado',
      });
    const recoveries = await blockedRace(equipmentLock(f), recover, recover);
    expect(recoveries.map((item) => item.status)).toEqual([201, 409]);
    const lower = () => writeOff('incidents', loss.id, 2);
    const reduced = await blockedRace(equipmentLock(f), lower, () =>
      writeOff('incidents', loss.id, 2, staff),
    );
    expect(reduced.map((item) => item.status)).toEqual([201, 409]);
    expect(await stock(f)).toMatchObject({
      quantityTotal: 8,
      lostQuantity: 0,
      filteredTotal: 2,
    });

    for (const useDeactivation of [true, false]) {
      const g = await fixture(),
        a = await reservation(g, 7);
      await deliver(a).expect(201);
      await receive(g, a, 0, 3).expect(201);
      const [item] = await getIncidents(g, a);
      const answers = await blockedRace(
        equipmentLock(g),
        useDeactivation ? () => deactivation(g) : () => reduction(g, 1),
        () => writeOff('incidents', item.id, 3),
      );
      expect(answers.map((answer) => answer.status)).toEqual([409, 201]);
      expect(await stock(g)).toMatchObject({
        quantityTotal: 7,
        lostQuantity: 0,
        filteredTotal: 2,
      });
    }
  });

  it('revalida correção de devolução se o encaminhamento já obteve os bloqueios', async () => {
    const f = await fixture(),
      r = await reservation(f, 5);
    await deliver(r).expect(201);
    const ret = idOf(await receive(f, r, 2, 0, time(-1)).expect(201));
    const [damage] = await getIncidents(f, r);
    const first = () => maintenance(f, 1, damage.id);
    const second = () =>
      api('patch', 'returns/' + ret).send({
        effectiveAt: new Date().toISOString(),
      });
    const outcomes = await blockedRace(
      Prisma.sql`SELECT id FROM reservas WHERE id=${r.id}::uuid FOR UPDATE`,
      first,
      second,
    );
    const saved = await db.manutencao.findUniqueOrThrow({
      where: { id: idOf(outcomes[0]) },
    });
    const returnRecord = await db.devolucao.findUniqueOrThrow({
      where: { id: ret },
    });
    expect(outcomes[0].status).toBe(201);
    expect([204, 409]).toContain(outcomes[1].status);
    expect(returnRecord.dataDevolucao.getTime()).toBeLessThanOrEqual(
      saved.dataInicio.getTime(),
    );
    await setTimeout(10);
    await api('patch', 'returns/' + ret)
      .send({ effectiveAt: new Date().toISOString() })
      .expect(409);
  });

  it('revalida entrega antecipada com abertura e conclusão de manutenção concorrentes', async () => {
    for (const maintenanceFirst of [false, true]) {
      const f = await fixture();
      await reservation(f, 6, 5, 15);
      const r = await reservation(f, 4, 20, 40);
      const checkout = () => deliver(r, new Date());
      const start = () => maintenance(f, 3);
      const results = await blockedRace(
        equipmentLock(f),
        maintenanceFirst ? start : checkout,
        maintenanceFirst ? checkout : start,
      );
      expect(results.map((result) => result.status)).toEqual([201, 409]);
    }
    for (const completionFirst of [false, true]) {
      const f = await fixture();
      const id = idOf(await maintenance(f, 5).expect(201));
      const r = await reservation(f, 8, 20, 40);
      const checkout = () => deliver(r, new Date());
      const finish = () => complete(id, 3, 2);
      const results = await blockedRace(
        equipmentLock(f),
        completionFirst ? finish : checkout,
        completionFirst ? checkout : finish,
      );
      expect(results.map((result) => result.status)).toEqual(
        completionFirst ? [200, 201] : [409, 200],
      );
      expect(await stock(f)).toMatchObject({
        externalQuantity: completionFirst ? 8 : 0,
        unrecoverableQuantity: 2,
      });
    }
  });

  it('ordena equipamentos de dois snapshots de kit concorrentes e gera ocorrências por componente', async () => {
    const f = await fixture(),
      g = await fixture();
    const kit = await db.kit.create({
      data: {
        empresaId: f.empresaId,
        nome: 'Kit registrado',
        valorDiaria: 100,
      },
    });
    await db.itemKit.createMany({
      data: [f, g].map((item) => ({
        empresaId: f.empresaId,
        kitId: kit.id,
        equipamentoId: item.equipment,
        quantidade: 1,
      })),
    });
    async function booked(first: number, last: number, reverse: boolean) {
      const q = await reservation(f, 6, first, last, false);
      const kitFields = {
        tipoItem: 'KIT' as const,
        equipamentoId: null,
        kitId: kit.id,
        descricaoItem: 'Kit original',
      };
      await db.itemOrcamento.update({
        where: { id: q.item },
        data: kitFields,
      });
      const parts = (reverse ? [g, f] : [f, g]).map((item) => ({
        empresaId: f.empresaId,
        equipamentoId: item.equipment,
        nomeEquipamento: item.nome,
        quantidadePorKit: 1,
      }));
      await db.componenteItemOrcamento.createMany({
        data: parts.map((part) => ({
          ...part,
          itemOrcamentoId: q.item,
        })),
      });
      const id = idOf(
        await api('post', 'quotes/' + q.id + '/convert-to-reservation')
          .send({})
          .expect(201),
      );
      const item = await db.itemReserva.findFirstOrThrow({
        where: { empresaId: f.empresaId, reservaId: id },
        select: { id: true },
      });
      return { ...q, id, item: item.id };
    }
    const earlier = await booked(20, 30, false),
      later = await booked(40, 60, true);
    await db.itemKit.updateMany({
      where: { kitId: kit.id },
      data: { quantidade: 3 },
    });
    const first = f.equipment < g.equipment ? f : g;
    const results = await blockedRace(
      equipmentLock(first),
      () => deliver(earlier, new Date()),
      () => deliver(later, new Date()),
    );
    expect(results.map((item) => item.status)).toEqual([201, 409]);
    await api('post', 'returns')
      .send({
        reservationId: earlier.id,
        effectiveAt: new Date().toISOString(),
        items: [
          {
            equipmentId: g.equipment,
            returned: 5,
            damaged: 0,
            lost: 1,
            lossDescription: 'Item extraviado',
          },
          {
            equipmentId: f.equipment,
            returned: 6,
            damaged: 2,
            lost: 0,
            damageDescription: 'Avaria visual',
          },
        ],
      })
      .expect(201);
    expect(await getIncidents(f, earlier)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          equipamentoId: f.equipment,
          tipo: 'AVARIA',
          quantidadeAfetada: 2,
        }),
        expect.objectContaining({
          equipamentoId: g.equipment,
          tipo: 'PERDA',
          quantidadeAfetada: 1,
        }),
      ]),
    );
  });

  it('reverte devolução, manutenção, recuperação e baixa ao falhar em qualquer etapa de escrita', async () => {
    const f = await fixture(),
      r = await reservation(f, 8);
    await deliver(r).expect(201);
    const prelim = idOf(await report(f, r, 'AVARIA', 3).expect(201));
    await db.$executeRaw`CREATE FUNCTION ops10_test_failure() RETURNS trigger
      LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Falha transacional de teste'; END $$`;
    type Table =
      | 'ocorrencias'
      | 'reservas'
      | 'manutencoes'
      | 'regularizacoes_ocorrencia'
      | 'equipamentos'
      | 'movimentacoes_estoque';
    async function failOn(
      table: Table,
      event: 'INSERT' | 'UPDATE',
      act: () => PromiseLike<Response>,
    ) {
      await db.$executeRaw(Prisma.sql`CREATE TRIGGER ops10_test_failure BEFORE ${Prisma.raw(event)}
        ON ${Prisma.raw(table)} FOR EACH ROW EXECUTE FUNCTION ops10_test_failure()`);
      try {
        expect((await act()).status).toBe(500);
      } finally {
        await db.$executeRaw(
          Prisma.sql`DROP TRIGGER ops10_test_failure ON ${Prisma.raw(table)}`,
        );
      }
    }
    try {
      for (const [table, event] of [
        ['ocorrencias', 'INSERT'],
        ['ocorrencias', 'UPDATE'],
        ['reservas', 'UPDATE'],
      ] as const) {
        await failOn(table, event, () => receive(f, r, 3, 3));
        expect(await getIncidents(f, r)).toMatchObject([
          { id: prelim, confirmadoEm: null, status: 'PENDENTE' },
        ]);
        expect(await db.devolucao.count({ where: { reservaId: r.id } })).toBe(
          0,
        );
        expect(
          (await db.reserva.findUniqueOrThrow({ where: { id: r.id } })).status,
        ).toBe('EM_ANDAMENTO');
        expect(await stock(f)).toMatchObject({
          externalQuantity: 8,
          immediateAvailable: 2,
        });
      }
      await receive(f, r, 3, 3).expect(201);
      const rows = await getIncidents(f, r),
        loss = rows.find((item) => item.tipo === 'PERDA')!;
      for (const [table, event] of [
        ['manutencoes', 'INSERT'],
        ['ocorrencias', 'UPDATE'],
      ] as const) {
        await failOn(table, event, () => maintenance(f, 2, prelim));
        expect(
          await db.manutencao.count({ where: { ocorrenciaId: prelim } }),
        ).toBe(0);
      }
      const m = idOf(await maintenance(f, 2, prelim).expect(201));
      for (const [table, event] of [
        ['manutencoes', 'UPDATE'],
        ['regularizacoes_ocorrencia', 'INSERT'],
      ] as const) {
        await failOn(table, event, () => complete(m, 2, 0));
        expect(
          await db.regularizacaoOcorrencia.count({
            where: { manutencaoId: m },
          }),
        ).toBe(0);
        expect(
          (await db.manutencao.findUniqueOrThrow({ where: { id: m } })).status,
        ).toBe('EM_ANDAMENTO');
        expect(await stock(f)).toMatchObject({
          maintenanceQuantity: 2,
          immediateAvailable: 4,
        });
      }
      function recover(damaged: boolean) {
        return api('post', 'incidents/' + loss.id + '/recover', staff).send({
          quantity: 1,
          damaged,
          reason: 'Objetos localizados',
          damageDescription: damaged ? 'Trinca' : undefined,
        });
      }
      await failOn('ocorrencias', 'INSERT', () => recover(true));
      await failOn('regularizacoes_ocorrencia', 'INSERT', () => recover(true));
      await failOn('regularizacoes_ocorrencia', 'INSERT', () => recover(false));
      for (const [table, event] of [
        ['equipamentos', 'UPDATE'],
        ['movimentacoes_estoque', 'INSERT'],
        ['regularizacoes_ocorrencia', 'INSERT'],
        ['ocorrencias', 'UPDATE'],
      ] as const) {
        await failOn(table, event, () =>
          writeOff('incidents', loss.id, 1, staff),
        );
        expect(
          await db.regularizacaoOcorrencia.count({
            where: { ocorrenciaId: loss.id },
          }),
        ).toBe(0);
        expect(
          (await db.ocorrencia.findUniqueOrThrow({ where: { id: loss.id } }))
            .status,
        ).toBe('PENDENTE');
        expect(await getIncidents(f, r)).toHaveLength(2);
        expect(await stock(f)).toMatchObject({
          quantityTotal: 10,
          lostQuantity: 3,
          immediateAvailable: 4,
          filteredTotal: 1,
        });
      }
      await writeOff('maintenance', m, 1, staff).expect(409);
      await complete(m, 0, 2).expect(200);
      await failOn('regularizacoes_ocorrencia', 'INSERT', () =>
        writeOff('maintenance', m, 1, staff),
      );
      expect(await stock(f)).toMatchObject({
        quantityTotal: 10,
        unrecoverableQuantity: 2,
        filteredTotal: 1,
      });
    } finally {
      await db.$executeRaw`DROP FUNCTION ops10_test_failure()`;
    }
  }, 30000);

  const integrityError = (code: string) => ({
    code: 'P2010',
    meta: { driverAdapterError: { cause: { originalCode: code } } },
  });

  it('valida o estado final da devolução no COMMIT e em SET CONSTRAINTS', async () => {
    const f = await fixture(),
      r = await reservation(f, 6, -95, -45);
    await deliver(r, time(-65)).expect(201);
    const original = time(-25),
      early = time(-33),
      late = time(-18);
    const prelim = idOf(await report(f, r, 'AVARIA', 2).expect(201));
    const ret = idOf(await receive(f, r, 2, 1, original).expect(201));
    await api('patch', 'returns/' + ret, foreign)
      .send({ effectiveAt: early.toISOString() })
      .expect(404);
    const changeReturn = (tx: Prisma.TransactionClient, date: Date) =>
      tx.$executeRaw`UPDATE devolucoes SET data_devolucao=${date} WHERE id=${ret}::uuid`;
    const changeIncidents = (tx: Prisma.TransactionClient, date: Date) =>
      tx.$executeRaw`UPDATE ocorrencias SET confirmado_em=${date} WHERE reserva_id=${r.id}::uuid AND confirmado_em IS NOT NULL`;
    const mismatch = 'incident-return-final-state-mismatch';
    let wrote = false;
    await expect(
      db.$transaction(async (tx) => {
        await changeReturn(tx, early);
        wrote = true;
      }),
    ).rejects.toThrow();
    expect(wrote).toBe(true);
    await expect(
      db.$transaction((tx) => changeIncidents(tx, late)),
    ).rejects.toThrow();
    await expect(
      db.$transaction(async (tx) => {
        await changeReturn(tx, early);
        await tx.$executeRaw`SET CONSTRAINTS devolucoes_vistoria_consistente IMMEDIATE`;
      }),
    ).rejects.toMatchObject(integrityError('23503'));
    const originalRows = await getIncidents(f, r);
    expect(originalRows).toHaveLength(3);
    expect(
      originalRows.every(
        (row) => row.confirmadoEm?.getTime() === original.getTime(),
      ),
    ).toBe(true);
    expect(
      (await db.devolucao.findUniqueOrThrow({ where: { id: ret } }))
        .dataDevolucao,
    ).toEqual(original);
    await db.$transaction(async (tx) => {
      await changeIncidents(tx, early);
      await changeReturn(tx, late);
      await changeReturn(tx, early);
      await tx.$executeRaw`SET CONSTRAINTS devolucoes_vistoria_consistente, ocorrencias_vistoria_consistente IMMEDIATE`;
    });
    const updated = await getIncidents(f, r);
    expect(updated.find((row) => row.id === prelim)?.origem).toBe('PRELIMINAR');
    expect(
      updated.every((row) => row.confirmadoEm?.getTime() === early.getTime()),
    ).toBe(true);
    await db.$transaction(async (tx) => {
      await changeReturn(tx, late);
      await changeIncidents(tx, late);
    });
    expect(
      (await db.devolucao.findUniqueOrThrow({ where: { id: ret } }))
        .dataDevolucao,
    ).toEqual(late);
    expect((await getIncidents(f, r)).map((row) => row.confirmadoEm)).toEqual([
      late,
      late,
      late,
    ]);
    await expect(
      db.$transaction(async (tx) => {
        await changeReturn(tx, early);
        await tx.$executeRaw`UPDATE ocorrencias SET confirmado_em=${early}
        WHERE reserva_id=${r.id}::uuid AND tipo='PERDA'`;
        await tx.$executeRaw`SET CONSTRAINTS ALL IMMEDIATE`;
      }),
    ).rejects.toThrow(mismatch);
    expect(
      (await db.devolucao.findUniqueOrThrow({ where: { id: ret } }))
        .dataDevolucao,
    ).toEqual(late);
    expect((await getIncidents(f, r)).map((row) => row.confirmadoEm)).toEqual([
      late,
      late,
      late,
    ]);
  });

  it('preserva resolução, recuperação derivada e cronologia de tratamentos ao corrigir a devolução', async () => {
    const f = await fixture(),
      r = await reservation(f, 7, -95, -45);
    await deliver(r, time(-60)).expect(201);
    const ret = idOf(await receive(f, r, 2, 2, time(-25)).expect(201));
    const rows = await getIncidents(f, r);
    const delay = rows.find((row) => row.tipo === 'ATRASO')!;
    const damage = rows.find((row) => row.tipo === 'AVARIA')!;
    const loss = rows.find((row) => row.tipo === 'PERDA')!;
    const maintain = idOf(await maintenance(f, 2, damage.id).expect(201));
    await complete(maintain, 2, 0).expect(200);
    const recovered = await api(
      'post',
      'incidents/' + loss.id + '/recover',
      staff,
    )
      .send({
        quantity: 1,
        damaged: true,
        reason: 'Unidade encontrada',
        damageDescription: 'Trinca',
      })
      .expect(201);
    await writeOff('incidents', loss.id, 1).expect(201);
    await api('post', 'incidents/' + delay.id + '/resolve', staff)
      .send({ reason: 'Contato realizado' })
      .expect(204);
    const before = await getIncidents(f, r);
    for (const date of [time(-32), time(-18)]) {
      await api('patch', 'returns/' + ret)
        .send({ effectiveAt: date.toISOString() })
        .expect(204);
      const updated = await getIncidents(f, r);
      for (const item of before) {
        const current = updated.find((row) => row.id === item.id)!;
        expect(current).toMatchObject({
          status: item.status,
          resolvidoEm: item.resolvidoEm,
          descricao: item.descricao,
          confirmadoEm:
            item.id === recovered.body.destinationId ? item.confirmadoEm : date,
        });
      }
    }
    await api('patch', 'returns/' + ret)
      .send({ effectiveAt: r.deadline.toISOString() })
      .expect(409);
    await setTimeout(25);
    await api('patch', 'returns/' + ret)
      .send({ effectiveAt: new Date().toISOString() })
      .expect(409);
  });

  it.each(['api', 'sql'] as const)(
    'data a entrada pelo caminho %s após o bloqueio e rejeita a entrega retroativa',
    async (path) => {
      const f = await fixture(2),
        target = await reservation(f, 5, 20, 40);
      let acquired!: () => void, release!: () => void;
      const ready = new Promise<void>((resolve) => {
        acquired = resolve;
      });
      const resume = new Promise<void>((resolve) => {
        release = resolve;
      });
      const blocker = db.$transaction(
        async (tx) => {
          await tx.$queryRaw(equipmentLock(f));
          acquired();
          await resume;
        },
        { timeout: 10000 },
      );
      let entry: Promise<string> | undefined;
      let before: Date | undefined;
      let releasing: Date | undefined;
      const instant = async () =>
        (
          await db.$queryRaw<
            { at: Date }[]
          >`SELECT clock_timestamp()::timestamptz(3) AS at`
        )[0].at;
      try {
        await Promise.race([ready, blocker]);
        entry =
          path === 'api'
            ? Promise.resolve(
                api('post', 'equipment/' + f.equipment + '/stock-movements')
                  .send({
                    type: 'ENTRADA',
                    quantity: 5,
                    reason: 'Entrada contida',
                  })
                  .expect(201),
              ).then(idOf)
            : db.$transaction(async (tx) => {
                await tx.$executeRaw`UPDATE equipamentos SET quantidade_total=quantidade_total+5 WHERE id=${f.equipment}::uuid`;
                const [result] = await tx.$queryRaw<
                  { id: string }[]
                >`INSERT INTO movimentacoes_estoque
              (empresa_id,equipamento_id,registrado_por_id,tipo,quantidade,motivo)
              VALUES (${f.empresaId}::uuid,${f.equipment}::uuid,${admin.userId}::uuid,'ENTRADA',5,'Entrada SQL contida')
              RETURNING id`;
                return result.id;
              });
        let waiting = false;
        for (let attempt = 0; attempt < 150; attempt++) {
          const [state] = await db.$queryRaw<
            { waiting: boolean }[]
          >`SELECT EXISTS(
          SELECT 1 FROM pg_stat_activity WHERE datname=current_database() AND wait_event_type='Lock'
          AND query ILIKE '%equipamentos%') AS waiting`;
          if (state.waiting) {
            waiting = true;
            break;
          }
          await setTimeout(20);
        }
        expect(waiting).toBe(true);
        before = await instant();
        expect(
          (
            await db.equipamento.findUniqueOrThrow({
              where: { id: f.equipment },
            })
          ).quantidadeTotal,
        ).toBe(2);
        await setTimeout(30);
        releasing = await instant();
      } finally {
        release();
        await blocker;
      }
      const id = await entry!;
      const movement = await db.movimentacaoEstoque.findUniqueOrThrow({
        where: { id },
      });
      expect(movement.criadoEm.getTime()).toBeGreaterThanOrEqual(
        releasing!.getTime(),
      );
      const historical = await db.movimentacaoEstoque.findMany({
        where: { equipamentoId: f.equipment, criadoEm: { lte: before } },
      });
      expect(historical.map((row) => row.quantidade)).toEqual([2]);
      expect((await deliver(target, before).expect(409)).body.message).toBe(
        'handoff-historical-conflict',
      );
      await deliver(target, await instant()).expect(201);
    },
  );

  it('mantém instantes de estoque inicial, ajustes e baixa definitiva no histórico', async () => {
    const f = await fixture();
    const category = await db.categoria.findFirstOrThrow({
      where: { empresaId: f.empresaId },
    });
    const created = await api('post', 'equipment')
      .send({
        name: 'Equipamento relógio',
        characteristics: 'Teste de horário',
        categoryId: category.id,
        initialQuantity: 2,
        dailyRateCents: 100,
      })
      .expect(201);
    const equipment = await db.equipamento.findUniqueOrThrow({
      where: { id: idOf(created) },
      include: { movimentacoes: true },
    });
    expect(equipment.movimentacoes).toHaveLength(1);
    expect(
      equipment.movimentacoes[0].criadoEm.getTime(),
    ).toBeGreaterThanOrEqual(equipment.criadoEm.getTime());
    const stockPath = 'equipment/' + f.equipment + '/stock-movements';
    for (const quantity of [2, -1]) {
      const adjustment = await api('post', stockPath)
        .send({ type: 'AJUSTE', quantity, reason: 'Ajuste verificado' })
        .expect(201);
      expect(
        (
          await db.movimentacaoEstoque.findUniqueOrThrow({
            where: { id: idOf(adjustment) },
          })
        ).quantidade,
      ).toBe(quantity);
    }
    const r = await reservation(f, 5);
    await deliver(r).expect(201);
    await receive(f, r, 0, 1).expect(201);
    const [loss] = await getIncidents(f, r);
    const result = await writeOff('incidents', loss.id, 1).expect(201);
    const movement = await db.movimentacaoEstoque.findUniqueOrThrow({
      where: { id: result.body.movementId as string },
    });
    const regulation = await db.regularizacaoOcorrencia.findUniqueOrThrow({
      where: { id: idOf(result) },
    });
    expect(movement.criadoEm).toEqual(regulation.dataRegularizacao);
    const past = await db.movimentacaoEstoque.findMany({
      where: {
        equipamentoId: f.equipment,
        criadoEm: { lt: movement.criadoEm },
      },
    });
    expect(past.reduce((sum, item) => sum + item.quantidade, 0)).toBe(11);
    expect(await stock(f)).toMatchObject({
      quantityTotal: 10,
      lostQuantity: 0,
    });
  });

  it('rejeita corrigir uma devolução para depois de uma recuperação parcial de perda', async () => {
    const f = await fixture();
    const r = await reservation(f, 5);
    await deliver(r).expect(201);
    const original = time(-1);
    const ret = idOf(await receive(f, r, 0, 2, original).expect(201));
    const [loss] = await getIncidents(f, r);
    await api('post', 'incidents/' + loss.id + '/recover', staff)
      .send({ quantity: 1, damaged: false, reason: 'Localização parcial' })
      .expect(201);
    await setTimeout(20);
    const effectiveAt = new Date().toISOString();
    expect(
      (
        await api('patch', 'returns/' + ret)
          .send({ effectiveAt })
          .expect(409)
      ).body.message,
    ).toBe('operational-history-conflict');
    expect((await getIncidents(f, r))[0]).toMatchObject({
      confirmadoEm: original,
      resolvidoEm: null,
      status: 'EM_TRATAMENTO',
    });
    expect(
      (await db.devolucao.findUniqueOrThrow({ where: { id: ret } }))
        .dataDevolucao,
    ).toEqual(original);
  });

  it('valida anotação por elemento, autoria e preservação do prefixo pelo PostgreSQL', async () => {
    const f = await fixture(),
      r = await reservation(f, 6);
    await deliver(r).expect(201);
    await receive(f, r, 1, 0).expect(201);
    const [incident] = await getIncidents(f, r);
    const at = new Date().toISOString();
    const valid = {
      registeredById: admin.userId,
      createdAt: at,
      text: 'Vistoria original',
    };
    const setNotes = (value: unknown) =>
      db.$executeRaw`UPDATE ocorrencias SET anotacoes=${JSON.stringify(value)}::jsonb WHERE id=${incident.id}::uuid`;
    for (const invalid of [
      null,
      4,
      [],
      { createdAt: at, text: 'Sem autor' },
      { ...valid, registeredById: 'inválido' },
      { ...valid, createdAt: '2024-02-30T00:00:00.000Z' },
      { ...valid, createdAt: '2024-04-02T24:00:00.000Z' },
      { ...valid, text: '   ' },
      { ...valid, text: null },
      { ...valid, estimatedCostCents: -1 },
      { ...valid, estimatedCostCents: 2.5 },
      { ...valid, estimatedCostCents: 1000000000000 },
      { ...valid, estimatedCostCents: '5' },
      { ...valid, unknown: true },
    ])
      await expect(setNotes([invalid])).rejects.toMatchObject(
        integrityError('23514'),
      );
    for (const id of [randomUUID(), foreign.userId])
      await expect(
        setNotes([{ ...valid, registeredById: id }]),
      ).rejects.toMatchObject(integrityError('23503'));
    const history = [valid, { ...valid, text: 'Complemento' }];
    await setNotes(history);
    for (const replacement of [
      [],
      [valid],
      [...history].reverse(),
      [{ ...valid, text: 'Alterada' }, history[1]],
      [{ ...valid, registeredById: staff.userId }, history[1]],
      [{ ...valid, createdAt: '2024-04-02T23:00:00.000Z' }, history[1]],
    ])
      await expect(setNotes(replacement)).rejects.toMatchObject(
        integrityError('23001'),
      );
    await expect(
      db.$executeRaw`UPDATE ocorrencias SET descricao='Substituição' WHERE id=${incident.id}::uuid`,
    ).rejects.toMatchObject(integrityError('23001'));
    await db.usuario.update({
      where: { id: staff.userId },
      data: { status: 'INATIVO' },
    });
    try {
      await setNotes([
        ...history,
        {
          ...valid,
          registeredById: staff.userId,
          text: 'Histórico de usuário inativo',
        },
      ]);
      await db.ocorrencia.update({
        where: { id: incident.id },
        data: { valorEstimadoManutencao: 1 },
      });
      const details = (await api('get', 'incidents/' + incident.id).expect(200))
        .body.details;
      expect(details.annotations).toHaveLength(3);
      expect(details.annotationsIncomplete).toBe(false);
    } finally {
      await db.usuario.update({
        where: { id: staff.userId },
        data: { status: 'ATIVO' },
      });
    }
  });

  it('rejeita estimativa nula sem texto pela API e pelo PostgreSQL', async () => {
    const f = await fixture();
    const r = await reservation(f, 5);
    await deliver(r).expect(201);
    await receive(f, r, 1, 0).expect(201);
    const [incident] = await getIncidents(f, r);
    const path = 'incidents/' + incident.id;
    await api('patch', path, staff).send({ estimatedCostCents: 0 }).expect(204);
    const [before] = await getIncidents(f, r);
    expect(before.anotacoes).toMatchObject([{ estimatedCostCents: 0 }]);
    const empty = {
      registeredById: admin.userId,
      createdAt: new Date().toISOString(),
      estimatedCostCents: null,
    };
    const append = (annotation: object) => db.$executeRaw`
      UPDATE ocorrencias SET anotacoes=anotacoes || ${JSON.stringify([annotation])}::jsonb
      WHERE id=${incident.id}::uuid
    `;
    await expect(append(empty)).rejects.toMatchObject(integrityError('23514'));
    await expect(append({ ...empty, text: '   ' })).rejects.toMatchObject(
      integrityError('23514'),
    );
    await expect(
      append({ ...empty, text: 'Motivo', registeredById: foreign.userId }),
    ).rejects.toMatchObject(integrityError('23503'));
    expect(
      (
        await api('patch', path, staff)
          .send({ estimatedCostCents: null })
          .expect(400)
      ).body.message,
    ).toBe('incident-complement-empty');
    const [unchanged] = await getIncidents(f, r);
    expect(unchanged.anotacoes).toEqual(before.anotacoes);
    expect(unchanged.valorEstimadoManutencao?.toNumber()).toBe(0);
    await api('patch', path, staff)
      .send({
        note: 'Estimativa retirada após revisão',
        estimatedCostCents: null,
      })
      .expect(204);
    const [cleared] = await getIncidents(f, r);
    expect(cleared.valorEstimadoManutencao).toBeNull();
    expect(cleared.anotacoes).toMatchObject([
      { registeredById: staff.userId, estimatedCostCents: 0 },
      {
        registeredById: staff.userId,
        text: 'Estimativa retirada após revisão',
        estimatedCostCents: null,
      },
    ]);
    await expect(db.$executeRaw`
      UPDATE ocorrencias SET anotacoes='[]'::jsonb WHERE id=${incident.id}::uuid
    `).rejects.toMatchObject(integrityError('23001'));
  });

  it('preserva complementos textuais, monetários e simultâneos com autores autenticados', async () => {
    const f = await fixture(),
      r = await reservation(f, 5);
    await deliver(r).expect(201);
    await receive(f, r, 1, 0).expect(201);
    const [item] = await getIncidents(f, r);
    const patch = (actor: Actor, body: object) =>
      api('patch', 'incidents/' + item.id, actor).send(body);
    await patch(admin, { note: 'Texto inicial' }).expect(204);
    const existing = (await getIncidents(f, r))[0].anotacoes;
    const responses = await blockedRace(
      Prisma.sql`SELECT id FROM reservas WHERE id=${r.id}::uuid FOR UPDATE`,
      () => patch(staff, { estimatedCostCents: 0 }),
      () =>
        patch(admin, { note: 'Texto e estimativa', estimatedCostCents: null }),
    );
    expect(responses.map((row) => row.status)).toEqual([204, 204]);
    const { details } = (await api('get', 'incidents/' + item.id).expect(200))
      .body;
    expect(details.annotations.slice(0, 1)).toEqual(existing);
    expect(details.annotations).toMatchObject([
      { registeredById: admin.userId, text: 'Texto inicial' },
      { registeredById: staff.userId, estimatedCostCents: 0 },
      {
        registeredById: admin.userId,
        text: 'Texto e estimativa',
        estimatedCostCents: null,
      },
    ]);
    expect(details.annotationsIncomplete).toBe(false);
    await patch(staff, {
      note: 'Tentativa de autoria',
      registeredById: admin.userId,
    }).expect(400);
  });
});
