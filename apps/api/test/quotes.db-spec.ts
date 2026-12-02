import 'dotenv/config';
import { spawnSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { hashPassword } from '../src/modules/identity/password';
import { PrismaService } from '../src/prisma/prisma.service';

const suite =
  process.env.EVENTRENT_IDENTITY_DB_TEST === '1' ? describe : describe.skip;
const password = 'senha-ficticia-orcamentos';
const baseStart = '2026-12-12T18:00:00-03:00';
const baseEnd = '2026-12-12T19:00:00-03:00';
type Account = { company: string; id: string; token: string };
type Line = {
  equipmentId?: string;
  kitId?: string;
  id?: string;
  quantity: number;
  unitPriceCents?: number;
};
type Item = {
  id: string;
  itemId: string;
  quantity: number;
  name: string;
  unitPriceCents: number;
  subtotalCents: number;
  components: { quantity: number; name: string }[];
};
type Detail = {
  quote: {
    id: string;
    status: string;
    revision: number;
    version: string;
    billingUnits: number;
    totalCents: number;
    period: { startAt: string; endAt: string };
  };
  items: Item[];
  proposalTerms?: string;
};

suite('Orçamentos no PostgreSQL real', () => {
  let app: INestApplication;
  let db: PrismaService;
  let admin: Account;
  let employee: Account;
  let foreignAdmin: Account;
  let foreignEmployee: Account;
  let pending: Account;
  let main: Awaited<ReturnType<typeof fixtures>>;
  let foreign: Awaited<ReturnType<typeof fixtures>>;
  const http = () => request(app.getHttpServer());
  const api = (
    method: 'get' | 'post' | 'patch',
    route: string,
    account = admin,
  ) => {
    const client = http();
    return client[method]('/api/' + route).set(
      'Authorization',
      'Bearer ' + account.token,
    );
  };

  async function fixtures(owner: Account, label: string, stock = 10) {
    const empresaId = owner.company;
    const client = await db.cliente.create({
      data: {
        empresaId,
        nome: 'Cliente ' + label,
        tipo: 'PESSOA_FISICA',
        documento: randomBytes(5).toString('hex'),
      },
    });
    const event = await db.evento.create({
      data: {
        empresaId,
        clienteId: client.id,
        nome: 'Evento ' + label,
        dataInicio: new Date(baseStart),
        dataFim: new Date(baseEnd),
      },
    });
    const category = await db.categoria.create({
      data: { empresaId, nome: 'Categoria ' + label },
    });
    const createEquipment = (name: string) =>
      db.equipamento.create({
        data: {
          empresaId,
          categoriaId: category.id,
          nome: name + ' ' + label,
          descricao: 'Descrição',
          quantidadeTotal: stock,
          valorDiaria: '150.00',
        },
      });
    const equipment = await createEquipment('Caixa');
    const second = await createEquipment('Microfone');
    const createKit = async (name: string, quantity: number) => {
      const kit = await db.kit.create({
        data: { empresaId, nome: name + ' ' + label, valorDiaria: '350.00' },
      });
      await db.itemKit.create({
        data: {
          empresaId,
          kitId: kit.id,
          equipamentoId: equipment.id,
          quantidade: quantity,
        },
      });
      return kit;
    };
    const kit = await createKit('Kit', 2);
    const otherKit = await createKit('Kit diferente', 3);
    return { client, event, category, equipment, second, kit, otherKit };
  }

  const input = (lines: Line[], f = main) => ({
    clientId: f.client.id,
    eventId: f.event.id,
    startAt: baseStart,
    endAt: baseEnd,
    lines,
  });
  const one = (f = main, quantity = 1): Line => ({
    equipmentId: f.equipment.id,
    quantity,
  });
  const selectedKit = (f = main, quantity = 1): Line => ({
    kitId: f.kit.id,
    quantity,
  });
  const read = async (id: string, account = admin): Promise<Detail> =>
    (await api('get', 'quotes/' + id, account).expect(200)).body
      .details as Detail;
  async function create(lines: Line[], f = main, account = admin) {
    const { body } = await api('post', 'quotes', account)
      .send(input(lines, f))
      .expect(201);
    return read(body.id as string, account);
  }
  const action = (detail: Detail, verb: string, account = admin) =>
    api('post', `quotes/${detail.quote.id}/${verb}`, account).send({
      version: detail.quote.version,
    });
  const change = (detail: Detail, payload: object, account = admin) =>
    api('patch', 'quotes/' + detail.quote.id, account).send({
      version: detail.quote.version,
      ...payload,
    });
  const refresh = (d: Detail, id: string, restorePrice = false) =>
    api('post', `quotes/${d.quote.id}/items/${id}/refresh`).send({
      version: d.quote.version,
      restorePrice,
    });

  async function pdf(quote: Detail, account = admin, query = {}) {
    const response = await api('get', `quotes/${quote.quote.id}/pdf`, account)
      .query(query)
      .buffer(true)
      .parse((stream, callback) => {
        const chunks: Buffer[] = [];
        stream.on('data', (chunk: Buffer) => chunks.push(chunk));
        stream.once('error', callback);
        stream.once('end', () => callback(null, Buffer.concat(chunks)));
      })
      .expect('Content-Type', 'application/pdf')
      .expect('Cache-Control', 'private, no-store')
      .expect('X-Content-Type-Options', 'nosniff')
      .expect(200);
    const bytes: Buffer = response.body;
    const filename = response.header['content-disposition'] as string;
    expect(filename).toMatch(
      /^attachment; filename="orc-[a-z0-9-]+-rev-\d+\.pdf"$/,
    );
    expect(Number(response.header['content-length'])).toBe(bytes.length);
    expect(bytes.toString('latin1')).toMatch(/startxref\s+\d+\s+%%EOF\s*$/);
    const python = process.env.EVENTRENT_PDF_PYTHON;
    let text: string | undefined;
    if (python) {
      const extractor = resolve(
        __dirname,
        '../../../scripts/qa/read-quote-pdf.py',
      );
      const result = spawnSync(python, [extractor], {
        input: bytes,
        encoding: 'utf8',
      });
      if (result.error || result.status !== 0)
        throw result.error ?? new Error(result.stderr);
      text = (JSON.parse(result.stdout) as string[])
        .join(' ')
        .replace(/\s+/g, ' ');
    }
    return { filename, text };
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
    const newCompany = () =>
      db.empresa.create({
        data: {
          nome: 'Empresa teste orçamento',
          cnpj: randomBytes(7).toString('hex'),
        },
      });
    const a = await newCompany();
    const b = await newCompany();
    const senhaHash = await hashPassword(password);
    async function account(
      company: string,
      perfil: 'ADMINISTRADOR' | 'FUNCIONARIO',
      deveAlterarSenha = false,
    ): Promise<Account> {
      const email = `${randomUUID()}@example.com`;
      const { id } = await db.usuario.create({
        data: {
          empresaId: company,
          nome: 'Pessoa teste orçamento',
          perfil,
          email,
          senhaHash,
          deveAlterarSenha,
        },
      });
      const { body } = await http()
        .post('/api/auth/login')
        .send({ email, password })
        .expect(200);
      return { company, id, token: body.accessToken as string };
    }
    admin = await account(a.id, 'ADMINISTRADOR');
    employee = await account(a.id, 'FUNCIONARIO');
    foreignAdmin = await account(b.id, 'ADMINISTRADOR');
    foreignEmployee = await account(b.id, 'FUNCIONARIO');
    pending = await account(a.id, 'FUNCIONARIO', true);
    main = await fixtures(admin, 'Principal');
    foreign = await fixtures(foreignAdmin, 'Externo');
  });

  afterAll(async () => {
    await app?.close();
  });

  it('calcula diárias pelo tempo decorrido e mantém precisão de centavos', async () => {
    for (const [hours, minutes, days] of [
      [1, 0, 1],
      [23, 0, 1],
      [24, 0, 1],
      [24, 1, 2],
      [48, 0, 2],
      [49, 0, 3],
      [72, 0, 3],
    ]) {
      const finish = new Date(
        Date.parse(baseStart) + (hours * 60 + minutes) * 60000,
      ).toISOString();
      const { body } = await api('post', 'quotes', employee)
        .send({
          ...input([
            { ...one(), quantity: 2, unitPriceCents: 13001 },
            selectedKit(),
          ]),
          endAt: finish,
        })
        .expect(201);
      const d = await read(body.id as string);
      expect(d.quote).toMatchObject({
        status: 'draft',
        revision: 1,
        billingUnits: days,
        totalCents: 61002 * days,
        period: { startAt: '2026-12-12T21:00:00.000Z', endAt: finish },
      });
      expect(
        d.items.find((item) => item.itemId === main.equipment.id),
      ).toMatchObject({ subtotalCents: 26002 * days });
      expect(
        d.items.find((item) => item.itemId === main.kit.id)?.components,
      ).toEqual([
        {
          equipmentId: main.equipment.id,
          name: main.equipment.nome,
          quantity: 2,
        },
      ]);
    }
    expect(
      (
        await db.equipamento.findUniqueOrThrow({
          where: { id: main.equipment.id },
        })
      ).valorDiaria.toString(),
    ).toBe('150');
  });

  it('rejeita dados inválidos, referências inexistentes e totais manipulados', async () => {
    for (const patch of [
      { lines: [] },
      { lines: undefined },
      { lines: [null] },
      { lines: [{ quantity: 1 }] },
      { lines: [{ ...one(), kitId: main.kit.id }] },
      { lines: [{ ...one(), id: randomUUID() }] },
      ...[0, -1, 1.5, 2147483648].map((quantity) => ({
        lines: [{ ...one(), quantity }],
      })),
      ...[-1, 0.5, '100', 1000000000000].map((unitPriceCents) => ({
        lines: [{ ...one(), unitPriceCents }],
      })),
      { totalCents: 1 },
      { billingUnits: 1 },
      { status: 'APROVADO' },
      { empresaId: foreignAdmin.company },
      { endAt: baseStart },
      { endAt: '2026-12-12T17:00:00-03:00' },
      { startAt: '2026-12-12T18:01:00-03:00' },
      { endAt: '2026-12-12T18:59:00-03:00' },
      { startAt: '2026-02-30T18:00:00-03:00' },
      { startAt: '2026-12-12T18:00:00' },
      { lines: [{ ...one(), quantity: 2, unitPriceCents: 999999999999 }] },
      { lines: [{ ...one(), unitPriceCents: 999999999999 }, selectedKit()] },
    ]) {
      const response = await api('post', 'quotes').send({
        ...input([one()]),
        ...patch,
      });
      expect([400, 404]).toContain(response.status);
    }
    for (const patch of [
      { clientId: randomUUID() },
      { eventId: randomUUID() },
      { clientId: foreign.client.id },
      { eventId: foreign.event.id },
      { lines: [one(foreign)] },
      { lines: [selectedKit(foreign)] },
    ])
      await api('post', 'quotes')
        .send({ ...input([one()]), ...patch })
        .expect(404);
  });

  it('valida demanda física acumulada em avulsos, kits e linhas repetidas sem comprometer estoque', async () => {
    await create([one(main, 10)]);
    await create([selectedKit(main, 5)]);
    await create([one(main, 10)], main, employee);
    for (const lines of [
      [one(main, 11)],
      [selectedKit(main, 6)],
      [one(main, 6), one(main, 5)],
      [
        one(main, 4),
        selectedKit(main, 2),
        { kitId: main.otherKit.id, quantity: 1 },
      ],
    ]) {
      const { body } = await api('post', 'quotes')
        .send(input(lines))
        .expect(409);
      expect(body).toMatchObject({
        message: 'quote-stock-insufficient',
        shortages: [
          {
            equipmentId: main.equipment.id,
            requested: lines.length === 1 && lines[0].kitId ? '12' : '11',
            stock: 10,
          },
        ],
      });
    }
    expect(
      (
        await db.equipamento.findUniqueOrThrow({
          where: { id: main.equipment.id },
        })
      ).quantidadeTotal,
    ).toBe(10);
    expect(
      await db.movimentacaoEstoque.count({
        where: { equipamentoId: main.equipment.id },
      }),
    ).toBe(0);
  });

  it('preserva os snapshots, atualiza somente o item pedido e revalida antes de persistir', async () => {
    const f = await fixtures(admin, 'Snapshots');
    const original = await create(
      [
        { ...one(f), unitPriceCents: 13000 },
        { ...selectedKit(f), unitPriceCents: 30000 },
      ],
      f,
    );
    const oldEquip = original.items.find(
      (item) => item.itemId === f.equipment.id,
    )!;
    const oldKit = original.items.find((item) => item.itemId === f.kit.id)!;
    await api('patch', 'equipment/' + f.equipment.id)
      .send({ name: 'Caixa nova', dailyRateCents: 20000 })
      .expect(204);
    await api('patch', 'kits/' + f.kit.id)
      .send({
        name: 'Kit novo',
        dailyRateCents: 50000,
        items: [{ equipmentId: f.equipment.id, quantity: 10 }],
      })
      .expect(204);
    await change(original, {
      notes: 'Proposta revisada',
      endAt: '2026-12-14T18:00:00-03:00',
      lines: [
        { id: oldEquip.id, quantity: 1 },
        { id: oldKit.id, quantity: 2 },
      ],
    }).expect(200);
    const saved = await read(original.quote.id);
    expect(saved).toMatchObject({
      proposalTerms: 'Proposta revisada',
      quote: { billingUnits: 2, totalCents: 146000, revision: 1 },
    });
    expect(saved.items.find((item) => item.id === oldKit.id)).toMatchObject({
      name: oldKit.name,
      unitPriceCents: 30000,
      components: oldKit.components,
    });
    await refresh(saved, oldKit.id).expect(409);
    expect(await read(saved.quote.id)).toEqual(saved);
    await api('patch', 'kits/' + f.kit.id)
      .send({ items: [{ equipmentId: f.equipment.id, quantity: 3 }] })
      .expect(204);
    await refresh(saved, oldKit.id).expect(200);
    const refreshed = await read(saved.quote.id);
    expect(refreshed.items.find((item) => item.id === oldEquip.id)).toEqual(
      saved.items.find((item) => item.id === oldEquip.id),
    );
    expect(refreshed.items.find((item) => item.id === oldKit.id)).toMatchObject(
      {
        name: 'Kit novo',
        unitPriceCents: 30000,
        components: [{ name: 'Caixa nova', quantity: 3 }],
      },
    );
    await refresh(refreshed, oldKit.id, true).expect(200);
    const newPrice = await read(saved.quote.id);
    expect(
      newPrice.items.find((item) => item.id === oldKit.id)?.unitPriceCents,
    ).toBe(50000);
    await action(newPrice, 'send').expect(200);
    const sent = await read(saved.quote.id);
    await refresh(sent, oldKit.id).expect(200);
    const revision = await read(saved.quote.id);
    expect(revision.quote).toMatchObject({ status: 'draft', revision: 2 });
    await change(revision, { lines: [] }).expect(400);
    await change(revision, {
      lines: [{ equipmentId: f.second.id, quantity: 1 }],
    }).expect(200);
    expect((await read(saved.quote.id)).items).toMatchObject([
      { itemId: f.second.id },
    ]);
  });

  it('protege revisão comercial, exige novo envio e preserva propostas recusadas e canceladas', async () => {
    const f = await fixtures(admin, 'Situações');
    const original = await create([one(f)], f);
    await action(original, 'approve').expect(409);
    await action(original, 'reject').expect(409);
    await action(original, 'send', employee).expect(200);
    const sent = await read(original.quote.id);
    await action(sent, 'revise').expect(200);
    let d = await read(original.quote.id);
    expect(d.quote).toMatchObject({ status: 'draft', revision: 2 });
    await action(sent, 'approve').expect(409);
    await change(d, { notes: 'Rascunho ajustado' }).expect(200);
    d = await read(original.quote.id);
    expect(d.quote.revision).toBe(2);
    await action(d, 'send').expect(200);
    d = await read(original.quote.id);
    await action(sent, 'approve').expect(409);
    await action(d, 'approve', employee).expect(200);
    const approved = await read(original.quote.id);
    expect(approved.quote).toMatchObject({ status: 'approved', revision: 2 });
    await change(approved, { notes: 'alteração indevida' }).expect(409);
    await refresh(approved, approved.items[0].id).expect(409);
    await action(approved, 'cancel').expect(200);
    const cancelled = await read(original.quote.id);
    expect(cancelled.quote.status).toBe('cancelled');
    expect(cancelled.items).toEqual(approved.items);
    await change(cancelled, { notes: 'alteração indevida' }).expect(409);

    const draftCancel = await create([one(f)], f);
    await action(draftCancel, 'cancel').expect(200);
    const sentCancel = await create([one(f)], f);
    await action(sentCancel, 'send').expect(200);
    await action(await read(sentCancel.quote.id), 'cancel').expect(200);
    const toReject = await create(
      [{ ...one(f), unitPriceCents: 12000 }, selectedKit(f)],
      f,
    );
    await action(toReject, 'send').expect(200);
    await action(await read(toReject.quote.id), 'reject').expect(200);
    const declined = await read(toReject.quote.id);
    await change(declined, { notes: 'alteração indevida' }).expect(409);
    await api('patch', 'equipment/' + f.equipment.id)
      .send({ name: 'Renomeado depois da recusa', dailyRateCents: 18000 })
      .expect(204);
    await api('patch', 'clients/' + f.client.id + '/status')
      .send({ status: 'INATIVO' })
      .expect(204);
    await action(declined, 'duplicate').expect(409);
    const duplication = await api(
      'post',
      `quotes/${declined.quote.id}/duplicate`,
      employee,
    )
      .send({
        version: declined.quote.version,
        clientId: main.client.id,
        eventId: main.event.id,
      })
      .expect(201);
    const duplicate = await read(duplication.body.id as string);
    expect(duplicate.quote).toMatchObject({
      status: 'draft',
      revision: 1,
      totalCents: declined.quote.totalCents,
    });
    expect(
      duplicate.items
        .map(({ id, ...item }) => {
          expect(id).not.toBe(
            declined.items.find((old) => old.itemId === item.itemId)?.id,
          );
          return item;
        })
        .sort((a, b) => a.itemId.localeCompare(b.itemId)),
    ).toEqual(
      declined.items
        .map(({ id, ...item }) => {
          expect(id).toBeDefined();
          return item;
        })
        .sort((a, b) => a.itemId.localeCompare(b.itemId)),
    );
    await api('patch', 'clients/' + f.client.id + '/status')
      .send({ status: 'ATIVO' })
      .expect(204);
    const reread = await read(toReject.quote.id);
    expect(reread).toEqual(declined);
    expect(
      await db.movimentacaoEstoque.count({
        where: { equipamentoId: f.equipment.id },
      }),
    ).toBe(0);
    expect(
      (
        await db.equipamento.findUniqueOrThrow({
          where: { id: f.equipment.id },
        })
      ).quantidadeTotal,
    ).toBe(10);
  });

  it('revalida alterações posteriores de evento, situação relacionada e estoque físico', async () => {
    const f = await fixtures(admin, 'Revalidação');
    const draft = await create([one(f, 10)], f);
    await api('patch', 'events/' + f.event.id)
      .send({ endAt: '2026-12-12T20:00:00-03:00' })
      .expect(204);
    await action(draft, 'send').expect(400);
    await change(draft, { endAt: '2026-12-12T20:00:00-03:00' }).expect(200);
    const updated = await read(draft.quote.id);
    await api('patch', 'events/' + f.event.id + '/status')
      .send({ status: 'INATIVO' })
      .expect(204);
    await change(updated, { notes: 'bloqueado' }).expect(409);
    await action(updated, 'send').expect(409);
    await api('patch', 'events/' + f.event.id + '/status')
      .send({ status: 'ATIVO' })
      .expect(204);
    await action(updated, 'send').expect(200);
    const sent = await read(draft.quote.id);
    await api('patch', 'clients/' + f.client.id + '/status')
      .send({ status: 'INATIVO' })
      .expect(204);
    await action(sent, 'approve').expect(409);
    await api('patch', 'clients/' + f.client.id + '/status')
      .send({ status: 'ATIVO' })
      .expect(204);
    await api('post', 'equipment/' + f.equipment.id + '/stock-movements')
      .send({ type: 'BAIXA', quantity: 1, reason: 'Validação' })
      .expect(201);
    await action(sent, 'approve').expect(409);
    expect(await read(sent.quote.id)).toEqual(sent);
    await action(sent, 'reject').expect(200);
  });

  it('exige o cliente do evento no cadastro, na edição, na duplicação e no PostgreSQL', async () => {
    const other = await fixtures(admin, 'Outro vínculo');
    const body = input([{ ...one(), unitPriceCents: 12345 }]);
    await api('post', 'quotes')
      .send({ ...body, clientId: other.client.id })
      .expect(400, { statusCode: 400, message: 'event-client-mismatch' });
    const draft = await create([{ ...one(), unitPriceCents: 12345 }]);
    await change(draft, { clientId: other.client.id }).expect(400);
    await change(draft, { eventId: other.event.id }).expect(400);
    const foreignKey = {
      code: 'P2010',
      meta: { driverAdapterError: { cause: { originalCode: '23503' } } },
    };
    await expect(
      db.$executeRaw`UPDATE orcamentos SET cliente_id=${other.client.id}::uuid WHERE id=${draft.quote.id}::uuid`,
    ).rejects.toMatchObject(foreignKey);
    await expect(
      db.$executeRaw`UPDATE eventos SET cliente_id=${other.client.id}::uuid WHERE id=${main.event.id}::uuid`,
    ).rejects.toMatchObject({
      code: 'P2010',
      meta: { driverAdapterError: { cause: { originalCode: '23001' } } },
    });
    await change(draft, {
      clientId: other.client.id,
      eventId: other.event.id,
      startAt: '2026-12-11T17:00:00-03:00',
    }).expect(200);
    const amended = await read(draft.quote.id);
    expect(amended.quote).toMatchObject({
      billingUnits: 2,
      totalCents: 24690,
      period: { startAt: '2026-12-11T20:00:00.000Z' },
    });
    expect(amended.items[0]).toMatchObject({
      id: draft.items[0].id,
      unitPriceCents: 12345,
    });
    await action(amended, 'send').expect(200);
    await action(await read(draft.quote.id), 'reject').expect(200);
    const rejected = await read(draft.quote.id);
    await api('post', `quotes/${draft.quote.id}/duplicate`)
      .send({ version: rejected.quote.version, clientId: main.client.id })
      .expect(400);
    const copy = await action(rejected, 'duplicate').expect(201);
    expect((await read(copy.body.id as string)).quote.period).toEqual(
      amended.quote.period,
    );
    expect(await read(draft.quote.id)).toEqual(rejected);
    await api('patch', 'events/' + other.event.id + '/status')
      .send({ status: 'INATIVO' })
      .expect(204);
    await api('post', 'quotes')
      .send(input([one(other)], other))
      .expect(409);
    await api('patch', 'events/' + other.event.id + '/status')
      .send({ status: 'ATIVO' })
      .expect(204);
    await api('patch', 'clients/' + other.client.id + '/status')
      .send({ status: 'INATIVO' })
      .expect(204);
    await api('post', 'quotes')
      .send(input([one(other)], other))
      .expect(409);
  });

  it('serializa o cadastro de propostas com a desativação e com a mudança de período', async () => {
    for (const changeTarget of ['client', 'event', 'period'] as const) {
      const f = await fixtures(admin, 'Concorrência ' + changeTarget);
      const changeRequest =
        changeTarget === 'client'
          ? api('patch', 'clients/' + f.client.id + '/status').send({
              status: 'INATIVO',
            })
          : changeTarget === 'event'
            ? api('patch', 'events/' + f.event.id + '/status').send({
                status: 'INATIVO',
              })
            : api('patch', 'events/' + f.event.id).send({
                endAt: '2026-12-12T20:00:00-03:00',
              });
      const [creation, amendment] = await Promise.all([
        api('post', 'quotes').send(input([one(f)], f)),
        changeRequest,
      ]);
      const failure = changeTarget === 'period' ? 400 : 409;
      expect(amendment.status).toBe(204);
      expect([201, failure]).toContain(creation.status);
      await api('post', 'quotes')
        .send(input([one(f)], f))
        .expect(failure);
      if (creation.status === 201)
        await action(await read(creation.body.id as string), 'send').expect(
          failure,
        );
    }
  });

  it('serializa revisão, aprovação, recusa, cancelamento e edições simultâneas', async () => {
    const f = await fixtures(admin, 'Concorrência');
    for (const competing of ['revise', 'reject', 'cancel']) {
      const original = await create([one(f)], f);
      await action(original, 'send').expect(200);
      const sent = await read(original.quote.id);
      const rs = await Promise.all([
        action(sent, 'approve'),
        action(sent, competing, employee),
      ]);
      expect(rs.map((response) => response.status).sort()).toEqual([200, 409]);
      const final = await read(sent.quote.id);
      expect(final.quote.status).toBe(
        rs[0].status === 200
          ? 'approved'
          : { revise: 'draft', reject: 'declined', cancel: 'cancelled' }[
              competing
            ],
      );
    }
    const draft = await create([one(f)], f);
    const [a, b] = await Promise.all([
      change(draft, {
        lines: [{ id: draft.items[0].id, quantity: 2 }],
        notes: 'A',
      }),
      change(draft, { lines: [selectedKit(f)], notes: 'B' }, employee),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    const final = await read(draft.quote.id);
    if (a.status === 200)
      expect(final).toMatchObject({
        proposalTerms: 'A',
        items: [{ id: draft.items[0].id, quantity: 2 }],
      });
    else
      expect(final).toMatchObject({
        proposalTerms: 'B',
        items: [{ itemId: f.kit.id, quantity: 1 }],
      });
    expect(final.items).toHaveLength(1);
  });

  it('captura uma composição consistente e coordena a validação com a baixa de estoque', async () => {
    const f = await fixtures(admin, 'Bloqueios');
    const [capture, edit] = await Promise.all([
      api('post', 'quotes').send(input([selectedKit(f)], f)),
      api('patch', 'kits/' + f.kit.id).send({
        name: 'Composição nova',
        dailyRateCents: 40100,
        items: [
          { equipmentId: f.equipment.id, quantity: 4 },
          { equipmentId: f.second.id, quantity: 2 },
        ],
      }),
    ]);
    expect([capture.status, edit.status]).toEqual([201, 204]);
    const captured = (await read(capture.body.id as string)).items[0];
    if (captured.name === f.kit.nome)
      expect(captured).toMatchObject({
        unitPriceCents: 35000,
        components: [{ quantity: 2 }],
      });
    else {
      expect(captured).toMatchObject({
        name: 'Composição nova',
        unitPriceCents: 40100,
      });
      expect(captured.components.map((part) => part.quantity).sort()).toEqual([
        2, 4,
      ]);
    }
    const [createResult, retire] = await Promise.all([
      api('post', 'quotes').send(input([one(f, 10)], f)),
      api('post', 'equipment/' + f.equipment.id + '/stock-movements').send({
        type: 'BAIXA',
        quantity: 1,
        reason: 'Concorrência',
      }),
    ]);
    expect(retire.status).toBe(201);
    expect([201, 409]).toContain(createResult.status);
    if (createResult.status === 201)
      await action(await read(createResult.body.id as string), 'send').expect(
        409,
      );
    await api('post', 'quotes')
      .send(input([one(f, 10)], f))
      .expect(409);
  });

  it('rejeita violações SQL de empresas, relacionamento exclusivo, quantidades e aritmética', async () => {
    const d = await create([one(), selectedKit()]);
    const kit = d.items.find((item) => item.itemId === main.kit.id)!;
    const equipment = d.items.find(
      (item) => item.itemId === main.equipment.id,
    )!;
    const check = {
      code: 'P2010',
      meta: { driverAdapterError: { cause: { originalCode: '23514' } } },
    };
    const fk = {
      code: 'P2010',
      meta: { driverAdapterError: { cause: { originalCode: '23503' } } },
    };
    await expect(
      db.$executeRaw`UPDATE orcamentos SET cliente_id=${foreign.client.id}::uuid WHERE id=${d.quote.id}::uuid`,
    ).rejects.toMatchObject(fk);
    await expect(
      db.$executeRaw`UPDATE orcamentos SET evento_id=${foreign.event.id}::uuid WHERE id=${d.quote.id}::uuid`,
    ).rejects.toMatchObject(fk);
    await expect(
      db.$executeRaw`UPDATE itens_orcamento SET equipamento_id=${foreign.equipment.id}::uuid WHERE id=${equipment.id}::uuid`,
    ).rejects.toMatchObject(fk);
    await expect(
      db.$executeRaw`UPDATE itens_orcamento SET kit_id=${foreign.kit.id}::uuid WHERE id=${kit.id}::uuid`,
    ).rejects.toMatchObject(fk);
    await expect(
      db.$executeRaw`UPDATE itens_orcamento SET kit_id=${main.kit.id}::uuid WHERE id=${equipment.id}::uuid`,
    ).rejects.toMatchObject(check);
    await expect(
      db.$executeRaw`UPDATE itens_orcamento SET kit_id=NULL WHERE id=${kit.id}::uuid`,
    ).rejects.toMatchObject(check);
    await expect(
      db.$executeRaw`UPDATE itens_orcamento SET quantidade=0 WHERE id=${equipment.id}::uuid`,
    ).rejects.toMatchObject(check);
    await expect(
      db.$executeRaw`UPDATE itens_orcamento SET valor_diaria='NaN'::numeric WHERE id=${equipment.id}::uuid`,
    ).rejects.toMatchObject(check);
    await expect(
      db.$executeRaw`UPDATE itens_orcamento SET valor_total=1 WHERE id=${equipment.id}::uuid`,
    ).rejects.toMatchObject(check);
    await expect(
      db.$executeRaw`UPDATE orcamentos SET data_fim_locacao=data_inicio_locacao WHERE id=${d.quote.id}::uuid`,
    ).rejects.toMatchObject(check);
    await expect(
      db.$executeRaw`UPDATE orcamentos SET numero_diarias=0 WHERE id=${d.quote.id}::uuid`,
    ).rejects.toMatchObject(check);
    await expect(
      db.$executeRaw`UPDATE orcamentos SET revisao=0 WHERE id=${d.quote.id}::uuid`,
    ).rejects.toMatchObject(check);
    const part = {
      empresaId: admin.company,
      itemOrcamentoId: kit.id,
      equipamentoId: main.equipment.id,
      nomeEquipamento: main.equipment.nome,
      quantidadePorKit: 2,
    };
    await expect(
      db.componenteItemOrcamento.create({ data: part }),
    ).rejects.toMatchObject({ code: 'P2002' });
    await expect(
      db.componenteItemOrcamento.create({
        data: { ...part, equipamentoId: foreign.equipment.id },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
    await expect(
      db.$executeRaw`UPDATE componentes_item_orcamento SET quantidade_por_kit=0 WHERE item_orcamento_id=${kit.id}::uuid`,
    ).rejects.toMatchObject(check);
  });

  it('faz rollback do orçamento e da edição quando a gravação de um componente falha', async () => {
    await db.$executeRaw`
      CREATE FUNCTION quote07_test_reject_component() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF EXISTS (
          SELECT 1 FROM eventos e JOIN orcamentos o ON o.evento_id=e.id
          JOIN itens_orcamento i ON i.orcamento_id=o.id
          WHERE i.id=NEW.item_orcamento_id AND e.nome LIKE '%Rejeitar componente 07%'
        ) THEN RAISE EXCEPTION 'falha induzida no componente'; END IF;
        RETURN NEW;
      END $$
    `;
    try {
      await db.$executeRaw`
        CREATE TRIGGER quote07_test_reject_component BEFORE INSERT ON componentes_item_orcamento
        FOR EACH ROW EXECUTE FUNCTION quote07_test_reject_component()
      `;
      const f = await fixtures(admin, 'Rejeitar componente 07');
      const created = await create([one(f)], f);
      await api('post', 'quotes')
        .send(input([selectedKit(f)], f))
        .expect(500);
      await change(created, {
        lines: [selectedKit(f)],
        notes: 'Não persistir',
      }).expect(500);
      expect(await read(created.quote.id)).toEqual(created);
      expect(
        await db.orcamento.count({
          where: { empresaId: admin.company, eventoId: f.event.id },
        }),
      ).toBe(1);
      expect(
        await db.itemOrcamento.count({
          where: { empresaId: admin.company, orcamentoId: created.quote.id },
        }),
      ).toBe(1);
    } finally {
      await db.$executeRaw`DROP TRIGGER IF EXISTS quote07_test_reject_component ON componentes_item_orcamento`;
      await db.$executeRaw`DROP FUNCTION quote07_test_reject_component()`;
    }
  });

  it('exporta todas as situações em leitura, preservando revisão, versão e reservas', async () => {
    const group = await fixtures(admin, 'Situações do PDF');
    const beforeReservations = await db.reserva.count({
      where: { empresaId: admin.company },
    });
    const beforeMovements = await db.movimentacaoEstoque.count({
      where: { empresaId: admin.company },
    });
    for (const [state, transition, label] of [
      ['draft', [], 'Rascunho'],
      ['sent', ['send'], 'Enviado'],
      ['approved', ['send', 'approve'], 'Aprovado'],
      ['declined', ['send', 'reject'], 'Recusado'],
      ['cancelled', ['cancel'], 'Cancelado'],
    ] as const) {
      let quote = await create([one(group)], group);
      for (const verb of transition) {
        await action(quote, verb).expect(200);
        quote = await read(quote.quote.id);
      }
      expect(quote.quote.status).toBe(state);
      const output = await pdf(quote, state === 'draft' ? admin : employee);
      expect(output.filename).toContain('-rev-01.pdf');
      if (output.text !== undefined) {
        expect(output.text).toContain('Situação: ' + label);
        if (state === 'draft')
          expect(output.text).toContain('Documento não definitivo');
        if (state === 'declined' || state === 'cancelled')
          expect(output.text).toContain(label.toUpperCase());
      }
      expect(await read(quote.quote.id)).toEqual(quote);
    }
    expect(
      await db.reserva.count({ where: { empresaId: admin.company } }),
    ).toBe(beforeReservations);
    expect(
      await db.movimentacaoEstoque.count({
        where: { empresaId: admin.company },
      }),
    ).toBe(beforeMovements);
  });

  it('isola o PDF por empresa e aplica o guard também à rota binária', async () => {
    const own = await create([one()]);
    const other = await create([one(foreign)], foreign, foreignEmployee);
    const path = (id: string) => `quotes/${id}/pdf`;
    await http()
      .get('/api/' + path(own.quote.id))
      .expect(401);
    await api('get', path(own.quote.id), {
      ...admin,
      token: 'inválido',
    }).expect(401);
    await api('get', path(own.quote.id), pending).expect(403);
    await api('get', path('not-uuid')).expect(400);
    const missing = await api('get', path(randomUUID())).expect(404);
    for (const owner of [admin, employee]) {
      const outside = await api('get', path(other.quote.id), owner)
        .query({ empresaId: foreignAdmin.company })
        .expect(404);
      expect(outside.body).toEqual(missing.body);
      const legitimate = await pdf(own, owner, {
        empresaId: foreignAdmin.company,
        totalCents: 0,
      });
      if (legitimate.text !== undefined) {
        expect(legitimate.text).toContain('Cliente Principal');
        expect(legitimate.text).not.toContain('Cliente Externo');
        expect(legitimate.text).toContain('R$ 150,00');
      }
    }
    await api('get', path(own.quote.id), foreignEmployee).expect(404);
  });

  it('exporta preços, nomes e composição históricos após mudar catálogo e revisão', async () => {
    const group = await fixtures(admin, 'Histórico PDF');
    let quote = await create(
      [{ equipmentId: group.second.id, quantity: 1 }, selectedKit(group, 2)],
      group,
    );
    await change(quote, { notes: 'Marcador de observação interna' }).expect(
      200,
    );
    quote = await read(quote.quote.id);
    await action(quote, 'send').expect(200);
    quote = await read(quote.quote.id);
    await action(quote, 'revise').expect(200);
    quote = await read(quote.quote.id);
    await api('patch', 'equipment/' + group.second.id)
      .send({ dailyRateCents: 20000, name: 'Equipamento renomeado' })
      .expect(204);
    await api('patch', 'equipment/' + group.second.id + '/status')
      .send({ status: 'INATIVO' })
      .expect(204);
    await api('patch', 'kits/' + group.kit.id)
      .send({ items: [{ equipmentId: group.equipment.id, quantity: 3 }] })
      .expect(204);
    const output = await pdf(quote);
    expect(output.filename).toContain('-rev-02.pdf');
    if (output.text !== undefined) {
      for (const text of [
        'R$ 150,00',
        'R$ 850,00',
        'Microfone Histórico PDF',
        '2 por kit · 4 no total',
        'Revisão 02',
      ])
        expect(output.text).toContain(text);
      for (const text of [
        'R$ 200,00',
        'Equipamento renomeado',
        '3 por kit',
        'Marcador de observação interna',
      ])
        expect(output.text).not.toContain(text);
    }
    expect(await read(quote.quote.id)).toEqual(quote);
  });

  it('lê uma única revisão durante uma edição concorrente e rejeita divergência persistida', async () => {
    const group = await fixtures(admin, 'Concorrência PDF');
    let before = await create(
      [{ ...one(group, 2), unitPriceCents: 10001 }],
      group,
    );
    await action(before, 'send').expect(200);
    before = await read(before.quote.id);
    const [download] = await Promise.all([
      pdf(before),
      change(before, {
        lines: [{ id: before.items[0].id, quantity: 3, unitPriceCents: 30001 }],
      }).expect(200),
    ]);
    const after = await read(before.quote.id);
    expect(after.quote.revision).toBe(2);
    const original = download.filename.includes('-rev-01.pdf');
    expect(download.filename).toContain(
      original ? '-rev-01.pdf' : '-rev-02.pdf',
    );
    if (download.text !== undefined) {
      expect(download.text).toContain(original ? 'R$ 200,02' : 'R$ 900,03');
      expect(download.text).not.toContain(original ? 'R$ 900,03' : 'R$ 200,02');
      expect(download.text).toContain(original ? 'Revisão 01' : 'Revisão 02');
    }
    const updated = await pdf(after, employee);
    expect(updated.filename).toContain('-rev-02.pdf');
    if (updated.text !== undefined) expect(updated.text).toContain('R$ 900,03');
    await db.orcamento.update({
      where: { id: after.quote.id },
      data: { valorTotal: '0.01' },
    });
    const response = await api('get', `quotes/${after.quote.id}/pdf`).expect(
      422,
    );
    expect(response.body.message).toBe('quote-pdf-inconsistent');
  });

  it('pagina, busca, filtra e isola listagem, opções e operações para os dois perfis', async () => {
    const group = await fixtures(admin, 'Paginação');
    const own = await create([one(group)], group, employee);
    for (let index = 0; index < 7; index++) await create([one(group)], group);
    const external = await create([one(foreign)], foreign, foreignEmployee);
    const page = await api('get', 'quotes', employee)
      .query({ search: group.event.nome, status: 'draft', page: 2 })
      .expect(200);
    expect(page.body.filteredTotal).toBe(8);
    expect(page.body.quotes).toHaveLength(1);
    expect(page.body.counts.total).toBe(
      await db.orcamento.count({ where: { empresaId: employee.company } }),
    );
    const byReference = await api('get', 'quotes')
      .query({ search: own.quote.id.slice(0, 8) })
      .expect(200);
    expect(byReference.body.quotes).toMatchObject([{ id: own.quote.id }]);
    const options = await api('get', 'quotes/options', employee).expect(200);
    expect(options.body.clients).not.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: foreign.client.id }),
      ]),
    );
    expect(options.body.events).toBeUndefined();
    const eventOptions = await api('get', 'events/options', employee)
      .query({ clientId: main.client.id })
      .expect(200);
    expect(eventOptions.body.events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: main.event.id,
          startAt: '2026-12-12T21:00:00.000Z',
        }),
      ]),
    );
    for (const account of [admin, employee]) {
      for (const attributes of [
        { clientId: foreign.client.id },
        { eventId: foreign.event.id },
        { lines: [one(foreign)] },
        { lines: [selectedKit(foreign)] },
      ])
        await api('post', 'quotes', account)
          .send({ ...input([one(group)], group), ...attributes })
          .expect(404);
      await api('get', 'quotes/' + external.quote.id, account).expect(404);
      await change(external, { notes: 'externo' }, account).expect(404);
      for (const verb of [
        'send',
        'approve',
        'reject',
        'cancel',
        'revise',
        'duplicate',
      ])
        await action(external, verb, account).expect(404);
      await api(
        'post',
        `quotes/${external.quote.id}/items/${external.items[0].id}/refresh`,
        account,
      )
        .send({ version: external.quote.version })
        .expect(404);
    }
    await api(
      'post',
      'equipment/' + main.equipment.id + '/stock-movements',
      employee,
    )
      .send({ type: 'BAIXA', quantity: 1, reason: 'Teste acesso' })
      .expect(201);
    await api('get', 'quotes', { ...admin, token: 'inválido' }).expect(401);
    await api('get', 'quotes', pending).expect(403);
    await db.usuario.update({
      where: { id: employee.id },
      data: { status: 'INATIVO' },
    });
    await api('get', 'quotes', employee).expect(401);
    await api('get', `quotes/${own.quote.id}/pdf`, employee).expect(401);
    await db.empresa.update({
      where: { id: foreignAdmin.company },
      data: { status: 'INATIVA' },
    });
    await api('get', 'quotes', foreignAdmin).expect(401);
  });
});
