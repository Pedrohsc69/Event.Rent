import { mkdir } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import pg from 'pg';
import {
  api,
  email,
  login,
  offset,
  password,
  register,
  seedCompany,
  webOrigin,
} from '../../scripts/qa/fixtures.mjs';

const baseline = process.env.EVENTRENT_DASHBOARD_BASELINE === '1';
const phase = baseline ? 'antes' : 'depois';
const pictures = '.runtime/delivery-11-2/' + phase;
const viewports = [
  [1920, 1080],
  [1440, 900],
  [1366, 768],
  [1024, 768],
  [768, 1024],
  [390, 844],
  [360, 800],
];
const administrator = 'Admin de homologação';
const employee =
  'Funcionária de homologação com nome longo para verificar a quebra de linha da saudação';
const heading = baseline ? 'Resumo operacional' : 'Visão geral da operação';
const format = new Intl.NumberFormat('pt-BR');

const countLabels = {
  clients: 'Clientes ativos',
  equipment: 'Tipos de equipamento',
  quotes: 'Orçamentos enviados',
  reservations: 'Reservas confirmadas',
};
const stockLabels = {
  registered: 'Unidades registradas',
  available: 'Disponíveis agora',
  external: 'Em posse externa',
  damaged: 'Bloqueadas por avaria',
  lost: 'Bloqueadas por perda',
  maintenance: 'Unidades em manutenção',
  unrecoverable: 'Irrecuperáveis bloqueadas',
};
const statusLabels = {
  CONFIRMADA: 'Confirmadas',
  EM_ANDAMENTO: 'Em andamento',
  FINALIZADA: 'Finalizadas',
  CANCELADA: 'Canceladas',
};
const moneyLabels = {
  contracted: 'Valor contratado',
  activeCharges: 'Cobranças adicionais ativas',
  operationsTotal: 'Valor total das operações',
  cancelledCharges: 'Cobranças adicionais canceladas',
  estimatedMaintenance: 'Estimativas de manutenção',
  actualMaintenance: 'Custos efetivos de manutenção',
};

function metric(page, label) {
  return page
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { name: label, exact: true }) })
    .locator('p');
}

function value(page, label) {
  return page
    .locator('dt')
    .filter({ hasText: new RegExp('^' + label + '$') })
    .locator('xpath=following-sibling::dd[1]');
}

async function expectDashboardValues(page, fromApi) {
  for (const [key, label] of Object.entries(countLabels)) {
    await expect(metric(page, label)).toHaveText(
      format.format(fromApi.counts[key]),
    );
  }
  for (const [key, label] of Object.entries(stockLabels)) {
    await expect(value(page, label)).toHaveText(
      format.format(BigInt(fromApi.stock[key])),
    );
  }
  for (const [key, label] of Object.entries(statusLabels)) {
    await expect(value(page, label)).toHaveText(
      format.format(fromApi.reservationStatus[key]),
    );
  }
  for (const [key, label] of Object.entries(moneyLabels)) {
    const amount = fromApi.moneyCents[key];
    const exact =
      amount === null
        ? 'Sem valor registrado'
        : 'R$ ' +
          format.format(BigInt(amount) / 100n) +
          ',' +
          amount.padStart(2, '0').slice(-2);
    await expect(value(page, label)).toHaveText(exact);
  }
}

async function seedDistinctDatesAndLargeValues(account, month, ids) {
  const url = new URL(process.env.DATABASE_URL);
  if (
    !['127.0.0.1', 'localhost'].includes(url.hostname) ||
    url.pathname !== '/' + process.env.EVENTRENT_QA_DATABASE
  )
    throw new Error('A fixture exige o PostgreSQL descartável da homologação.');
  const database = new pg.Client({ connectionString: url.href });
  await database.connect();
  try {
    await database.query(
      'UPDATE reservas SET criado_em = $1::timestamptz WHERE empresa_id = $2 AND id = ANY($3::uuid[])',
      [month + '-03T12:00:00-03:00', account.companyId, [ids[0], ids[1]]],
    );
    await database.query(
      'UPDATE reservas SET criado_em = $1::timestamptz WHERE empresa_id = $2 AND id = $3',
      [month + '-17T12:00:00-03:00', account.companyId, ids[2]],
    );
    await database.query(
      `UPDATE reservas
       SET data_inicio = CURRENT_TIMESTAMP - INTERVAL '2 days',
           data_fim = CURRENT_TIMESTAMP - INTERVAL '1 day'
       WHERE empresa_id = $1 AND id = $2`,
      [account.companyId, ids[3]],
    );
    await database.query(
      `INSERT INTO cobrancas_adicionais (empresa_id, ocorrencia_id, registrado_por_id, descricao, valor, status)
       SELECT o.empresa_id, o.id, o.registrado_por_id, 'Cobrança sintética de precisão', 9999999999.99, 'ATIVA'
       FROM ocorrencias o CROSS JOIN generate_series(1, 10000)
       WHERE o.empresa_id = $1 AND o.tipo = 'AVARIA'`,
      [account.companyId],
    );
  } finally {
    await database.end();
  }
}

async function openDashboard(page, address, name, secret = password) {
  await page.goto(webOrigin + '/login');
  await page.getByLabel('E-mail corporativo:').fill(address);
  await page.getByLabel('Senha:', { exact: true }).fill(secret);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Olá, ' + name, exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Atualizar indicadores' }),
  ).toBeVisible();
}

async function capture(page, name, width, height) {
  await page.setViewportSize({ width, height });
  await page.evaluate(() => scrollTo(0, 0));
  await expect(
    page.getByRole('heading', { name: heading, exact: true }),
  ).toBeVisible();
  if (!baseline) {
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  }
  await page.screenshot({
    path: `${pictures}/${test.info().project.name}-${name}-${width}x${height}.png`,
    fullPage: true,
    animations: 'disabled',
  });
}

test('Dashboard com empresas vazia, regular e com pendências, nos dois perfis', async ({
  browser,
  page,
}) => {
  test.setTimeout(120000);
  if (
    !/^eventrent_identity_test_qa_[a-f0-9]+$/.test(
      process.env.EVENTRENT_QA_DATABASE ?? '',
    )
  )
    throw new Error(
      'Execute pelo script test:playwright em banco descartável.',
    );
  await mkdir(pictures, { recursive: true });
  const empty = await register('Empresa vazia');
  const regular = await register('Empresa com locações');
  const pending = await register('Empresa com pendências');
  await seedCompany(regular, 2, 3);
  const { reservationIds } = await seedCompany(pending, 2, 5, true);
  const post = (path, body, status) =>
    api(path, { method: 'POST', token: pending.token, body, status });
  await post('reservations/' + reservationIds[2] + '/cancel', {}, 204);
  const { details } = await api('reservations/' + reservationIds[1], {
    token: pending.token,
  });
  await post('deliveries', {
    reservationId: reservationIds[1],
    receivedBy: 'Responsável sintético',
    effectiveAt: offset(0),
    items: details.items.map(({ id, quantity }) => ({ itemId: id, quantity })),
  });
  const address = email(),
    secret = password + '-definitiva';
  await post('employees', {
    name: employee,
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
  const staffAccount = await login(address, secret);
  const contexts = [];
  async function as(account, name, pass) {
    const next = await browser.newPage();
    contexts.push(next);
    await openDashboard(next, account, name, pass);
    return next;
  }
  try {
    await expect(await page.goto(webOrigin + '/dashboard')).not.toBeNull();
    await expect(page).toHaveURL(/\/login/);
    await openDashboard(page, empty.address, administrator);
    await expect(page.getByText('Nenhuma pendência no momento.')).toBeVisible();
    await capture(page, 'empresa-vazia', 390, 844);
    const normalPage = await as(regular.address, administrator);
    await expect(
      normalPage.getByText('Cliente sintético QA').first(),
    ).toBeVisible();
    for (const [width, height] of viewports)
      await capture(normalPage, 'operacao-regular-admin', width, height);
    const pendingPage = await as(pending.address, administrator);
    await expect(pendingPage.getByText(/Ocorrências pendentes/)).toBeVisible();
    await capture(pendingPage, 'pendencias-admin', 1440, 900);
    const staffPage = await as(address, employee, secret);
    await expect(staffPage.getByText(/Manutenções em andamento/)).toBeVisible();
    await capture(staffPage, 'pendencias-funcionaria', 768, 1024);
    await capture(staffPage, 'pendencias-funcionaria', 360, 800);
    if (!baseline) {
      const reference = await api('dashboard', { token: pending.token });
      const staffReference = await api('dashboard', {
        token: staffAccount.accessToken,
      });
      expect(staffReference).toEqual({
        ...reference,
        referenceAt: expect.any(String),
      });
      expect(
        Object.values(reference.reservationStatus).every((count) => count > 0),
      ).toBe(true);
      await expect(
        pendingPage.getByRole('main').getByRole('heading', { level: 2 }),
      ).toHaveText([
        'Visão geral da operação',
        'Ações rápidas',
        'Acompanhamento operacional',
        'Situação do estoque',
        'Situação das reservas',
        'Indicadores mensais',
      ]);
      const shortcuts = pendingPage.getByRole('region', {
        name: 'Ações rápidas',
      });
      await expect(
        shortcuts.getByRole('link', { name: /Ver clientes/ }),
      ).toHaveAttribute('href', '/clientes');
      await expect(
        shortcuts.getByRole('link', { name: /Novo Orçamento/ }),
      ).toHaveAttribute('href', '/orcamentos/novo');
      await expect(
        shortcuts.getByRole('link', { name: /Ver Reservas/ }),
      ).toHaveAttribute('href', '/reservas');
      const date = pendingPage
        .locator('time')
        .filter({ hasText: /Posição de/ });
      const timestamp = await date.getAttribute('datetime');
      const dateLabel = new Intl.DateTimeFormat('pt-BR', {
        day: 'numeric',
        month: 'short',
        timeZone: 'America/Sao_Paulo',
      });
      await expect(date).toHaveText(
        'Posição de ' + dateLabel.format(new Date(timestamp)),
      );
      await expect(
        staffPage.getByText('Acompanhe a operação de locação da sua empresa.'),
      ).toBeVisible();
      await expectDashboardValues(pendingPage, reference);
      await expectDashboardValues(staffPage, staffReference);
      const ring = (dashboard) =>
        dashboard
          .getByRole('region', { name: 'Situação das reservas' })
          .locator('[style*="conic-gradient"]');
      await expect(ring(pendingPage)).toBeVisible();
      await expect(ring(normalPage)).toBeVisible();
      const regularApi = await api('dashboard', { token: regular.token });
      expect(regularApi.stock.available).toBe(regularApi.stock.registered);
      expect(regularApi.reservationsCreated).toHaveLength(1);
      expect(
        await ring(normalPage).evaluate(
          (element) => getComputedStyle(element).backgroundImage,
        ),
      ).toContain('conic-gradient');
      await expect(ring(page)).toHaveCount(0);
      await expect(page.getByText('Nenhuma reserva no momento.')).toBeVisible();
      await expect(
        page.getByText('Nenhuma reserva criada no mês selecionado.'),
      ).toBeVisible();
      await expect(page.getByText('Nenhuma unidade registrada.')).toBeVisible();
      await expect(page.getByText('Cliente sintético QA')).toHaveCount(0);
      await expectDashboardValues(
        page,
        await api('dashboard', { token: empty.token }),
      );

      const month = pendingPage.getByLabel('Mês de referência');
      await month.fill('2018-11');
      await pendingPage.getByRole('button', { name: 'Aplicar mês' }).click();
      await expect(pendingPage).toHaveURL(/mes=2018-11$/);
      await expectDashboardValues(
        pendingPage,
        await api('dashboard?month=2018-11', { token: pending.token }),
      );
      await expect(
        pendingPage.getByText('Nenhuma reserva criada no mês selecionado.'),
      ).toBeVisible();
      await pendingPage
        .getByRole('button', { name: 'Atualizar indicadores' })
        .click();
      await expect(month).toHaveValue('2018-11');

      await seedDistinctDatesAndLargeValues(
        pending,
        reference.month,
        reservationIds,
      );
      const category = await post('categories', {
        name: 'Estoque inativo de homologação',
      });
      const idle = await post('equipment', {
        categoryId: category.id,
        name: 'Equipamento inativo de homologação',
        characteristics: 'Equipamento sintético fora da disponibilidade atual',
        initialQuantity: 2147483647,
        dailyRateCents: 100,
      });
      await api('equipment/' + idle.id + '/status', {
        method: 'PATCH',
        token: pending.token,
        body: { status: 'INATIVO' },
        status: 204,
      });
      await month.fill(reference.month);
      await pendingPage.getByRole('button', { name: 'Aplicar mês' }).click();
      await expect(pendingPage).toHaveURL(
        new RegExp('mes=' + reference.month + '$'),
      );
      const refreshed = await api('dashboard?month=' + reference.month, {
        token: pending.token,
      });
      expect(BigInt(refreshed.moneyCents.activeCharges)).toBeGreaterThan(
        BigInt(Number.MAX_SAFE_INTEGER),
      );
      expect(BigInt(refreshed.stock.registered)).toBeGreaterThan(2147483647n);
      expect(refreshed.stock.available).toBe(reference.stock.available);
      expect(refreshed.pending.missedDeliveries).toBe(1);
      await expectDashboardValues(pendingPage, refreshed);
      const critical = pendingPage.getByRole('listitem').filter({
        has: pendingPage.getByRole('heading', {
          name: 'Entregas com período encerrado',
        }),
      });
      await expect(critical).toContainText('1');
      await expect(
        pendingPage.locator('main [style*="NaN"], main [style*="Infinity"]'),
      ).toHaveCount(0);
      const chart = pendingPage.getByText('Ver dados do gráfico', {
        exact: true,
      });
      await chart.focus();
      await pendingPage.keyboard.press('Enter');
      const table = pendingPage.getByRole('table', {
        name: 'Quantidade de reservas por dia de criação',
      });
      await expect(table).toBeVisible();
      const dates = await table
        .locator('time')
        .evaluateAll((entries) => entries.map((entry) => entry.dateTime));
      expect(dates).toEqual(
        refreshed.reservationsCreated.map(({ date }) => date),
      );
      expect(dates.length).toBeGreaterThanOrEqual(2);
      await expect(table.getByRole('cell')).toHaveText(
        refreshed.reservationsCreated.map(({ count }) => format.format(count)),
      );
      await capture(pendingPage, 'valores-altos-serie-esparsa', 360, 800);
      for (const label of [
        'Unidades registradas',
        'Valor total das operações',
      ]) {
        const fitsOneLine = await value(pendingPage, label).evaluate(
          (element) =>
            element.scrollHeight <=
            Math.ceil(parseFloat(getComputedStyle(element).lineHeight)),
        );
        expect(fitsOneLine).toBe(true);
      }
    }
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});
