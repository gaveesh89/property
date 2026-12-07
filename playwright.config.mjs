import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:3180';
export default defineConfig({
  testDir: './tests/browser',
  workers: 2,
  use: { baseURL, channel: process.env.PLAYWRIGHT_CHANNEL || undefined },
  projects: [
    { name: 'mobile', use: { viewport: { width: 375, height: 812 } } },
    { name: 'desktop', use: { viewport: { width: 1280, height: 900 } } }
  ],
  webServer: { command: 'pnpm start --hostname 127.0.0.1 --port 3180', url: baseURL }
});
