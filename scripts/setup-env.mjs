import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const infraPath = resolve(root, '.env');
function createOnce(path, contents) {
  if (existsSync(path)) {
    console.log(`Preservado: ${path}`);
    return;
  }
  writeFileSync(path, contents, { flag: 'wx', mode: 0o600 });
  console.log(`Criado: ${path}`);
}
createOnce(
  infraPath,
  `POSTGRES_USER=eventrent\nPOSTGRES_PASSWORD=${randomBytes(32).toString('hex')}\nPOSTGRES_DB=eventrent_dev\nPOSTGRES_PORT=5432\n`,
);
const infra = Object.fromEntries(
  readFileSync(infraPath, 'utf8')
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => {
      const index = line.indexOf('=');
      return [
        line.slice(0, index),
        line.slice(index + 1).replace(/^(["'])(.*)\1$/, '$2'),
      ];
    }),
);
for (const key of [
  'POSTGRES_USER',
  'POSTGRES_PASSWORD',
  'POSTGRES_DB',
  'POSTGRES_PORT',
]) {
  if (!infra[key])
    throw new Error(`Defina ${key} no .env da raiz e execute novamente.`);
}
const url = `postgresql://${encodeURIComponent(infra.POSTGRES_USER)}:${encodeURIComponent(infra.POSTGRES_PASSWORD)}@127.0.0.1:${infra.POSTGRES_PORT}/${encodeURIComponent(infra.POSTGRES_DB)}`;
createOnce(
  resolve(root, 'apps/api/.env'),
  `DATABASE_URL="${url}"\nPORT=3001\nFRONTEND_URL=http://localhost:3000\nJWT_SECRET=${randomBytes(48).toString('hex')}\n`,
);
createOnce(
  resolve(root, 'apps/web/.env.local'),
  'NEXT_PUBLIC_API_URL=http://localhost:3001/api\n',
);
