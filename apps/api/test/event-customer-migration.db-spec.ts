import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from 'pg';

const suite =
  process.env.EVENTRENT_IDENTITY_DB_TEST === '1' ? describe : describe.skip;
const staging = '20261124120000_event_customer_staging';
const required = '20261124120100_event_customer_required';
const migrationsPath = join(process.cwd(), 'prisma', 'migrations');

function sql(name: string) {
  return readFileSync(join(migrationsPath, name, 'migration.sql'), 'utf8')
    .replace(/^BEGIN;\s*/, '')
    .replace(/\s*COMMIT;\s*$/, '');
}

suite('Migration histórica de Cliente e Evento', () => {
  let db: Client;

  beforeAll(async () => {
    const connectionString = process.env.DATABASE_URL ?? '';
    if (
      !/^\/eventrent_identity_test_[a-z0-9_]+$/.test(
        new URL(connectionString).pathname,
      )
    )
      throw new Error('Use um banco descartável.');
    db = new Client({ connectionString });
    await db.connect();
  });

  afterAll(async () => {
    await db?.end();
  });

  async function rejectsSql(execute: () => Promise<unknown>, expected: object) {
    await db.query('SAVEPOINT expected_failure');
    try {
      await expect(execute()).rejects.toMatchObject(expected);
    } finally {
      await db.query('ROLLBACK TO SAVEPOINT expected_failure');
      await db.query('RELEASE SAVEPOINT expected_failure');
    }
  }

  async function company() {
    const result = await db.query<{ id: string }>(
      "INSERT INTO empresas(nome,cnpj) VALUES ('Empresa teste',$1) RETURNING id",
      [randomBytes(7).toString('hex')],
    );
    return result.rows[0].id;
  }

  async function customer(empresaId: string, status = 'ATIVO') {
    const result = await db.query<{ id: string }>(
      "INSERT INTO clientes(empresa_id,tipo,nome,documento,status) VALUES ($1,'PESSOA_FISICA','Cliente teste',$2,$3) RETURNING id",
      [empresaId, randomBytes(5).toString('hex'), status],
    );
    return result.rows[0].id;
  }

  async function event(empresaId: string) {
    const result = await db.query<{ id: string }>(
      "INSERT INTO eventos(empresa_id,nome,data_inicio,data_fim) VALUES ($1,'Evento teste','2026-12-12T21:00:00Z','2026-12-12T22:00:00Z') RETURNING id",
      [empresaId],
    );
    return result.rows[0].id;
  }

  function quote(
    companyId: string,
    customerId: string,
    eventId: string,
    state = 'RASCUNHO',
  ) {
    return db.query(
      "INSERT INTO orcamentos(empresa_id,cliente_id,evento_id,data_inicio_locacao,data_fim_locacao,numero_diarias,valor_total,status) VALUES ($1,$2,$3,'2026-12-12T21:00:00Z','2026-12-12T22:00:00Z',1,0,$4)",
      [companyId, customerId, eventId, state],
    );
  }

  beforeEach(async () => {
    const schema = 'test_event_customer_' + randomBytes(8).toString('hex');
    await db.query('BEGIN');
    await db.query('CREATE SCHEMA ' + schema);
    await db.query('SET LOCAL search_path TO ' + schema + ', public');
    const previous = readdirSync(migrationsPath, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && entry.name < staging)
      .map(({ name }) => name)
      .sort();
    for (const migration of previous) await db.query(sql(migration));
  });

  afterEach(async () => {
    await db.query('ROLLBACK');
  });

  it('aplica as duas etapas em um banco sem eventos', async () => {
    await db.query(sql(staging));
    await db.query(sql(required));
    await rejectsSql(async () => event(await company()), { code: '23502' });
  });

  it.each(['ATIVO', 'INATIVO'])(
    'infere o único cliente histórico com status %s',
    async (status) => {
      const tenant = await company();
      const eventId = await event(tenant);
      const clientId = await customer(tenant, status);
      await quote(tenant, clientId, eventId, 'RECUSADO');
      await quote(tenant, clientId, eventId, 'CANCELADO');
      const initial = await db.query('SELECT * FROM orcamentos ORDER BY id');
      await db.query(sql(staging));
      await db.query(sql(required));
      expect(
        (
          await db.query(
            'SELECT e.cliente_id,c.status FROM eventos e JOIN clientes c ON c.id=e.cliente_id WHERE e.id=$1',
            [eventId],
          )
        ).rows,
      ).toEqual([{ cliente_id: clientId, status }]);
      expect(
        (await db.query('SELECT * FROM orcamentos ORDER BY id')).rows,
      ).toEqual(initial.rows);
      const another = await customer(tenant);
      await rejectsSql(() => quote(tenant, another, eventId), {
        code: '23503',
      });
    },
  );

  it('aguarda associação manual quando o evento não tem orçamento', async () => {
    const tenant = await company();
    const eventId = await event(tenant);
    const clientId = await customer(tenant);
    await db.query(sql(staging));
    await rejectsSql(() => db.query(sql(required)), {
      message: 'event-customer-association-required',
    });
    expect(
      (await db.query('SELECT cliente_id FROM eventos WHERE id=$1', [eventId]))
        .rows,
    ).toEqual([{ cliente_id: null }]);
    await db.query('UPDATE eventos SET cliente_id=$1 WHERE id=$2', [
      clientId,
      eventId,
    ]);
    await db.query(sql(required));
    expect(
      (await db.query('SELECT cliente_id FROM eventos WHERE id=$1', [eventId]))
        .rows,
    ).toEqual([{ cliente_id: clientId }]);
  });

  it('recusa o histórico de clientes incompatíveis sem alterar os orçamentos', async () => {
    const tenant = await company();
    const eventId = await event(tenant);
    await quote(tenant, await customer(tenant), eventId, 'APROVADO');
    await quote(tenant, await customer(tenant), eventId, 'RECUSADO');
    const initial = await db.query('SELECT * FROM orcamentos ORDER BY id');
    await db.query(sql(staging));
    await rejectsSql(() => db.query(sql(required)), {
      message: 'event-customer-history-conflict',
    });
    expect(
      (await db.query('SELECT cliente_id FROM eventos WHERE id=$1', [eventId]))
        .rows,
    ).toEqual([{ cliente_id: null }]);
    expect(
      (await db.query('SELECT * FROM orcamentos ORDER BY id')).rows,
    ).toEqual(initial.rows);
  });

  it('rejeita associação manual entre empresas durante a primeira etapa', async () => {
    const tenant = await company();
    const eventId = await event(tenant);
    const foreign = await customer(await company());
    await db.query(sql(staging));
    await rejectsSql(
      () =>
        db.query('UPDATE eventos SET cliente_id=$1 WHERE id=$2', [
          foreign,
          eventId,
        ]),
      { code: '23503' },
    );
    await rejectsSql(() => db.query(sql(required)), {
      message: 'event-customer-association-required',
    });
  });
});
