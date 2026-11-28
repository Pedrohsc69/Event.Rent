import { expect, test } from '@playwright/test';
import {
  api,
  cnpj,
  email,
  login,
  password,
  register,
  seedCompany,
  webOrigin,
} from '../../scripts/qa/fixtures.mjs';

test.beforeAll(() => {
  if (
    !/^eventrent_identity_test_qa_[a-f0-9]+$/.test(
      process.env.EVENTRENT_QA_DATABASE ?? '',
    )
  ) {
    throw new Error(
      'Inicie pelo script test:playwright com banco descartável.',
    );
  }
});

async function loginInBrowser(page, address, secret = password) {
  await page.goto('/login');
  await page.getByLabel('E-mail corporativo:').fill(address);
  await page.getByLabel('Senha:', { exact: true }).fill(secret);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
}

test('Funcionário opera catálogo, estoque e baixas definitivas pelos controles existentes', async ({
  page,
}) => {
  const admin = await register('Empresa de permissões');
  const { reservationId } = await seedCompany(admin, 1, 1, true);
  const { details } = await api('reservations/' + reservationId, {
    token: admin.token,
  });
  const maintenanceId = details.operational.maintenance[0].id;
  await api('maintenance/' + maintenanceId + '/complete', {
    method: 'POST',
    token: admin.token,
    status: 200,
    body: {
      recovered: 0,
      unrecoverable: 1,
      costCents: 0,
      effectiveAt: new Date().toISOString(),
    },
  });
  const staffEmail = email();
  await api('employees', {
    method: 'POST',
    token: admin.token,
    body: {
      name: 'Operador Playwright',
      email: staffEmail,
      temporaryPassword: password,
    },
  });
  const temporary = await login(staffEmail);
  const secret = password + '-operador';
  await api('auth/change-password', {
    method: 'POST',
    token: temporary.accessToken,
    status: 204,
    body: { currentPassword: password, newPassword: secret },
  });
  await loginInBrowser(page, staffEmail, secret);
  await expect(page).toHaveURL(/\/dashboard/);
  const dialog = page.getByRole('dialog');
  const save = () =>
    dialog.getByRole('button', { name: 'Salvar', exact: true }).click();
  const row = (name) => page.getByRole('row', { name });
  await page.goto('/categorias-kits');
  await page.getByRole('button', { name: 'Nova Categoria' }).click();
  await dialog.getByLabel('Nome da categoria').fill('Categoria do operador');
  await save();
  await row(/Categoria do operador/)
    .getByRole('button', { name: 'Editar categoria' })
    .click();
  await dialog
    .getByLabel('Nome da categoria')
    .fill('Categoria editada pelo operador');
  await save();
  const categoryRow = row(/Categoria editada pelo operador/);
  await categoryRow
    .getByRole('button', { name: 'Desativar categoria' })
    .click();
  await dialog.getByRole('button', { name: 'Confirmar desativação' }).click();
  await categoryRow.getByRole('button', { name: 'Ativar categoria' }).click();
  await dialog.getByRole('button', { name: 'Confirmar reativação' }).click();
  await expect(
    categoryRow.getByRole('button', { name: 'Desativar categoria' }),
  ).toBeEnabled();

  await page.goto('/equipamentos');
  await page.getByRole('button', { name: 'Novo Equipamento' }).click();
  await dialog
    .getByLabel('Nome do equipamento')
    .fill('Equipamento do operador');
  await dialog.getByLabel('Características').fill('Equipamento de homologação');
  await dialog
    .getByLabel('Categoria', { exact: true })
    .selectOption({ label: 'Categoria editada pelo operador' });
  await dialog.getByLabel('Quantidade inicial').fill('5');
  await dialog.getByLabel('Diária (R$)').fill('120,00');
  await save();
  await row(/Equipamento do operador/)
    .getByRole('button', { name: 'Editar equipamento' })
    .click();
  await dialog
    .getByLabel('Nome do equipamento')
    .fill('Equipamento editado pelo operador');
  await save();
  const equipmentRow = row(/Equipamento editado pelo operador/);
  await equipmentRow
    .getByRole('button', { name: 'Desativar equipamento' })
    .click();
  await dialog.getByRole('button', { name: 'Confirmar desativação' }).click();
  await equipmentRow
    .getByRole('button', { name: 'Ativar equipamento' })
    .click();
  await dialog.getByRole('button', { name: 'Confirmar reativação' }).click();
  await equipmentRow
    .getByRole('button', { name: 'Movimentações de estoque' })
    .click();
  const history = dialog.getByRole('region', {
    name: 'Histórico de movimentações',
  });
  await expect(history.getByText('Estoque inicial')).toBeVisible();
  for (const [type, quantity, reason] of [
    ['ENTRADA', '3', 'Entrada do operador'],
    ['BAIXA', '1', 'Baixa do operador'],
    ['AJUSTE', '2', 'Ajuste positivo do operador'],
    ['AJUSTE', '-1', 'Ajuste negativo do operador'],
  ]) {
    await dialog.getByLabel('Tipo de movimentação').selectOption(type);
    await dialog.getByLabel('Quantidade', { exact: true }).fill(quantity);
    await dialog.getByLabel('Motivo').fill(reason);
    await dialog
      .getByRole('button', { name: 'Confirmar movimentação' })
      .click();
    await expect(history.getByText(reason, { exact: true })).toBeVisible();
  }
  await dialog.getByRole('button', { name: 'Fechar diálogo' }).click();
  const before = await api('dashboard', { token: admin.token });
  expect(before.stock.registered).toBe(28);

  async function writeOff(reason) {
    await dialog
      .getByRole('button', { name: 'Registrar baixa definitiva' })
      .click();
    await dialog.getByLabel('Quantidade', { exact: true }).fill('1');
    await dialog.getByLabel('Justificativa').fill(reason);
    await dialog
      .getByRole('checkbox', {
        name: 'Confirmo a baixa definitiva do estoque.',
      })
      .check();
    await dialog.getByRole('button', { name: 'Confirmar baixa' }).click();
    await expect(dialog.getByText(reason, { exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: 'Fechar diálogo' }).click();
  }
  await page.goto('/ocorrencias-cobrancas');
  await row(/Perda/)
    .getByRole('button', { name: /^Visualizar/ })
    .click();
  await writeOff('Perda regularizada pelo operador');
  await page.goto('/manutencao');
  await page
    .getByRole('button', {
      name: 'Visualizar manutenção ' + maintenanceId.slice(0, 8).toUpperCase(),
    })
    .click();
  await writeOff('Irrecuperável baixado pelo operador');
  await page.goto('/ocorrencias-cobrancas');
  const chargesTab = page.getByRole('tab', { name: /^Cobranças/ });
  await expect(async () => {
    await chargesTab.click();
    await expect(chargesTab).toHaveAttribute('aria-selected', 'true', {
      timeout: 1000,
    });
  }).toPass({ timeout: 6000 });
  await page
    .getByRole('tabpanel', { name: /^Cobranças/ })
    .getByRole('button', { name: /^Visualizar/ })
    .click();
  await expect(
    dialog.getByText('Cobrança sintética', { exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByRole('button', { name: 'Cancelar cobrança' }),
  ).toHaveCount(0);
  await page.goto('/dashboard');
  await expect(
    page
      .getByRole('region', { name: 'Situação do estoque' })
      .getByText('Unidades registradas', { exact: true })
      .locator('xpath=following-sibling::dd'),
  ).toContainText('26');
  await expect(page.getByRole('link', { name: 'Funcionários' })).toHaveCount(0);
  const after = await api('dashboard', { token: admin.token });
  expect(after.stock).toMatchObject({
    registered: 26,
    lost: 0,
    unrecoverable: 0,
  });
});

test('identidade, Dashboard, módulos e isolamento', async ({
  page,
  browser,
  request,
}) => {
  const address = email();
  await page.goto('/cadastro');
  await page.getByLabel(/Nome da empresa/).fill('Empresa Playwright');
  await page.getByLabel(/CNPJ/).fill(cnpj());
  await page.getByLabel(/Nome completo/).fill('Admin Playwright');
  await page.getByLabel(/E-mail corporativo/).fill(address);
  await page.getByLabel(/^Senha/).fill(password);
  await page.getByLabel(/Confirmar senha/).fill(password);
  await page.getByRole('button', { name: 'Criar Conta' }).click();
  await expect(page).toHaveURL(/\/login/);
  await loginInBrowser(page, address);
  await expect(
    page.getByRole('heading', { name: 'Visão geral da operação' }),
  ).toBeVisible();
  await expect(page.getByText('Nenhuma pendência no momento.')).toBeVisible();
  const { accessToken: admin } = await login(address);
  const fixtures = await seedCompany({ token: admin }, 2, 2);
  await page.getByRole('button', { name: 'Atualizar indicadores' }).click();
  await expect(
    page.getByRole('heading', { name: 'Indicadores mensais' }),
  ).toBeVisible();
  await expect(page.getByText('Cliente sintético QA').first()).toBeVisible();
  await expect(
    page.getByText('R$ 84,88', { exact: true }).first(),
  ).toBeVisible();
  await page.goto('/dashboard?mes=2026-13');
  await expect(
    page.getByRole('alert').filter({ hasText: 'Selecione um mês válido' }),
  ).toBeVisible();
  await page.goto('/dashboard');

  for (const viewport of [
    { width: 1920, height: 1080 },
    { width: 1366, height: 768 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
    { width: 360, height: 800 },
  ]) {
    await page.setViewportSize(viewport);
    await expect(
      page.getByRole('heading', { name: 'Próximas Locações' }),
    ).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(viewport.width);
  }
  const menuButton = page.getByRole('button', { name: 'Abrir menu' });
  await menuButton.focus();
  await page.keyboard.press('Enter');
  const menu = page.getByRole('dialog', { name: 'Menu' });
  await expect(menu.getByRole('button', { name: 'Fechar menu' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(menuButton).toBeFocused();
  await page.goto('/clientes');
  await page.getByRole('button', { name: 'Novo Cliente' }).click();
  const form = page.getByRole('dialog');
  await form.getByRole('button', { name: 'Salvar' }).click();
  const customerName = form.getByLabel(/Nome completo/);
  await expect(customerName).toBeFocused();
  await customerName.fill('Cliente cadastrado no navegador');
  await form.getByLabel('CPF', { exact: true }).fill('11144477735');
  await form.getByRole('button', { name: 'Salvar' }).click();
  await expect(
    page.getByRole('row', { name: /Cliente cadastrado no navegador/ }),
  ).toBeVisible();
  await page.setViewportSize({ width: 1366, height: 768 });
  for (const [route, heading] of [
    ['/clientes', /Clientes/],
    ['/equipamentos', /Equipamentos/],
    ['/orcamentos', /Orçamentos/],
    ['/orcamentos/novo', /Novo Orçamento/i],
    ['/reservas', /Reservas/],
    ['/entregas', /Entregas/],
    ['/devolucoes', /Devoluções/],
    ['/ocorrencias-cobrancas', /Ocorrências/],
    ['/manutencao', /Manutenção/],
  ]) {
    await page.goto(route);
    await expect(
      page.getByRole('heading', { name: heading, level: 1 }),
    ).toBeVisible();
  }

  const staffEmail = email();
  await api('employees', {
    method: 'POST',
    token: admin,
    body: {
      name: 'Funcionário Playwright',
      email: staffEmail,
      temporaryPassword: password,
    },
  });
  const staff = await browser.newPage({ baseURL: webOrigin });
  try {
    await loginInBrowser(staff, staffEmail);
    await expect(staff).toHaveURL(/\/alterar-senha/);
    await staff
      .getByLabel('Senha temporária atual', { exact: true })
      .fill(password);
    await staff
      .getByLabel('Nova senha', { exact: true })
      .fill(password + '-nova');
    await staff
      .getByLabel('Confirme a nova senha', { exact: true })
      .fill(password + '-nova');
    await staff
      .getByRole('button', { name: 'Alterar senha', exact: true })
      .click();
    await expect(staff).toHaveURL(/\/login/);
    await loginInBrowser(staff, staffEmail, password + '-nova');
    await expect(
      staff.getByText('R$ 84,88', { exact: true }).first(),
    ).toBeVisible();
    await staff.goto('/funcionarios');
    await expect(
      staff
        .getByRole('status')
        .filter({ hasText: 'Você não possui permissão' }),
    ).toBeVisible();
  } finally {
    await staff.close();
  }
  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Sair', exact: true }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/login/);

  const other = await register();
  await loginInBrowser(page, other.address);
  await expect(page.getByText('Nenhuma pendência no momento.')).toBeVisible();
  await expect(page.getByText('Cliente sintético QA')).toHaveCount(0);
  const foreign = await request.get(
    'http://localhost:3001/api/reservations/' + fixtures.reservationId,
    { headers: { Authorization: 'Bearer ' + other.token } },
  );
  expect(foreign.status()).toBe(404);
});
