import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import {
  api,
  apiOrigin,
  email,
  login,
  offset,
  password,
  register,
  webOrigin,
} from '../../scripts/qa/fixtures.mjs';

const evidence = 'docs/evidence/delivery-11-3';
const viewports = [
  [1920, 1080],
  [1366, 768],
  [768, 1024],
  [390, 844],
  [360, 800],
];

function requireScratch() {
  if (
    !/^eventrent_identity_test_qa_[a-f0-9]+$/.test(
      process.env.EVENTRENT_QA_DATABASE ?? '',
    )
  )
    throw new Error('Execute com o banco descartável do test:playwright.');
}

async function signIn(page, address, secret = password) {
  await page.goto(webOrigin + '/login');
  await page.getByLabel('E-mail corporativo:').fill(address);
  await page.getByLabel('Senha:', { exact: true }).fill(secret);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await page.waitForURL('**/dashboard');
}

function post(account, path, body, status) {
  return api(path, { method: 'POST', token: account.token, body, status });
}

async function setup(account) {
  const client = await post(account, 'clients', {
    name: 'Produções São João – Événement',
    kind: 'individual',
    document: '52998224725',
    email: 'comercial@example.com',
  });
  const category = await post(account, 'categories', {
    name: 'Equipamentos sintéticos',
  });
  return { client, category };
}

async function equipment(account, category, name, rate = 15000) {
  return post(account, 'equipment', {
    categoryId: category.id,
    name,
    characteristics: 'Equipamento sintético de homologação',
    initialQuantity: 20,
    dailyRateCents: rate,
  });
}

async function makeQuote(
  account,
  client,
  name,
  lines,
  transitions = [],
  notes = undefined,
  venue = undefined,
) {
  const startAt = offset(120);
  const endAt = offset(240);
  const event = await post(account, 'events', {
    clientId: client.id,
    name,
    startAt,
    endAt,
    location: venue,
  });
  const created = await post(account, 'quotes', {
    clientId: client.id,
    eventId: event.id,
    startAt: offset(100),
    endAt: offset(1600),
    lines,
    notes,
  });
  const path = 'quotes/' + created.id;
  const detail = async () =>
    (await api(path, { token: account.token })).details;
  for (const action of transitions)
    await post(
      account,
      path + '/' + action,
      { version: (await detail()).quote.version },
      200,
    );
  return detail();
}

function extractedPages(bytes) {
  expect(bytes.toString('latin1')).toMatch(/startxref\s+\d+\s+%%EOF\s*$/);
  if (process.env.EVENTRENT_PDF_PYTHON)
    return JSON.parse(
      execFileSync(
        process.env.EVENTRENT_PDF_PYTHON,
        ['scripts/qa/read-quote-pdf.py'],
        {
          input: bytes,
          encoding: 'utf8',
          maxBuffer: 1024 * 1024 * 10,
        },
      ),
    );
}

async function readDownload(download) {
  expect(await download.failure()).toBeNull();
  expect(download.suggestedFilename()).toMatch(/^orc-[a-z0-9-]+-rev-01\.pdf$/);
  return extractedPages(await readFile(await download.path()));
}

async function checkViewport(page) {
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(await page.evaluate(() => innerWidth));
}

test('exporta PDF nos detalhes e na listagem, com sessão, feedback e recuperação', async ({
  page,
  browser,
  request,
}, info) => {
  test.setTimeout(120_000);
  requireScratch();
  const admin = await register('Locadora sintética PDF');
  const foreign = await register('Locadora externa');
  const { client, category } = await setup(admin);
  const speaker = await equipment(admin, category, 'Caixa acústica');
  const quote = await makeQuote(
    admin,
    client,
    'Celebração São João',
    [{ equipmentId: speaker.id, quantity: 2 }],
    ['send'],
  );
  const id = quote.quote.id;
  const address = email();
  const secret = password + '-definitiva';
  await post(admin, 'employees', {
    name: 'Operador PDF',
    email: address,
    temporaryPassword: password,
  });
  const temporary = await login(address);
  await api('auth/change-password', {
    method: 'POST',
    status: 204,
    token: temporary.accessToken,
    body: { currentPassword: password, newPassword: secret },
  });
  const endpoint = '/api/quotes/' + id + '/pdf';
  expect((await request.get(webOrigin + endpoint)).status()).toBe(401);
  await signIn(page, foreign.address);
  expect(
    (
      await page.request.get(
        webOrigin + endpoint + '?empresaId=' + admin.companyId,
      )
    ).status(),
  ).toBe(404);
  await page.context().clearCookies();
  await signIn(page, admin.address);
  await page.goto(webOrigin + '/orcamentos/' + id);
  const exportButton = page.getByRole('button', {
    name: 'Exportar PDF',
    exact: true,
  });
  await expect(exportButton).toBeVisible();

  const figures = evidence + '/interface';
  if (
    process.env.EVENTRENT_PDF_EVIDENCE === '1' &&
    info.project.name === 'Edge'
  )
    await mkdir(figures, { recursive: true });
  for (const [width, height] of viewports) {
    await page.setViewportSize({ width, height });
    await expect(exportButton).toBeVisible();
    await checkViewport(page);
    if (
      process.env.EVENTRENT_PDF_EVIDENCE === '1' &&
      info.project.name === 'Edge'
    )
      await page.screenshot({
        path: `${figures}/detalhes-${width}x${height}.png`,
        fullPage: true,
      });
  }
  let release;
  const held = new Promise((done) => {
    release = done;
  });
  let requests = 0;
  await page.route('**' + endpoint, async (route) => {
    requests++;
    await held;
    await route.continue();
  });
  const download = page.waitForEvent('download');
  try {
    await exportButton.focus();
    await page.keyboard.press('Enter');
    await expect(
      page.getByRole('button', { name: 'Gerando PDF…' }),
    ).toBeDisabled();
    await expect.poll(() => requests).toBe(1);
  } finally {
    release();
  }
  const texts = await readDownload(await download);
  if (texts) expect(texts.join(' ')).toContain('Situação: Enviado');
  await page.unroute('**' + endpoint);
  await page.route('**' + endpoint, (route) =>
    route.fulfill({ status: 503, contentType: 'application/json', body: '{}' }),
  );
  await exportButton.click();
  await expect(
    page
      .getByRole('alert')
      .filter({ hasText: 'Não foi possível exportar o PDF.' }),
  ).toBeVisible();
  await expect(exportButton).toBeEnabled();
  await page.unroute('**' + endpoint);
  const recovered = page.waitForEvent('download');
  await exportButton.click();
  await readDownload(await recovered);

  const staffPage = await browser.newPage();
  try {
    await signIn(staffPage, address, secret);
    await staffPage.goto(webOrigin + '/orcamentos');
    const row = staffPage.getByRole('row', { name: /Celebração São João/ });
    await expect(
      row.getByRole('link', { name: 'Visualizar orçamento' }),
    ).toBeVisible();
    await expect(
      row.getByRole('link', { name: 'Editar orçamento' }),
    ).toBeVisible();
    const menu = row.locator('summary');
    for (const [width, height] of viewports) {
      await staffPage.setViewportSize({ width, height });
      await menu.scrollIntoViewIfNeeded();
      await checkViewport(staffPage);
      await menu.focus();
      if ((await row.locator('details').getAttribute('open')) === null)
        await staffPage.keyboard.press('Enter');
      const rowExport = row.getByRole('button', { name: 'Exportar PDF' });
      await rowExport.scrollIntoViewIfNeeded();
      await expect(rowExport).toBeInViewport({ ratio: 1 });
      await checkViewport(staffPage);
      if (
        process.env.EVENTRENT_PDF_EVIDENCE === '1' &&
        info.project.name === 'Edge'
      ) {
        await staffPage.evaluate(() => scrollTo(0, 0));
        await staffPage.screenshot({
          path: `${figures}/listagem-${width}x${height}.png`,
          fullPage: true,
        });
      }
    }
    const staffDownload = staffPage.waitForEvent('download');
    await row.getByRole('button', { name: 'Exportar PDF' }).click();
    const staffText = await readDownload(await staffDownload);
    if (staffText) expect(staffText.join(' ')).toContain('Caixa acústica');
  } finally {
    await staffPage.close();
  }
  expect(
    (await api('quotes/' + id, { token: admin.token })).details.quote,
  ).toEqual(quote.quote);
});

test('gera amostras de PDF e mede pequenos, médios, extensos e concorrentes', async ({}, info) => {
  test.skip(
    process.env.EVENTRENT_PDF_EVIDENCE !== '1' || info.project.name !== 'Edge',
    'Produz os artefatos locais somente no Edge.',
  );
  test.setTimeout(240_000);
  requireScratch();
  if (!process.env.EVENTRENT_PDF_PYTHON)
    throw new Error('O roteiro de evidências requer o leitor pypdf local.');
  const account = await register('Locadora Sintética de Eventos & Produções');
  const { client, category } = await setup(account);
  const untouched = await post(account, 'clients', {
    name: 'Cliente sem contato cadastrado',
    kind: 'individual',
    document: '11144477735',
  });
  const catalog = [];
  for (let index = 1; index <= 46; index++) {
    catalog.push(
      await equipment(
        account,
        category,
        index === 1
          ? 'Equipamento eletroacústico para sonorização profissional – Série edição internacional Łódź e conjunto de amplificação cênica'
          : `Equipamento de produção audiovisual · ${String(index).padStart(2, '0')}`,
        15000 + index,
      ),
    );
  }
  const kit = await post(account, 'kits', {
    name: 'Kit cênico para auditório',
    dailyRateCents: 43210,
    items: catalog
      .slice(1, 34)
      .map(({ id }, index) => ({ equipmentId: id, quantity: (index % 3) + 1 })),
  });
  const single = [{ equipmentId: catalog[0].id, quantity: 1 }];
  const combined = [
    { kitId: kit.id, quantity: 2 },
    ...catalog.slice(34).map(({ id }) => ({ equipmentId: id, quantity: 2 })),
  ];
  const large = [
    { kitId: kit.id, quantity: 2 },
    ...catalog.map(({ id }) => ({ equipmentId: id, quantity: 1 })),
  ];
  const longName =
    'Celebração internacional Événement de Produções Sócio-Culturais para Sonorização e Iluminação Cênica em São João';
  const cases = [
    ['enviado', client, 'Locação de som', single, ['send'], 'Enviado'],
    [
      'aprovado',
      client,
      'Evento aprovado',
      combined,
      ['send', 'approve'],
      'Aprovado',
    ],
    ['rascunho', client, 'Montagem em revisão', single, [], 'Rascunho'],
    [
      'recusado',
      client,
      'Evento recusado',
      large,
      ['send', 'reject'],
      'Recusado',
    ],
    ['cancelado', client, 'Evento cancelado', large, ['cancel'], 'Cancelado'],
    [
      'multiplas-paginas',
      client,
      'Festival em pavilhões',
      large,
      ['send'],
      'Enviado',
    ],
    [
      'nomes-extensos',
      client,
      longName,
      [
        {
          equipmentId: catalog[0].id,
          quantity: 9,
          unitPriceCents: 55555555555,
        },
      ],
      [],
      'Rascunho',
    ],
    [
      'sem-campos-opcionais',
      untouched,
      'Evento sem local cadastrado',
      single,
      [],
      'Rascunho',
    ],
  ];
  await mkdir(evidence + '/pdf', { recursive: true });
  const metrics = [];
  async function probe(id) {
    const now = performance.now();
    const response = await fetch(`${apiOrigin}/quotes/${id}/pdf`, {
      headers: { Authorization: 'Bearer ' + account.token },
      signal: AbortSignal.timeout(30_000),
    });
    expect(response.status).toBe(200);
    const bytes = Buffer.from(await response.arrayBuffer());
    const responseMs = performance.now() - now;
    return { bytes, responseMs, pages: extractedPages(bytes) };
  }
  let largeId;
  for (const [name, customer, event, lines, transitions, label] of cases) {
    const detail = await makeQuote(
      account,
      customer,
      event,
      lines,
      transitions,
      'Marcador sintético interno que deve ficar fora do PDF. '.repeat(40),
      name === 'sem-campos-opcionais'
        ? undefined
        : 'Pavilhão São João, setor A',
    );
    const snapshot = detail.quote;
    const output = await probe(snapshot.id);
    const { bytes, pages, responseMs } = output;
    for (const [index, text] of pages.entries()) {
      expect(text).toContain('Situação: ' + label);
      expect(text).toContain(`Página ${index + 1} de ${pages.length}`);
      expect(text).not.toContain('Marcador sintético interno');
      if (label === 'Rascunho')
        expect(text).toContain('Documento não definitivo');
      if (label === 'Recusado' || label === 'Cancelado')
        expect(text).toContain(label.toUpperCase());
    }
    const joined = pages.join('\n');
    expect(joined.split('Valor total do orçamento')).toHaveLength(2);
    if (
      name === 'multiplas-paginas' ||
      name === 'recusado' ||
      name === 'cancelado'
    ) {
      expect(pages.length).toBeGreaterThan(2);
      expect(joined).toContain('Itens do orçamento · continuação');
      expect(joined).toContain('Composição dos kits');
      expect(joined).toContain('3 por kit · 6 no total');
    }
    if (name === 'nomes-extensos')
      expect(joined).toContain('R$ 9.999.999.999,90');
    if (name === 'sem-campos-opcionais')
      expect(joined).not.toMatch(/Contato:|Local:/);
    await writeFile(evidence + '/pdf/' + name + '.pdf', bytes);
    metrics.push({
      name,
      rows: lines.length,
      parts: detail.items.reduce(
        (sum, item) => sum + item.components.length,
        0,
      ),
      pages: pages.length,
      bytes: bytes.length,
      responseMs,
    });
    if (name === 'multiplas-paginas') largeId = snapshot.id;
    expect(
      (await api('quotes/' + snapshot.id, { token: account.token })).details
        .quote,
    ).toEqual(snapshot);
  }
  const simultaneous = await Promise.all(
    Array.from({ length: 4 }, () => probe(largeId)),
  );
  await writeFile(
    evidence + '/performance-http.json',
    JSON.stringify(
      {
        metrics,
        simultaneous: simultaneous.map(({ bytes, pages, responseMs }) => ({
          bytes: bytes.length,
          pages: pages.length,
          responseMs,
        })),
      },
      null,
      2,
    ),
  );
});
