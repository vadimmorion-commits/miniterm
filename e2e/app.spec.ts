import { test, expect } from '@playwright/test';
import { openApp } from './mock';

test('старт: окно поднимается без ошибок, одна вкладка с терминалом', async ({ page }) => {
  const errors = await openApp(page);
  await expect(page.locator('.xterm')).toHaveCount(1);
  expect(await page.evaluate(() => (window as any).__mt.count('pty_spawn'))).toBe(1);
  expect(errors).toEqual([]);
});

test('новая вкладка: кнопка «+» добавляет вкладку и запускает ещё один pty', async ({ page }) => {
  const errors = await openApp(page);
  await page.locator('#newbtn').click();
  await expect(page.locator('#tablist .tab')).toHaveCount(2);
  await expect.poll(() => page.evaluate(() => (window as any).__mt.count('pty_spawn'))).toBe(2);
  expect(errors).toEqual([]);
});

test('вывод pty попадает в терминал', async ({ page }) => {
  await openApp(page, { ui: { webgl: false } });   // обычный (DOM) рендерер: текст виден в разметке
  const id = await page.evaluate(() => (window as any).__mt.last('pty_spawn').id);
  await page.evaluate(i => (window as any).__mt.emit(`pty-data-${i}`, 'hello-e2e\r\n'), id);
  await expect(page.locator('.xterm-rows')).toContainText('hello-e2e');
});

test('переименование вкладки: двойной клик, Enter, имя сохраняется в раскладке', async ({ page }) => {
  await openApp(page);
  const tab = page.locator('#tablist .tab').first();
  await tab.click(); await tab.click();
  const inp = page.locator('#tablist input.trename');
  await expect(inp).toBeVisible();
  await inp.fill('Проект X'); await inp.press('Enter');
  await expect(page.locator('#tablist .tab').first()).toContainText('Проект X');
  await page.waitForTimeout(600);
  const saved = await page.evaluate(() => localStorage.getItem('miniterm.layout.v1'));
  expect(saved).toContain('Проект X');
});

test('поиск в выводе: Ctrl+Shift+F открывает панель, Escape закрывает', async ({ page }) => {
  await openApp(page);
  await page.locator('.xterm').first().click();
  await page.keyboard.press('Control+Shift+F');
  await expect(page.locator('.psearch input')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.psearch')).toHaveCount(0);
});

test('настройки → «Агенты»: панель открывается, mlai под наблюдением по умолчанию', async ({ page }) => {
  const errors = await openApp(page);
  await page.locator('#btnSet').click();
  await page.locator('.mtab[data-tab="agents"]').click();
  await expect(page.locator('#pane-agents')).toContainText('mlai');
  expect(errors).toEqual([]);
});

test('справка и список горячих клавиш открываются', async ({ page }) => {
  const errors = await openApp(page);
  await page.locator('#btnHelp').click();
  await expect(page.locator('body')).toContainText('0.7.');
  await page.keyboard.press('Escape');
  await page.locator('#btnKeys').click();
  await expect(page.locator('body')).toContainText('Ctrl+Shift+F');
  expect(errors).toEqual([]);
});

test('агент ждёт ответа: точка на вкладке, заголовок окна «(1)», запрос внимания; после ответа гаснет', async ({ page }) => {
  const layout = {
    activeTab: 0,
    tabs: [
      { root: { t: 'leaf', cwd: 'C:\\e2e' }, active: 0 },
      { root: { t: 'leaf', cwd: 'C:\\e2e\\agent', agent: { key: 'mlai', cmd: 'mlai', cwd: 'C:\\e2e\\agent' } }, active: 0 },
    ],
  };
  const errors = await openApp(page, { ui: { webgl: false, resumeMode: 'off' }, layout });
  await expect(page.locator('#tablist .tab')).toHaveCount(2);
  // панели второй вкладки создаются, но запускаются при первом показе: покажем и вернёмся на первую
  await page.locator('#tablist .tab').nth(1).click();
  await expect.poll(() => page.evaluate(() => (window as any).__mt.count('pty_spawn'))).toBe(2);
  const id = await page.evaluate(() => (window as any).__mt.last('pty_spawn').id);
  await page.evaluate(i => (window as any).__mt.emit(`pty-data-${i}`, 'Running tool...\r\nWaiting for your approval\r\n[y]es [n]o [a]lways\r\n'), id);
  await page.locator('#tablist .tab').nth(0).click();
  await expect(page.locator('#tablist .wdot')).toHaveCount(1, { timeout: 10_000 });
  await expect.poll(() => page.evaluate(() => (window as any).__mt.calls.some((c: any) => c.cmd === 'plugin:window|set_title' && /^\(1\)/.test(c.args?.value ?? '')))).toBe(true);
  expect(await page.evaluate(() => (window as any).__mt.count('plugin:window|request_user_attention'))).toBeGreaterThan(0);
  // агент снова что-то пишет и замолкает не на вопросе: ожидание снимается
  await page.evaluate(i => (window as any).__mt.emit(`pty-data-${i}`, '\x1b[2J\x1b[Hdone, continuing\r\n'), id);
  await expect(page.locator('#tablist .wdot.ask')).toHaveCount(0, { timeout: 10_000 });
  expect(errors).toEqual([]);
});
