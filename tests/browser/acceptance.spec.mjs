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
    page.getByRole('heading', { name: 'Resumo operacional' }),
  ).toBeVisible();
  await expect(page.getByText('Nenhuma pendência no momento.')).toBeVisible();
  const { accessToken: admin } = await login(address);
  const fixtures = await seedCompany({ token: admin }, 2, 2);
  await page.getByRole('button', { name: 'Atualizar indicadores' }).click();
  await expect(
    page.getByRole('heading', { name: 'Valores do mês' }),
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
