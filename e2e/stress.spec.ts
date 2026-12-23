import { test, expect } from '@playwright/test';
import { openApp } from './mock';

// Воспроизведение зависания 0.7.42: 12 вкладок, часть с агентами, WebGL включён, быстрые переключения вкладок при возобновлении.
const mk = (i: number) => i % 3 === 0
  ? { root: { t: 'leaf', cwd: `C:\\e2e\\w${i}`, agent: { key: 'opencode', cmd: 'opencode --standalone', cwd: `C:\\e2e\\w${i}` } }, active: 0, name: 'worker' + i }
  : { root: { t: 'leaf', cwd: `C:\\e2e\\w${i}` }, active: 0, name: 'shell' + i };

test('стресс: 12 вкладок, агенты, WebGL, быстрое переключение — страница остаётся живой', async ({ page }) => {
  const layout = { activeTab: 11, tabs: Array.from({ length: 12 }, (_, i) => mk(i)) };
  const errors = await openApp(page, { ui: { webgl: true, resumeMode: 'auto' }, layout });
  const alive = async (ms = 4000) => { const t = await Promise.race([page.evaluate(() => 1), new Promise(r => setTimeout(() => r('HUNG'), ms))]); return t; };
  expect(await alive()).toBe(1);
  // выводим что-то в панели и быстро щёлкаем по вкладкам: 11, 10, 9, потом по кругу
  for (const i of [10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0, 11, 10, 9]) {
    await page.locator('#tablist .tab').nth(i).click({ timeout: 5000 }).catch(() => {});
    await page.evaluate(() => { const mt = (window as any).__mt; for (const c of mt.calls.filter((x: any) => x.cmd === 'pty_spawn')) mt.emit(`pty-data-${c.args.id}`, 'PS C:\\e2e> \r\n'); });
    await page.waitForTimeout(120);
    expect(await alive(), 'после переключения на вкладку ' + i).toBe(1);
  }
  expect(errors).toEqual([]);
});
