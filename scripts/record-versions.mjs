import { readFileSync, writeFileSync } from 'node:fs';

const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
const rows = [];
for (const dir of ['', 'apps/web', 'apps/api']) {
  const manifestPath = dir ? `${dir}/package.json` : 'package.json';
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  for (const kind of ['dependencies', 'devDependencies']) {
    for (const name of Object.keys(manifest[kind] ?? {})) {
      const entry =
        lock.packages[`${dir}/node_modules/${name}`] ??
        lock.packages[`node_modules/${name}`];
      if (!entry || entry.version.includes('-'))
        throw new Error(`Versão estável não encontrada: ${name}`);
      manifest[kind][name] = entry.version;
      rows.push(`| ${dir || 'raiz'} | ${name} | ${entry.version} |`);
    }
  }
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
}
writeFileSync(
  'docs/versions.md',
  `# Versões utilizadas\n\nRuntime: Node.js 24.16.0 LTS; npm 11.13.0.\n\nHost: Windows 11 Pro 10.0.26200 x64; AMD Ryzen 7 7735HS.\nGit 2.54.0.windows.1; Docker Desktop 4.77.0; Engine 29.5.3; Compose 5.1.4.\nPostgreSQL 18.7 (imagem oficial postgres:18.7-bookworm).\nshadcn/ui: configuração manual, componentes locais; não há runtime próprio.\n\nTodas as dependências diretas abaixo estão fixadas nos manifests.\nAs transitivas são registradas integralmente no package-lock.json.\n\n| Workspace | Dependência | Versão |\n| --- | --- | --- |\n${rows.join('\n')}\n`,
);
for (const [path, entry] of Object.entries(lock.packages)) {
  if (entry.deprecated) console.log(`DESCONTINUADA ${path}: ${entry.version}`);
  if (entry.dependencies?.glob?.includes('10.'))
    console.log(`GLOB10 ${path}: ${entry.dependencies.glob}`);
}
