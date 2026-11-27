import { defineConfig } from '@playwright/test';

const chrome = process.env.EVENTRENT_CHROME_PATH;

export default defineConfig({
  testDir: './tests/browser',
  outputDir: './.runtime/playwright',
  reporter: 'list',
  workers: 1,
  timeout: 60_000,
  use: { baseURL: 'http://localhost:3000' },
  projects: [
    { name: 'Edge', use: { browserName: 'chromium', channel: 'msedge' } },
    {
      name: 'Chrome',
      use: {
        browserName: 'chromium',
        ...(chrome
          ? { launchOptions: { executablePath: chrome } }
          : { channel: 'chrome' }),
      },
    },
    { name: 'Firefox', use: { browserName: 'firefox' } },
  ],
});
