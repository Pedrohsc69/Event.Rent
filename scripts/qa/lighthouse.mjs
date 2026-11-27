import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { launch } from 'chrome-launcher';
import lighthouse from 'lighthouse';
import { password, register, seedCompany, webOrigin } from './fixtures.mjs';

const account = await register('Empresa Lighthouse');
await seedCompany(account, 4, 3);
const chrome = await launch({
  chromePath: process.env.EVENTRENT_CHROME_PATH,
  chromeFlags: ['--headless=new', '--disable-background-networking'],
});

async function audit(path, publicPage = false) {
  const { lhr } = await lighthouse(webOrigin + path, {
    port: chrome.port,
    disableStorageReset: true,
    logLevel: 'error',
    onlyCategories: [
      'performance',
      'accessibility',
      'best-practices',
      ...(publicPage ? ['seo'] : []),
    ],
  });
  if (lhr.runtimeError || new URL(lhr.finalDisplayedUrl).pathname !== path)
    throw new Error(`Lighthouse não concluiu a avaliação de ${path}`);
  const metrics = [
    'largest-contentful-paint',
    'cumulative-layout-shift',
    'total-blocking-time',
    'first-contentful-paint',
    'speed-index',
  ];
  return {
    path,
    browser: lhr.environment.hostUserAgent,
    settings: lhr.configSettings.formFactor,
    scores: Object.fromEntries(
      Object.entries(lhr.categories).map(([key, value]) => [key, value.score]),
    ),
    metrics: Object.fromEntries(
      metrics.map((key) => [key, lhr.audits[key].numericValue]),
    ),
    failedAccessibility: lhr.categories.accessibility.auditRefs
      .filter(({ id }) => lhr.audits[id].score === 0)
      .map(({ id }) => id),
    failedBestPractices: lhr.categories['best-practices'].auditRefs
      .filter(({ id }) => lhr.audits[id].score === 0)
      .map(({ id }) => id),
  };
}

try {
  const results = [await audit('/', true), await audit('/login', true)];
  const browser = await chromium.connectOverCDP(
    `http://localhost:${chrome.port}`,
  );
  const page = await browser.contexts()[0].newPage();
  await page.goto(webOrigin + '/login');
  await page.getByLabel('E-mail corporativo:').fill(account.address);
  await page.getByLabel('Senha:', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Entrar', exact: true }).click();
  await page.waitForURL('**/dashboard');
  for (const path of ['/dashboard', '/equipamentos', '/orcamentos/novo'])
    results.push(await audit(path));
  writeFileSync(
    '.runtime/lighthouse-summary.json',
    JSON.stringify(results, null, 2),
  );
  console.log(results);
} finally {
  await chrome.kill();
}
