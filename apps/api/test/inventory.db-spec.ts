import 'dotenv/config';
import { randomBytes, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { Role, type AuthContext } from '../src/common/types/auth-context';
import { configureApp } from '../src/configure-app';
import { EquipmentService } from '../src/modules/inventory/equipment.service';
import { hashPassword } from '../src/modules/identity/password';
import { PrismaService } from '../src/prisma/prisma.service';

const suite =
  process.env.EVENTRENT_IDENTITY_DB_TEST === '1' ? describe : describe.skip;
const password = 'teste-ficticio-estoque';

suite('Categorias, equipamentos e estoque no PostgreSQL', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let admin: { actor: AuthContext; token: string };
  let employee: typeof admin;
  let external: typeof admin;
  let pending: typeof admin;

  const http = () => request(app.getHttpServer());
  const get = (path: string, token = admin.token) =>
    http().get(`/api/${path}`).set('Authorization', `Bearer ${token}`);
  const post = (path: string, token = admin.token) =>
    http().post(`/api/${path}`).set('Authorization', `Bearer ${token}`);
  const patch = (path: string, token = admin.token) =>
    http().patch(`/api/${path}`).set('Authorization', `Bearer ${token}`);
  const movement = (
    id: string,
    type: string,
    quantity: number,
    token = admin.token,
  ) =>
    post(`equipment/${id}/stock-movements`, token).send({
      type,
      quantity,
      reason: 'Teste de estoque',
    });
  const categoryStatus = (id: string, status: string, token = admin.token) =>
    patch(`categories/${id}/status`, token).send({ status });
  const equipmentStatus = (id: string, status: string, token = admin.token) =>
    patch(`equipment/${id}/status`, token).send({ status });
  const history = (id: string, token = admin.token) =>
    get(`equipment/${id}/stock-movements`, token);
  const payload = (
    categoryId: string,
    quantity = 0,
    name = 'Equipamento de teste',
  ) => ({
    name,
    characteristics: 'Descrição',
    categoryId,
    initialQuantity: quantity,
    dailyRateCents: 12999,
  });
  async function category(name = 'Categoria de teste', token = admin.token) {
    const { body } = await post('categories', token)
      .send({ name, description: 'Descrição' })
      .expect(201);
    return (body as { id: string }).id;
  }
  async function equipment(categoryId: string, quantity = 0, name?: string) {
    const { body } = await post('equipment')
      .send(payload(categoryId, quantity, name))
      .expect(201);
    return (body as { id: string }).id;
  }
  async function physical(id: string) {
    const row = await prisma.equipamento.findUniqueOrThrow({
      where: { id },
      select: {
        quantidadeTotal: true,
        movimentacoes: {
          orderBy: { id: 'asc' },
          select: { tipo: true, quantidade: true },
        },
      },
    });
    const ledger = row.movimentacoes.reduce(
      (sum, item) =>
        sum + (item.tipo === 'BAIXA' ? -item.quantidade : item.quantidade),
      0,
    );
    expect(row.quantidadeTotal).toBe(ledger);
    return row;
  }

  beforeAll(async () => {
    const db = new URL(process.env.DATABASE_URL ?? '');
    if (!/^\/eventrent_identity_test_[a-z0-9_]+$/.test(db.pathname))
      throw new Error('Use um banco descartável.');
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
          nome: 'Empresa de teste',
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
          nome: 'Responsável de teste',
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
        actor: { companyId, role, userId: id },
        token: (body as { accessToken: string }).accessToken,
      };
    }
    admin = await signIn(a.id, Role.Administrator);
    employee = await signIn(a.id, Role.Employee);
    external = await signIn(b.id, Role.Administrator);
    pending = await signIn(a.id, Role.Employee, true);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('cadastra, pagina, filtra, detalha e altera situação de categorias sem equipamento ativo', async () => {
    const id = await category('Filtro categoria 1');
    for (let i = 2; i <= 5; i++) await category(`Filtro categoria ${i}`);
    await category('Filtro categoria externa', external.token);
    const first = await get('categories', employee.token)
      .query({ search: 'filtro categoria', pageSize: 4 })
      .expect(200);
    expect(first.body).toMatchObject({ filteredTotal: 5, canCreate: true });
    expect(first.body.records).toHaveLength(4);
    const last = await get('categories')
      .query({ search: 'filtro categoria', page: 2, pageSize: 4 })
      .expect(200);
    expect(last.body.records).toMatchObject([{ name: 'Filtro categoria 5' }]);
    await get(`categories/${id}`, employee.token).expect(200);
    await patch(`categories/${id}`)
      .send({ name: 'Categoria editada', description: null })
      .expect(204);
    await patch(`categories/${id}`)
      .send({ empresaId: external.actor.companyId })
      .expect(400);
    await post('categories').send({ description: 'Sem nome' }).expect(400);
    await categoryStatus(id, 'INATIVA').expect(204);
    const filtered = await get('categories')
      .query({ status: 'inactive', search: 'Categoria editada' })
      .expect(200);
    expect(filtered.body.records).toMatchObject([{ id, status: 'inactive' }]);
    await categoryStatus(id, 'ATIVA').expect(204);
    const detail = await get(`categories/${id}`).expect(200);
    expect(detail.body).toMatchObject({
      record: { name: 'Categoria editada', status: 'active' },
      equipmentCount: 0,
    });
    expect(detail.body.record).not.toHaveProperty('empresaId');
  });

  it('cria estoque inicial, edita dados cadastrais e preserva saldo e histórico na desativação', async () => {
    const a = await category('Origem de equipamentos');
    const b = await category('Destino de equipamentos');
    const id = await equipment(a, 10, 'Unidade de equipamento');
    const zero = await equipment(a, 0);
    expect((await physical(zero)).movimentacoes).toHaveLength(0);
    const initial = await history(id).expect(200);
    expect(initial.body.movements).toMatchObject([
      {
        type: 'ENTRADA',
        quantity: 10,
        reason: 'Estoque inicial',
        registeredBy: 'Responsável de teste',
      },
    ]);
    const detail = await get(`equipment/${id}`, employee.token).expect(200);
    expect(detail.body.equipment).toMatchObject({
      quantityTotal: 10,
      dailyRateCents: 12999,
      registrationStatus: 'active',
      actions: { edit: true, stock: true },
    });
    expect(detail.body.equipment).not.toHaveProperty('empresaId');
    await patch(`equipment/${id}`)
      .send({
        name: 'Nome alterado',
        categoryId: b,
        dailyRateCents: 999999999999,
      })
      .expect(204);
    const filtered = await get('equipment')
      .query({ categoryId: b, search: 'alterado', status: 'active' })
      .expect(200);
    expect(filtered.body.equipment).toMatchObject([
      { id, quantityTotal: 10, dailyRateCents: 999999999999 },
    ]);
    await patch(`equipment/${id}`).send({ initialQuantity: 1 }).expect(400);
    await patch(`equipment/${id}`).send({ quantityTotal: 1 }).expect(400);
    await categoryStatus(b, 'INATIVA').expect(409, {
      statusCode: 409,
      message: 'category-has-active-equipment',
    });
    await equipmentStatus(id, 'INATIVO').expect(204);
    await categoryStatus(b, 'INATIVA').expect(204);
    await equipmentStatus(id, 'ATIVO').expect(409);
    await categoryStatus(b, 'ATIVA').expect(204);
    await equipmentStatus(id, 'ATIVO').expect(204);
    expect(await physical(id)).toEqual({
      quantidadeTotal: 10,
      movimentacoes: [{ tipo: 'ENTRADA', quantidade: 10 }],
    });
  });

  it('rejeita equipamentos inválidos e mantém o cadastro atômico quando o lançamento inicial falha', async () => {
    const a = await category();
    for (const invalid of [
      { initialQuantity: -1 },
      { initialQuantity: 1.2 },
      { initialQuantity: 2147483648 },
      { dailyRateCents: -1 },
      { dailyRateCents: 10.1 },
      { dailyRateCents: 1000000000000 },
      { dailyRateCents: '12' },
      { dailyRateCents: undefined },
      { name: undefined },
      { characteristics: undefined },
      { categoryId: undefined },
    ])
      await post('equipment')
        .send({ ...payload(a), ...invalid })
        .expect(400);
    await post('equipment').send(payload(randomUUID())).expect(404);
    await categoryStatus(a, 'INATIVA').expect(204);
    await post('equipment').send(payload(a)).expect(409);
    await categoryStatus(a, 'ATIVA').expect(204);
    const service = app.get(EquipmentService);
    const badActor = { ...admin.actor, userId: external.actor.userId };
    const name = 'Cadastro com rollback';
    await expect(
      service.create(badActor, payload(a, 5, name)),
    ).rejects.toMatchObject({ code: 'P2003' });
    expect(
      await prisma.equipamento.count({
        where: { empresaId: admin.actor.companyId, nome: name },
      }),
    ).toBe(0);
  });

  it('registra entradas, baixas e ajustes assinados; bloqueia quantidades inválidas e reverte lançamentos que falham', async () => {
    const id = await equipment(await category(), 10);
    for (const [type, quantity] of [
      ['ENTRADA', 5],
      ['BAIXA', 4],
      ['AJUSTE', 3],
      ['AJUSTE', -2],
    ] as const) {
      await movement(id, type, quantity).expect(201);
    }
    for (const quantity of [0, 1.5, 2147483648, -2147483649])
      await movement(id, 'AJUSTE', quantity).expect(400);
    await movement(id, 'BAIXA', -1).expect(400);
    await movement(id, 'BAIXA', 13).expect(409, {
      statusCode: 409,
      message: 'insufficient-stock',
    });
    await movement(id, 'AJUSTE', -13).expect(409);
    await movement(id, 'AJUSTE', -2147483648).expect(409);
    await movement(id, 'ENTRADA', 2147483647).expect(409, {
      statusCode: 409,
      message: 'stock-limit',
    });
    await post(`equipment/${id}/stock-movements`)
      .send({ type: 'ENTRADA', quantity: 1, reason: '  ' })
      .expect(400);
    const before = await physical(id);
    expect(before.quantidadeTotal).toBe(12);
    await expect(
      app
        .get(EquipmentService)
        .move({ ...admin.actor, userId: external.actor.userId }, id, {
          type: 'ENTRADA',
          quantity: 2,
          reason: 'Movimentação com rollback',
        }),
    ).rejects.toMatchObject({ code: 'P2003' });
    expect(await physical(id)).toEqual(before);
    const rows = await prisma.movimentacaoEstoque.findMany({
      where: { equipamentoId: id },
      select: { empresaId: true, registradoPorId: true },
    });
    expect(rows).toHaveLength(5);
    expect(
      rows.every(
        (row) =>
          row.empresaId === admin.actor.companyId &&
          row.registradoPorId === admin.actor.userId,
      ),
    ).toBe(true);
  });

  it('serializa baixas concorrentes e acumula ambas as entradas concorrentes', async () => {
    const a = await category();
    const low = await equipment(a, 10);
    const high = await equipment(a, 10);
    const lowResult = await Promise.all([
      movement(low, 'BAIXA', 7, employee.token),
      movement(low, 'BAIXA', 7),
    ]);
    expect(lowResult.map((row) => row.status).sort()).toEqual([201, 409]);
    expect(await physical(low)).toMatchObject({ quantidadeTotal: 3 });
    expect(
      (await physical(low)).movimentacoes.filter((row) => row.tipo === 'BAIXA'),
    ).toHaveLength(1);
    const highResult = await Promise.all([
      movement(high, 'ENTRADA', 5, employee.token),
      movement(high, 'ENTRADA', 5),
    ]);
    expect(highResult.map((row) => row.status)).toEqual([201, 201]);
    expect(await physical(high)).toMatchObject({ quantidadeTotal: 20 });
    expect((await physical(high)).movimentacoes).toHaveLength(3);
  });

  it('não permite equipamento ativo em categoria desativada em corridas com cadastro, transferência ou reativação', async () => {
    const source = await category();
    const toTransfer = await equipment(source);
    const toReactivate = await equipment(await category());
    await equipmentStatus(toReactivate, 'INATIVO').expect(204);
    const row = await prisma.equipamento.findUniqueOrThrow({
      where: { id: toReactivate },
      select: { categoriaId: true },
    });
    const destination = await category();
    const fresh = await category();
    const pairs = [
      [
        categoryStatus(fresh, 'INATIVA'),
        post('equipment', employee.token).send(payload(fresh)),
      ],
      [
        categoryStatus(destination, 'INATIVA'),
        patch(`equipment/${toTransfer}`).send({ categoryId: destination }),
      ],
      [
        categoryStatus(row.categoriaId, 'INATIVA'),
        equipmentStatus(toReactivate, 'ATIVO', employee.token),
      ],
    ];
    for (const pair of pairs) {
      const responses = await Promise.all(pair);
      expect(
        responses.filter((response) => response.status === 409),
      ).toHaveLength(1);
      expect(
        responses.filter(
          (response) => response.status === 201 || response.status === 204,
        ),
      ).toHaveLength(1);
    }
    expect(
      await prisma.equipamento.count({
        where: {
          empresaId: admin.actor.companyId,
          status: 'ATIVO',
          categoria: { status: 'INATIVA' },
        },
      }),
    ).toBe(0);
  });

  it('permite ao Funcionário gerenciar catálogo próprio e movimentar estoque dentro dos limites', async () => {
    const staff = employee.token;
    const a = await category('Categoria do Funcionário', staff);
    const b = await category('Categoria de fora', external.token);
    await post('categories', staff).send({ name: '   ' }).expect(400);
    await patch(`categories/${a}`, staff)
      .send({ name: 'Categoria editada pelo Funcionário' })
      .expect(204);
    await categoryStatus(a, 'INATIVA', staff).expect(204);
    await post('equipment', staff).send(payload(a, 4)).expect(409);
    await categoryStatus(a, 'ATIVA', staff).expect(204);
    await patch(`categories/${b}`, staff)
      .send({ name: 'Outra empresa' })
      .expect(404);
    await categoryStatus(b, 'INATIVA', staff).expect(404);
    await post('equipment', staff).send(payload(b, 4)).expect(404);
    const {
      body: { id },
    } = await post('equipment', staff)
      .send(payload(a, 5, 'Equipamento do Funcionário'))
      .expect(201);
    await patch(`equipment/${id}`, staff)
      .send({ name: 'Equipamento editado' })
      .expect(204);
    await patch(`equipment/${id}`, staff)
      .send({ initialQuantity: 99 })
      .expect(400);
    await categoryStatus(a, 'INATIVA', staff).expect(409);
    await equipmentStatus(id, 'INATIVO', staff).expect(204);
    expect(
      await prisma.equipamento.findUniqueOrThrow({ where: { id } }),
    ).toMatchObject({ status: 'INATIVO' });
    await equipmentStatus(id, 'ATIVO', staff).expect(204);
    const foreignEquipment = (
      await post('equipment', external.token).send(payload(b)).expect(201)
    ).body.id as string;
    await patch(`equipment/${foreignEquipment}`, staff)
      .send({ name: 'Outra empresa' })
      .expect(404);
    await equipmentStatus(foreignEquipment, 'INATIVO', staff).expect(404);
    await history(foreignEquipment, staff).expect(404);
    await movement(foreignEquipment, 'BAIXA', 1, staff).expect(404);
    await movement(id, 'ENTRADA', 0, staff).expect(400);
    await post(`equipment/${id}/stock-movements`, staff)
      .send({ type: 'BAIXA', quantity: 1, reason: ' ' })
      .expect(400);
    await post(`equipment/${id}/stock-movements`, staff)
      .send({
        type: 'BAIXA',
        quantity: 1,
        reason: 'Tentativa inválida',
        registradoPorId: admin.actor.userId,
      })
      .expect(400);
    const started = await prisma.$queryRaw<
      { now: Date }[]
    >`SELECT clock_timestamp() AS now`;
    await movement(id, 'ENTRADA', 4, staff).expect(201);
    await movement(id, 'BAIXA', 1, staff).expect(201);
    await movement(id, 'AJUSTE', 2, staff).expect(201);
    await movement(id, 'AJUSTE', -3, staff).expect(201);
    await movement(id, 'AJUSTE', -8, staff).expect(409);
    expect(await physical(id)).toMatchObject({ quantidadeTotal: 7 });
    const records = await prisma.movimentacaoEstoque.findMany({
      where: { equipamentoId: id },
    });
    expect(records).toHaveLength(5);
    expect(
      records.every(
        ({ registradoPorId }) => registradoPorId === employee.actor.userId,
      ),
    ).toBe(true);
    expect(
      records.filter(
        ({ criadoEm }) =>
          criadoEm.getTime() >= Math.floor(started[0].now.getTime()),
      ).length,
    ).toBeGreaterThanOrEqual(4);
    await http()
      .post('/api/categories')
      .send({ name: 'Sem sessão' })
      .expect(401);
    await post('equipment', pending.token).send(payload(a)).expect(403);
  });

  it('impõe permissões e isolamento no HTTP e protege relacionamentos e limites com constraints do PostgreSQL', async () => {
    const a = await category();
    const b = await category('Outra empresa', external.token);
    const id = await equipment(a);
    await get(`categories/${a}`, external.token).expect(404);
    await get(`equipment/${id}`, external.token).expect(404);
    await patch(`equipment/${id}`, external.token)
      .send({ name: 'Tentativa cruzada' })
      .expect(404);
    await history(id, external.token).expect(404);
    await movement(id, 'ENTRADA', 1, external.token).expect(404);
    await post('equipment').send(payload(b)).expect(404);
    const own = await history(id, employee.token).expect(200);
    expect(own.body.canMove).toBe(true);
    await get('equipment', pending.token).expect(403);
    await get('equipment', 'sessao-invalida').expect(401);
    await post(`equipment/${id}/stock-movements`)
      .send({
        type: 'ENTRADA',
        quantity: 1,
        reason: 'Teste',
        registradoPorId: admin.actor.userId,
      })
      .expect(400);

    await expect(
      prisma.equipamento.update({ where: { id }, data: { categoriaId: b } }),
    ).rejects.toMatchObject({ code: 'P2003' });
    await expect(
      prisma.movimentacaoEstoque.create({
        data: {
          empresaId: external.actor.companyId,
          equipamentoId: id,
          registradoPorId: external.actor.userId,
          tipo: 'ENTRADA',
          quantidade: 1,
          motivo: 'Equipamento cruzado',
        },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
    const check = {
      code: 'P2010',
      meta: { driverAdapterError: { cause: { originalCode: '23514' } } },
    };
    await expect(
      prisma.$executeRaw`UPDATE equipamentos SET quantidade_total = -1 WHERE id = ${id}::uuid`,
    ).rejects.toMatchObject(check);
    await expect(
      prisma.$executeRaw`UPDATE equipamentos SET valor_diaria = -1 WHERE id = ${id}::uuid`,
    ).rejects.toMatchObject(check);
    for (const [type, quantity, reason] of [
      ['AJUSTE', 0, 'teste'],
      ['BAIXA', -1, 'teste'],
      ['ENTRADA', 0, 'teste'],
      ['ENTRADA', 1, '   '],
    ] as const) {
      await expect(prisma.$executeRaw`INSERT INTO movimentacoes_estoque (empresa_id,equipamento_id,registrado_por_id,tipo,quantidade,motivo)
        VALUES (${admin.actor.companyId}::uuid,${id}::uuid,${admin.actor.userId}::uuid,${type}::tipo_movimentacao_estoque,${quantity},${reason})`).rejects.toMatchObject(
        check,
      );
    }
    await prisma.usuario.update({
      where: { id: employee.actor.userId },
      data: { status: 'INATIVO' },
    });
    await get('categories', employee.token).expect(401);
    await prisma.empresa.update({
      where: { id: external.actor.companyId },
      data: { status: 'INATIVA' },
    });
    await get('equipment', external.token).expect(401);
  });
});
