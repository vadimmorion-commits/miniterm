import { defineConfig } from '@playwright/test';

// E2E интерфейса MiniTerm: настоящий фронтенд (vite) в Chromium, а Tauri-команды подменены (e2e/mock.ts).
// Rust проверяют юнит-тесты (cargo test); здесь — вкладки, панели, настройки, оповещения агентов.
export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  workers: 1,
  reporter: [['list']],
  use: { locale: 'ru-RU', permissions: ['microphone'], launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] }, baseURL: 'http://localhost:1420', browserName: 'chromium', screenshot: 'only-on-failure', viewport: { width: 1280, height: 800 } },
  webServer: { command: 'npx vite --port 1420 --strictPort', url: 'http://localhost:1420', reuseExistingServer: true, timeout: 60_000 },
  outputDir: './e2e/.results',
});
