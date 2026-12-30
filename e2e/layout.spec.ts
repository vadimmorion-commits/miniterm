import { test, expect, Page } from '@playwright/test';
import { openApp } from './mock';

const mt = <T>(page: Page, fn: string, ...a: unknown[]) => page.evaluate(([f, args]) => (window as any).__mt[f as string](...(args as unknown[])), [fn, a] as const) as Promise<T>;
const spawns = (page: Page) => mt<number>(page, 'count', 'pty_spawn');
const ui = { webgl: false };

test('разделение: Ctrl+Shift+D делит вправо, Ctrl+Shift+E вниз; панелей становится больше', async ({ page }) => {
  const errors = await openApp(page, { ui });
  await page.locator('.xterm').first().click();
  await page.keyboard.press('Control+Shift+D');
  await expect(page.locator('.pane')).toHaveCount(2);
  await expect(page.locator('.divider')).toHaveCount(1);
  await page.keyboard.press('Control+Shift+E');
  await expect(page.locator('.pane')).toHaveCount(3);
  await expect.poll(() => spawns(page)).toBe(3);
  expect(errors).toEqual([]);
});

test('закрытие панели: Ctrl+W спрашивает подтверждение; «Отмена» ничего не закрывает, «Закрыть» убирает панель', async ({ page }) => {
  await openApp(page, { ui });
  await page.locator('.xterm').first().click();
  await page.keyboard.press('Control+Shift+D');
  await expect(page.locator('.pane')).toHaveCount(2);
  await page.keyboard.press('Control+W');
  await expect(page.locator('.cdlg')).toBeVisible();
  await page.locator('.cdlg .btn', { hasText: 'Отмена' }).click();
  await expect(page.locator('.pane')).toHaveCount(2);
  await page.keyboard.press('Control+W');
  await page.locator('.cdlg .btn.danger').click();
  await expect(page.locator('.pane')).toHaveCount(1);
  expect(await mt<number>(page, 'count', 'pty_kill')).toBeGreaterThan(0);
});

test('закрытие вкладки: после подтверждения остаётся одна, pty убит; последняя вкладка заменяется новой', async ({ page }) => {
  await openApp(page, { ui });
  await page.locator('#newbtn').click();
  await expect(page.locator('#tablist .tab')).toHaveCount(2);
  await page.keyboard.press('Control+W');
  await page.locator('.cdlg .btn.danger').click();
  await expect(page.locator('#tablist .tab')).toHaveCount(1);
  await page.keyboard.press('Control+W');
  await page.locator('.cdlg .btn.danger').click();
  await expect(page.locator('#tablist .tab')).toHaveCount(1);   // пустого окна не бывает
  await expect.poll(() => spawns(page)).toBe(3);
});

test('переключение вкладок: Ctrl+Tab идёт по кругу вперёд, Ctrl+Shift+Tab назад', async ({ page }) => {
  await openApp(page, { ui });
  await page.locator('#newbtn').click();
  await page.locator('#newbtn').click();
  const active = () => page.locator('#tablist .tab').evaluateAll(els => els.findIndex(e => e.classList.contains('active')));
  expect(await active()).toBe(2);
  await page.keyboard.press('Control+Tab');
  expect(await active()).toBe(0);
  await page.keyboard.press('Control+Shift+Tab');
  expect(await active()).toBe(2);
});

test('поиск вкладок фильтрует список по имени', async ({ page }) => {
  const layout = { activeTab: 0, tabs: [
    { root: { t: 'leaf', cwd: 'C:\\e2e\\alpha' }, active: 0, name: 'Альфа' },
    { root: { t: 'leaf', cwd: 'C:\\e2e\\beta' }, active: 0, name: 'Бета' },
    { root: { t: 'leaf', cwd: 'C:\\e2e\\gamma' }, active: 0, name: 'Гамма' },
  ] };
  await openApp(page, { ui, layout });
  await expect(page.locator('#tablist .tab')).toHaveCount(3);
  await page.locator('#searchbtn').click();
  await page.locator('#tabq').fill('бет');
  await expect(page.locator('#tablist .tab')).toHaveCount(1);
  await expect(page.locator('#tablist .tab')).toContainText('Бета');
  await page.locator('#tabq').fill('');
  await expect(page.locator('#tablist .tab')).toHaveCount(3);
});

test('раскладка переживает перезагрузку: вкладки, имя и разделение восстанавливаются', async ({ page }) => {
  await openApp(page, { ui });
  await page.locator('.xterm').first().click();
  await page.keyboard.press('Control+Shift+D');
  await page.locator('#newbtn').click();
  await expect(page.locator('#tablist .tab')).toHaveCount(2);
  await page.waitForTimeout(700);
  await page.reload();
  await page.waitForSelector('.xterm');
  await expect(page.locator('#tablist .tab')).toHaveCount(2);
  await page.locator('#tablist .tab').first().click();
  await expect(page.locator('.pane:visible')).toHaveCount(2);
});

test('битая сохранённая раскладка не мешает старту: открывается одна пустая вкладка', async ({ page }) => {
  const errors = await openApp(page, { ui, layout: { tabs: 'мусор' } });
  await expect(page.locator('#tablist .tab')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('ошибка запуска оболочки показывается в панели, Enter повторяет запуск', async ({ page }) => {
  await openApp(page, { ui });
  await page.evaluate(() => (window as any).__mt.override('pty_spawn', () => { throw 'нет такой оболочки'; }));
  await page.locator('#newbtn').click();
  await expect(page.locator('.xterm-rows').last()).toContainText('нет такой оболочки', { timeout: 8000 });
  await page.evaluate(() => (window as any).__mt.override('pty_spawn', () => 500));
  const before = await spawns(page);
  await page.locator('.xterm').last().click();
  await page.keyboard.press('Enter');
  await expect.poll(() => spawns(page)).toBeGreaterThan(before);
});

const agentLayout = (n = 1) => ({ activeTab: 0, tabs: Array.from({ length: n }, (_, i) =>
  ({ root: { t: 'leaf', cwd: `C:\\e2e\\a${i}`, agent: { key: 'mlai', cmd: 'mlai', cwd: `C:\\e2e\\a${i}` } }, active: 0 })) });

test('возобновление агентов, режим «спрашивать»: диалог с числом агентов; «Позже» ничего не запускает, но список остаётся на кнопке', async ({ page }) => {
  await openApp(page, { ui: { ...ui, resumeMode: 'ask' }, layout: agentLayout(1) });
  await expect(page.locator('.cdlg')).toContainText('(1)');
  await page.locator('.cdlg-ov').click({ position: { x: 5, y: 5 } }); // мимо окна: не закрывается
  await page.locator('.cdlg .btn', { hasText: 'Позже' }).click();
  await expect(page.locator('.resumechip')).toContainText('(1)');
  await page.waitForTimeout(1500);
  const writes = await page.evaluate(() => (window as any).__mt.calls.filter((c: any) => c.cmd === 'pty_write').map((c: any) => c.args.data ?? c.args.text ?? JSON.stringify(c.args)));
  expect(writes.join('')).not.toContain('mlai');
});

test('возобновление агентов, режим «спрашивать»: «Вернуть» отправляет команду агента в оболочку', async ({ page }) => {
  await openApp(page, { ui: { ...ui, resumeMode: 'ask' }, layout: agentLayout(1) });
  await page.locator('.cdlg .btn.danger').click();
  await expect.poll(() => spawns(page)).toBe(1);
  const id = await page.evaluate(() => (window as any).__mt.last('pty_spawn').id);
  await page.evaluate(i => (window as any).__mt.emit(`pty-data-${i}`, 'PS C:\\e2e> '), id);
  await expect.poll(() => page.evaluate(() => (window as any).__mt.calls.some((c: any) => c.cmd === 'pty_write' && JSON.stringify(c.args).includes('mlai'))), { timeout: 10_000 }).toBe(true);
});

test('возобновление агентов, режим «выкл.»: диалога нет, команды не отправляются', async ({ page }) => {
  await openApp(page, { ui: { ...ui, resumeMode: 'off' }, layout: agentLayout(1) });
  await page.waitForTimeout(1200);
  await expect(page.locator('.cdlg')).toHaveCount(0);
  const id = await page.evaluate(() => (window as any).__mt.last('pty_spawn')?.id);
  if (id) await page.evaluate(i => (window as any).__mt.emit(`pty-data-${i}`, 'PS C:\\e2e> '), id);
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => (window as any).__mt.calls.some((c: any) => c.cmd === 'pty_write' && JSON.stringify(c.args).includes('mlai')))).toBe(false);
});

test('возобновление агентов, режим «авто»: без диалога, команда уходит сама', async ({ page }) => {
  await openApp(page, { ui: { ...ui, resumeMode: 'auto' }, layout: agentLayout(1) });
  await expect(page.locator('.cdlg')).toHaveCount(0);
  await expect.poll(() => spawns(page)).toBe(1);
  const id = await page.evaluate(() => (window as any).__mt.last('pty_spawn').id);
  await page.evaluate(i => (window as any).__mt.emit(`pty-data-${i}`, 'PS C:\\e2e> '), id);
  await expect.poll(() => page.evaluate(() => (window as any).__mt.calls.some((c: any) => c.cmd === 'pty_write' && JSON.stringify(c.args).includes('mlai'))), { timeout: 10_000 }).toBe(true);
});
