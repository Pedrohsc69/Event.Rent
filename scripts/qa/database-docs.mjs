import { readFileSync, writeFileSync } from 'node:fs';
import { parse } from 'dotenv';
import pg from 'pg';

const db = process.argv[2];
if (!/^eventrent_identity_test_[a-z0-9_]+$/.test(db ?? '')) {
  throw new Error('Informe um banco descartável que já recebeu as migrations.');
}
const source = new URL(parse(readFileSync('apps/api/.env')).DATABASE_URL);
if (!['localhost', '127.0.0.1'].includes(source.hostname)) {
  throw new Error('Use uma instância PostgreSQL local.');
}
const client = new pg.Client({
  connectionString: new URL('/' + db, source).href,
});
const purpose = {
  categorias: 'Classificação dos equipamentos',
  clientes: 'Cadastro dos locatários',
  cobrancas_adicionais: 'Valores adicionais por ocorrência e cancelamentos',
  componentes_item_orcamento: 'Composição histórica de kits da proposta',
  componentes_item_reserva: 'Composição de kits preservada na reserva',
  devolucoes: 'Vistoria e instante efetivo de devolução',
  empresas: 'Raiz da empresa e do escopo dos dados',
  entregas: 'Registro efetivo de entrega e destinatário',
  equipamentos: 'Tipo de equipamento, preço e total físico',
  eventos: 'Evento do cliente e local da locação',
  itens_devolucao: 'Quantidades vistoriadas por equipamento',
  itens_entrega: 'Quantidades entregues por item de reserva',
  itens_kit: 'Componentes do catálogo de kits',
  itens_orcamento: 'Equipamentos e kits da proposta',
  itens_reserva: 'Itens com quantidade e preço congelados',
  kits: 'Conjunto comercial de equipamentos',
  manutencoes: 'Atendimento técnico, liberação e custo efetivo',
  movimentacoes_estoque: 'Entradas, ajustes e baixas efetivas',
  ocorrencias: 'Relatos preliminares, confirmações e complementos',
  orcamentos: 'Proposta, versão e ciclo de aprovação',
  regularizacoes_ocorrencia: 'Recuperações, reparos, transferências e baixas',
  reservas: 'Contrato operacional originado de um orçamento',
  sessoes: 'Sessões com credencial de renovação em hash',
  usuarios: 'Identidade, perfil e situação do usuário da empresa',
};
const code = (value) => '`' + value.replaceAll('|', '\\|') + '`';
const result = async (sql) => (await client.query(sql)).rows;

await client.connect();
try {
  await client.query('BEGIN READ ONLY');
  const cols = await result(`
    SELECT r.relname AS table, a.attname AS name, format_type(a.atttypid, a.atttypmod) AS type,
      a.attnotnull AS required, pg_get_expr(d.adbin, d.adrelid) AS default
    FROM pg_class r JOIN pg_attribute a ON a.attrelid=r.oid
    LEFT JOIN pg_attrdef d ON d.adrelid=r.oid AND d.adnum=a.attnum
    WHERE r.relnamespace='public'::regnamespace AND r.relkind='r'
      AND a.attnum>0 AND NOT a.attisdropped AND r.relname<>'_prisma_migrations'
    ORDER BY r.relname, a.attnum
  `);
  const definitions = await result(`
    SELECT r.relname AS table, c.conname AS name, pg_get_constraintdef(c.oid) AS definition,
      c.contype AS kind, foreign_table.relname AS foreign_table
    FROM pg_constraint c JOIN pg_class r ON r.oid=c.conrelid
    LEFT JOIN pg_class foreign_table ON foreign_table.oid=c.confrelid
    WHERE r.relnamespace='public'::regnamespace AND r.relname<>'_prisma_migrations'
      AND c.contype<>'n' ORDER BY r.relname, c.contype, c.conname
  `);
  const indexes = await result(`
    SELECT tablename AS table, indexname AS name, indexdef AS definition FROM pg_indexes
    WHERE schemaname='public' AND tablename<>'_prisma_migrations' ORDER BY tablename,indexname
  `);
  const triggers = await result(`
    SELECT r.relname AS table, t.tgname AS name, pg_get_triggerdef(t.oid) AS definition
    FROM pg_trigger t JOIN pg_class r ON t.tgrelid=r.oid
    WHERE r.relnamespace='public'::regnamespace AND NOT t.tgisinternal ORDER BY r.relname,t.tgname
  `);
  const enums = await result(`
    SELECT t.typname AS name, string_agg(e.enumlabel, ', ' ORDER BY e.enumsortorder) AS labels
    FROM pg_enum e JOIN pg_type t ON e.enumtypid=t.oid
    WHERE t.typnamespace='public'::regnamespace GROUP BY t.typname ORDER BY t.typname
  `);
  const tables = [...new Set(cols.map((col) => col.table))];
  const markdown = [
    '# Dicionário de dados',
    '',
    `Catálogo PostgreSQL público aplicado por migrations. ${tables.length} tabelas de domínio, ${cols.length} colunas, ${enums.length} enums, ${indexes.length} índices e ${triggers.length} triggers definidos pela aplicação.`,
    'O controle do Prisma está em `_prisma_migrations`.',
    '',
    'A empresa é resolvida pela sessão. As FKs compostas da seção de restrições preservam relações entre registros da mesma empresa. Sessões herdam o escopo pelo usuário.',
    '',
    '## Enums',
    '',
    ...enums.map(({ name, labels }) => `- ${code(name)} · ${labels}`),
    '',
  ];
  for (const table of tables) {
    markdown.push(
      `## ${table}`,
      '',
      purpose[table],
      '',
      '| Coluna | Tipo | Nulável | Padrão no banco |',
      '| --- | --- | --- | --- |',
    );
    for (const col of cols.filter((row) => row.table === table)) {
      markdown.push(
        `| ${code(col.name)} | ${code(col.type)} | ${col.required ? 'Não' : 'Sim'} | ${col.default ? code(col.default) : '—'} |`,
      );
    }
    markdown.push('');
    for (const [label, rows] of [
      ['Restrições', definitions],
      ['Índices', indexes],
      ['Triggers', triggers],
    ]) {
      const matching = rows.filter((row) => row.table === table);
      if (matching.length === 0) continue;
      markdown.push(
        `### ${label}`,
        '',
        ...matching.map(
          ({ name, definition }) =>
            `- ${code(name)} · ${code(definition.replaceAll(/\s+/g, ' '))}`,
        ),
        '',
      );
    }
  }
  const relationships = definitions.filter(({ kind }) => kind === 'f');
  const lines = [
    '# Modelo relacional físico',
    '',
    'Chaves estrangeiras do catálogo PostgreSQL. O dicionário registra as colunas e restrições de cada relação.',
    '',
    '```mermaid',
    'flowchart LR',
  ];
  for (const { table, foreign_table, name } of relationships)
    lines.push(`    ${table} -->|"${name}"| ${foreign_table}`);
  lines.push('```', '');
  writeFileSync('docs/database.md', markdown.join('\n'));
  writeFileSync('docs/diagrams/database.md', lines.join('\n'));
} finally {
  await client.end();
}
