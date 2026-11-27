import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { parse } from 'dotenv';
import pg from 'pg';
import { apiOrigin, register, seedCompany, webOrigin } from './fixtures.mjs';

const mode = process.argv[2];
const suffix = randomBytes(5).toString('hex');
const name = 'eventrent_identity_test_qa_' + suffix;
const source = new URL(parse(readFileSync('apps/api/.env')).DATABASE_URL);
if (
  !['localhost', '127.0.0.1'].includes(source.hostname) ||
  source.search ||
  source.hash
) {
  throw new Error('A homologação exige um PostgreSQL local sem opções na URL.');
}
const urlFor = (database) => new URL('/' + database, source).href;
const env = {
  ...process.env,
  DATABASE_URL: urlFor(name),
  JWT_SECRET: randomBytes(48).toString('hex'),
  PORT: '3001',
  FRONTEND_URL: webOrigin,
  NEXT_PUBLIC_API_URL: apiOrigin,
  NODE_ENV: 'production',
  EVENTRENT_QA_DATABASE: name,
};
const children = new Set();
const node = (file, args, cwd = '.') => {
  const child = spawn(process.execPath, [resolve(file), ...args], {
    cwd,
    env,
    stdio: 'inherit',
    windowsHide: true,
  });
  children.add(child);
  child.on('exit', () => children.delete(child));
  return child;
};
const finish = (child) =>
  new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', (code) =>
      code === 0
        ? resolve()
        : reject(new Error('Comando encerrou com código ' + code)),
    );
  });
const dispose = () => {
  for (const child of children) child.kill();
};
process.on('SIGINT', dispose);
process.on('SIGTERM', dispose);

async function database(db, callback) {
  const client = new pg.Client({ connectionString: urlFor(db) });
  await client.connect();
  try {
    return await callback(client);
  } finally {
    await client.end();
  }
}

async function waitFor(url, child) {
  for (let attempt = 0; attempt < 50; attempt++) {
    if (child.exitCode !== null)
      throw new Error(
        'Servidor de homologação encerrou durante a inicialização.',
      );
    const response = await fetch(url, {
      signal: AbortSignal.timeout(1500),
    }).catch(() => null);
    if (response?.ok) return;
    await setTimeout(200);
  }
  throw new Error('Servidor indisponível em ' + url);
}

function docker(args, options = {}) {
  return execFileSync('docker', args, { env, windowsHide: true, ...options });
}

async function fingerprint(db) {
  return database(db, async (client) => {
    const { rows } = await client.query(
      "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY 1",
    );
    const records = [];
    for (const { tablename } of rows) {
      if (!/^[a-z_][a-z0-9_]*$/.test(tablename))
        throw new Error('Nome de tabela inválido');
      const result = await client.query(
        `SELECT count(*)::int, md5(coalesce(string_agg(to_jsonb(t)::text, ',' ORDER BY id), '')) AS hash FROM "${tablename}" t`,
      );
      records.push(result.rows[0]);
    }
    return records;
  });
}

async function backup(account) {
  const target = name + '_restored';
  const user = decodeURIComponent(source.username);
  const pgTool = (tool, args, input) =>
    docker(['compose', 'exec', '-T', 'postgres', tool, '-U', user, ...args], {
      input,
      maxBuffer: 32 * 1024 * 1024,
    });
  const archive = pgTool('pg_dump', ['-Fc', '-d', name]);
  await database('postgres', (client) =>
    client.query('CREATE DATABASE ' + target),
  );
  pgTool('pg_restore', ['--exit-on-error', '-d', target], archive);
  const immutableOrigin = ['empresa_id', 'reserva_id', 'registrado_por_id']
    .map((field) => `old.${field} IS DISTINCT FROM new.${field}`)
    .join(' OR ');
  const schema = (db) =>
    pgTool('pg_dump', [
      '--schema-only',
      '--no-owner',
      '--no-privileges',
      '-d',
      db,
    ])
      .toString()
      .split(/\r?\n/)
      .filter((line) => !/^\\(?:un)?restrict /.test(line))
      .map((line) =>
        /^CREATE TRIGGER (devolucoes|entregas)_origem_imutavel /.test(line)
          ? line.replace(/WHEN (.+) EXECUTE FUNCTION/, (original, predicate) =>
              predicate.replace(/[()]/g, '') === immutableOrigin
                ? `WHEN ${immutableOrigin} EXECUTE FUNCTION`
                : original,
            )
          : line,
      )
      .join('\n');
  const before = await fingerprint(name),
    after = await fingerprint(target);
  if (
    JSON.stringify(before) !== JSON.stringify(after) ||
    schema(name) !== schema(target)
  )
    throw new Error(
      'A restauração divergiu dos dados ou do catálogo de origem.',
    );
  const restoredEnv = { ...env, DATABASE_URL: urlFor(target), PORT: '3002' };
  const restored = spawn(process.execPath, ['dist/main.js'], {
    cwd: 'apps/api',
    env: restoredEnv,
    stdio: 'inherit',
    windowsHide: true,
  });
  children.add(restored);
  await waitFor('http://localhost:3002/api/health', restored);
  const response = await fetch('http://localhost:3002/api/dashboard', {
    headers: { Authorization: 'Bearer ' + account.token },
  });
  if (!response.ok || (await response.json()).counts.equipment !== 4)
    throw new Error('Dashboard indisponível após restauração');
  console.log(
    `Backup e restauração aprovados. ${before.length} tabelas com controle de migrations e ${before.reduce((sum, row) => sum + row.count, 0)} registros preservados, catálogo equivalente e API funcional.`,
  );
}

async function load() {
  const accounts = [];
  for (let i = 0; i < 3; i++) {
    const account = await register('Empresa k6 ' + (i + 1));
    accounts.push({
      token: account.token,
      ...(await seedCompany(account, 16, 24, true)),
    });
  }
  const counts = await database(
    name,
    async (client) =>
      (
        await client.query(`
    SELECT (SELECT count(*) FROM empresas) companies, (SELECT count(*) FROM usuarios) users,
      (SELECT count(*) FROM equipamentos) equipment, (SELECT count(*) FROM reservas) reservations,
      (SELECT count(*) FROM ocorrencias) incidents, (SELECT count(*) FROM movimentacoes_estoque) movements
  `)
      ).rows[0],
  );
  console.log(counts);
  env.EVENTRENT_K6_SESSIONS = JSON.stringify(accounts);
  docker(
    [
      'run',
      '--rm',
      '-i',
      '-e',
      'EVENTRENT_K6_SESSIONS',
      'grafana/k6@sha256:3d8e5c7f1d53ec59408c2ffbd9943602a0985ffcbd4a2430ec00f3ffca89796e',
      'run',
      '-',
    ],
    {
      input: readFileSync('scripts/qa/load.js'),
      stdio: ['pipe', 'inherit', 'inherit'],
      timeout: 420000,
    },
  );
}

async function main() {
  if (!['browser', 'lighthouse', 'load', 'backup'].includes(mode))
    throw new Error('Escolha um script de homologação no package.json.');
  if (
    !existsSync('apps/api/dist/main.js') ||
    !existsSync('apps/web/.next/BUILD_ID')
  ) {
    throw new Error('Execute npm run build antes da homologação.');
  }
  for (const endpoint of [
    webOrigin,
    apiOrigin + '/health',
    'http://localhost:3002/api/health',
  ]) {
    const service = await fetch(endpoint, {
      signal: AbortSignal.timeout(1200),
    }).catch(() => null);
    if (service)
      throw new Error(
        'Libere a porta usada por ' + endpoint + ' antes da homologação.',
      );
  }
  mkdirSync('.runtime', { recursive: true });
  await database('postgres', (client) =>
    client.query('CREATE DATABASE ' + name),
  );
  await finish(
    node(
      'node_modules/prisma/build/index.js',
      ['migrate', 'deploy'],
      'apps/api',
    ),
  );
  const server = node('apps/api/dist/main.js', [], 'apps/api');
  await waitFor(apiOrigin + '/health', server);
  if (mode === 'load') return load();
  if (mode === 'backup') {
    const account = await register();
    await seedCompany(account, 4, 3);
    return backup(account);
  }
  const web = node(
    'node_modules/next/dist/bin/next',
    ['start', '--hostname', '127.0.0.1', '--port', '3000'],
    'apps/web',
  );
  await waitFor(webOrigin, web);
  if (mode === 'browser')
    return finish(
      node('node_modules/@playwright/test/cli.js', [
        'test',
        ...process.argv.slice(3),
      ]),
    );
  return finish(node('scripts/qa/lighthouse.mjs', []));
}

try {
  await main();
} finally {
  dispose();
}
