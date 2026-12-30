import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e', use: { baseURL: process.env.E2E_URL ?? 'http://localhost:3000', trace: 'retain-on-failure' },
  projects: [{ name: 'mobil', use: devices['Pixel 7'] }, { name: 'desktop', use: devices['Desktop Chrome'] }],
  webServer: process.env.E2E_URL ? undefined : { command: 'npm run start', url: 'http://localhost:3000/api/health', reuseExistingServer: true },
});
