import { test, expect, Page } from '@playwright/test';
import { openApp } from './mock';

const ui = { webgl: false };
const names = (page: Page) => page.locator('#tablist .tab').evaluateAll(els => els.map(e => (e as HTMLElement).dataset.label));
const layoutOf = (list: [string, string][]) => ({ activeTab: 0, tabs: list.map(([name, cwd]) => ({ root: { t: 'leaf', cwd }, active: 0, name })) });
const calls = (page: Page, cmd: string) => page.evaluate(c => (window as any).__mt.calls.filter((x: any) => x.cmd === c).map((x: any) => x.args), cmd);

test('вкладки: перетаскивание меняет порядок (первая уезжает вниз) и порядок сохраняется', async ({ page }) => {
  await openApp(page, { ui, layout: layoutOf([['A', 'C:\\a'], ['B', 'C:\\b'], ['C', 'C:\\c']]) });
  const t = page.locator('#tablist .tab');
  const a = await t.nth(0).boundingBox(), c = await t.nth(2).boundingBox();
  await page.mouse.move(a!.x + 20, a!.y + a!.height / 2);
  await page.mouse.down();
  await page.mouse.move(a!.x + 20, a!.y + a!.height / 2 + 15, { steps: 4 });
  await page.mouse.move(c!.x + 20, c!.y + c!.height - 2, { steps: 8 });
  await page.mouse.up();
  expect(await names(page)).toEqual(['B', 'C', 'A']);
  await page.waitForTimeout(600);
  expect(await page.evaluate(() => localStorage.getItem('miniterm.layout.v1'))).toMatch(/"name":"B".*"name":"C".*"name":"A"/s);
});

test('вкладки: перетаскивание можно выключить в настройках — порядок не меняется', async ({ page }) => {
  await openApp(page, { ui: { ...ui, tabsDrag: false }, layout: layoutOf([['A', 'C:\\a'], ['B', 'C:\\b'], ['C', 'C:\\c']]) });
  const t = page.locator('#tablist .tab');
  const a = await t.nth(0).boundingBox(), c = await t.nth(2).boundingBox();
  await page.mouse.move(a!.x + 20, a!.y + a!.height / 2);
  await page.mouse.down();
  await page.mouse.move(c!.x + 20, c!.y + c!.height - 2, { steps: 10 });
  await page.mouse.up();
  expect(await names(page)).toEqual(['A', 'B', 'C']);
});

test('вкладки: «Сгруппировать» собирает вкладки одной папки рядом', async ({ page }) => {
  await openApp(page, { ui: { ...ui, groupBtn: true }, layout: layoutOf([['A1', 'C:\\a'], ['B1', 'C:\\b'], ['A2', 'C:\\a'], ['B2', 'C:\\b']]) });
  await page.locator('#groupbtn').click();
  await page.locator('.ctxm .ctxi', { hasText: 'по проектам' }).click();
  expect(await names(page)).toEqual(['A1', 'A2', 'B1', 'B2']);
});

test('вкладки: средняя кнопка мыши закрывает вкладку после подтверждения', async ({ page }) => {
  await openApp(page, { ui, layout: layoutOf([['A', 'C:\\a'], ['B', 'C:\\b']]) });
  await page.locator('#tablist .tab').nth(1).click({ button: 'middle' });
  await page.locator('.cdlg .btn.danger').click();
  expect(await names(page)).toEqual(['A']);
});

test('вкладки: экспорт списка пишет файл «miniterm-tabs.json» (без sid, с агентами по галочке)', async ({ page }) => {
  const layout = { activeTab: 0, tabs: [{ root: { t: 'leaf', cwd: 'C:\\a', sid: 'secret-sid', agent: { key: 'mlai', cmd: 'mlai', cwd: 'C:\\a' } }, active: 0, name: 'A' }] };
  await openApp(page, { ui: { ...ui, resumeMode: 'off' }, layout });
  await page.evaluate(() => (window as any).__mt.override('write_downloads', (a: any) => 'C:\\Users\\e2e\\Downloads\\' + a.name));
  await page.locator('#btnSet').click(); await page.locator('.mtab[data-tab="system"]').click();
  await page.locator('#xtExport').click();
  await expect(page.locator('#xtMsg')).toContainText('miniterm-tabs.json');
  const w = (await calls(page, 'write_downloads'))[0];
  const j = JSON.parse(w.text);
  expect(j.miniterm).toBe('tabs'); expect(j.withAgents).toBe(true);
  expect(w.text).not.toContain('secret-sid');
  expect(JSON.stringify(j.state.tabs[0].root.agent)).toContain('mlai');
  await page.locator('#xtAgents').uncheck();
  await page.locator('#xtExport').click();
  await expect.poll(async () => (await calls(page, 'write_downloads')).length).toBe(2);
  expect((await calls(page, 'write_downloads'))[1].text).not.toContain('"agent"');
});

test('вкладки: импорт списка добавляет вкладки к текущим; чужой файл отклоняется', async ({ page }) => {
  await openApp(page, { ui: { ...ui, resumeMode: 'off' } });
  await page.locator('#btnSet').click(); await page.locator('.mtab[data-tab="system"]').click();
  const f = (o: unknown) => ({ name: 't.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(o)) });
  await page.locator('#xtFile').setInputFiles(f({ hello: 1 }));
  await expect(page.locator('#xtMsg')).toContainText('Это не файл списка вкладок');
  await page.locator('#xtFile').setInputFiles(f({ miniterm: 'tabs', v: 1, state: { activeTab: 0, tabs: [
    { root: { t: 'leaf', cwd: 'C:\\x' }, active: 0, name: 'Импорт 1' }, { root: { t: 'leaf', cwd: 'C:\\y' }, active: 0, name: 'Импорт 2' }] } }));
  await expect(page.locator('#xtMsg')).toContainText('Добавлено вкладок: 2');
  await page.locator('#setClose').click();
  expect(await names(page)).toEqual(['shell', 'Импорт 1', 'Импорт 2']);
});

test('терминал: правый клик открывает меню (копировать/вставить/выделить всё/очистить), «Очистить экран» работает', async ({ page }) => {
  await openApp(page, { ui });
  await page.locator('.xterm').first().click({ button: 'right' });
  const m = page.locator('.ctxm');
  for (const t of ['Копировать', 'Вставить', 'Выделить всё', 'Очистить экран']) await expect(m).toContainText(t);
  await m.getByText('Очистить экран').click();
  await expect(m).toHaveCount(0);
});

test('панели: Ctrl+B скрывает/показывает боковую панель, Ctrl+Shift+J — инструменты, F1 — горячие клавиши (Esc закрывает)', async ({ page }) => {
  await openApp(page, { ui });
  await expect(page.locator('#side')).toBeVisible();
  await page.keyboard.press('Control+b');
  await expect(page.locator('#side')).toBeHidden();
  await page.keyboard.press('Control+b');
  await expect(page.locator('#side')).toBeVisible();
  await page.keyboard.press('Control+Shift+J');
  await expect(page.locator('#tools')).toBeVisible();
  await page.keyboard.press('Control+Shift+J');
  await expect(page.locator('#tools')).toBeHidden();
  await page.keyboard.press('F1');
  await expect(page.locator('#keys')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#keys')).toBeHidden();
});

test('шрифт: Ctrl+= увеличивает, Ctrl+- уменьшает, Ctrl+0 сбрасывает', async ({ page }) => {
  await openApp(page, { ui });
  const size = async () => (await page.evaluate(() => JSON.parse(localStorage.getItem('miniterm.ui.v1') || '{}'))).fontSize;
  await page.locator('.xterm').first().click();
  await page.keyboard.press('Control+Equal'); await page.keyboard.press('Control+Equal');
  await expect.poll(size).toBe(16);
  await page.keyboard.press('Control+Minus');
  await expect.poll(size).toBe(15);
  await page.keyboard.press('Control+Digit0');
  await expect.poll(size).toBe(14);
});

test('окно: кнопки свернуть/развернуть/закрыть вызывают оконные команды', async ({ page }) => {
  await openApp(page, { ui });
  await page.locator('#wMin').click();
  await expect.poll(() => page.evaluate(() => (window as any).__mt.calls.some((c: any) => /minimize/.test(c.cmd)))).toBe(true);
  await page.locator('#wMax').click();
  await expect.poll(() => page.evaluate(() => (window as any).__mt.calls.some((c: any) => /maximize|toggle_maximize/.test(c.cmd)))).toBe(true);
});

test('вкладка от администратора: обычная вкладка, в неё печатается команда sudo', async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate(() => (window as any).__mt.override('admin_tab_prepare', () => 'sudo.exe pwsh -NoExit'));
  const tabs = page.locator('#tablist .tab');
  const before = await tabs.count();
  const spawns = await page.evaluate(() => (window as any).__mt.count('pty_spawn'));
  await page.click('#shellbtn');
  await page.locator('.ctxm .ctxi', { hasText: 'администратора' }).click();
  await expect(tabs).toHaveCount(before + 1);
  await expect.poll(() => page.evaluate(() => (window as any).__mt.count('pty_spawn'))).toBe(spawns + 1);
  await page.waitForTimeout(300);
  // the mock shell is silent: emulate its prompt
  await page.evaluate(() => { const m = (window as any).__mt; m.emit(`pty-data-${m.last('pty_spawn').id}`, 'PS> '); });
  await expect.poll(() => page.evaluate(() => (window as any).__mt.calls.filter((c: any) => c.cmd === 'pty_write').map((c: any) => c.args.data)), { timeout: 20_000 }).toContain('sudo.exe pwsh -NoExit\r');
  expect(errors).toEqual([]);
});

test('вкладка от администратора: отказ в окне Windows не открывает вкладку', async ({ page }) => {
  const errors = await openApp(page);
  await page.evaluate(() => (window as any).__mt.override('admin_tab_prepare', () => ''));
  const tabs = page.locator('#tablist .tab');
  const before = await tabs.count();
  await page.click('#shellbtn');
  await page.locator('.ctxm .ctxi', { hasText: 'администратора' }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__mt.count('admin_tab_prepare'))).toBe(1);
  await page.waitForTimeout(300);
  await expect(tabs).toHaveCount(before);
  expect(errors).toEqual([]);
});

test('вкладки: закрытие вкладки не пересобирает соседнюю, она видна и принимает ввод', async ({ page }) => {
  const errors = await openApp(page, { ui });
  await page.click('#newbtn');
  await page.click('#newbtn');
  const tabs = page.locator('#tablist .tab');
  await expect(tabs).toHaveCount(3);
  await tabs.nth(2).click();
  await tabs.nth(1).click();
  // mark the DOM of the third tab: it must survive the closing of the second one
  await tabs.nth(2).click();
  await page.evaluate(() => { (document.querySelector('.slot:not([style*="display: none"]) .xterm') as any).closest('.slot').dataset.mark = 'kept'; });
  await tabs.nth(1).click();
  await tabs.nth(1).click({ button: 'middle' });
  await page.locator('.cdlg button.danger').click();
  await expect(tabs).toHaveCount(2);
  await expect(page.locator('.slot[data-mark="kept"]')).toBeVisible();
  expect(errors).toEqual([]);
});

test('другая оболочка: стрелка открывает вкладку с cmd, она запоминается; «+» остаётся PowerShell', async ({ page }) => {
  await openApp(page, { ui });
  await expect.poll(async () => (await calls(page, 'pty_spawn')).length).toBe(1);
  await page.locator('#shellbtn').click();
  await expect(page.locator('.ctxm .ctxi')).toHaveText(['PowerShellCtrl+T', 'cmd', 'Git Bash', 'PowerShell от администратора']);
  await page.locator('.ctxm .ctxi', { hasText: 'cmd' }).click();
  await expect.poll(async () => (await calls(page, 'pty_spawn')).length).toBe(2);
  expect((await calls(page, 'pty_spawn'))[1].shell).toBe('cmd');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('miniterm.layout.v1') ?? '')).toContain('"shell":"cmd"');
  await page.locator('#newbtn').click();
  await expect.poll(async () => (await calls(page, 'pty_spawn')).length).toBe(3);
  expect((await calls(page, 'pty_spawn'))[2].shell).toBeFalsy();
});

test('другая оболочка: после перезапуска вкладка запускает ту же; закрытие оболочки закрывает вкладку, мгновенный выход — нет', async ({ page }) => {
  const layout = { activeTab: 0, tabs: [{ root: { t: 'leaf', cwd: 'C:\\a' }, active: 0, name: 'PS' }, { root: { t: 'leaf', cwd: 'C:\\b', shell: 'gitbash' }, active: 0, name: 'bash' }] };
  await openApp(page, { ui, layout });
  await page.locator('#tablist .tab').nth(1).click();
  await expect.poll(async () => (await calls(page, 'pty_spawn')).filter((a: any) => a.shell === 'gitbash').length).toBe(1);
  const id = (await calls(page, 'pty_spawn')).find((a: any) => a.shell === 'gitbash').id;
  await page.evaluate(i => (window as any).__mt.emit(`pty-exit-${i}`, null), id);
  await page.waitForTimeout(300);
  expect(await names(page)).toEqual(['PS', 'bash']);
  // Enter tries again; an exit after a normal life closes the tab
  await page.locator('.xterm:visible').click();
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await calls(page, 'pty_spawn')).filter((a: any) => a.shell === 'gitbash').length).toBe(2);
  await page.waitForTimeout(3100);
  await page.evaluate(i => (window as any).__mt.emit(`pty-exit-${i}`, null), id);
  await expect.poll(() => names(page)).toEqual(['PS']);
});

test('поиск вкладок: открывается лупой, Esc и повторное нажатие закрывают и снимают фильтр', async ({ page }) => {
  await openApp(page, { ui, layout: layoutOf([['Альфа', 'C:\\a'], ['Бета', 'C:\\b']]) });
  const q = page.locator('#tabq'), shown = page.locator('#tablist .tab:visible');
  await expect(q).toBeHidden();
  await page.locator('#searchbtn').click();
  await expect(q).toBeFocused();
  await q.fill('бет');
  await expect(shown).toHaveCount(1);
  await q.press('Escape');
  await expect(q).toBeHidden();
  await expect(shown).toHaveCount(2);
  await page.locator('#searchbtn').click();
  await q.fill('бет');
  await page.locator('#searchbtn').click();
  await expect(shown).toHaveCount(2);
  await page.locator('#sidemin').click();
  await page.locator('#searchbtn').click();
  await expect(q).toBeFocused();
});

test('вкладка: усыпить из контекстного меню и разбудить, разговор агента продолжается', async ({ page }) => {
  const errors = await openApp(page, { ui: { webgl: false, resumeMode: 'auto' }, layout: { activeTab: 0, tabs: [
    { active: 0, root: { t: 'leaf', cwd: 'C:/e2e/a', agent: { key: 'claude', cmd: 'claude', cwd: 'C:/e2e/a' } } },
    { active: 0, root: { t: 'leaf', cwd: 'C:/e2e/b', asleep: true, agent: { key: 'claude', cmd: 'claude', cwd: 'C:/e2e/b' } } },
  ] } });
  const count = (cmd: string) => page.evaluate(c => (window as any).__mt.count(c), cmd);
  const rows = page.locator('#tablist .tab');
  await expect(rows.nth(1)).toHaveClass(/asleep/);
  await expect.poll(() => count('pty_spawn')).toBe(1); // the sleeping tab is not started on restore
  await rows.nth(0).click({ button: 'right' });
  await page.locator('.ctxm').getByText('Усыпить', { exact: true }).click();
  await expect(rows.nth(0)).toHaveClass(/asleep/);
  await expect(page.locator('.sleepcover:visible')).toContainText('claude');
  await rows.nth(0).click({ button: 'right' });
  await page.locator('.ctxm').getByText('Разбудить', { exact: true }).click();
  await expect(rows.nth(0)).not.toHaveClass(/asleep/);
  await expect.poll(() => count('pty_spawn')).toBe(2);
  expect(errors).toEqual([]);
});
