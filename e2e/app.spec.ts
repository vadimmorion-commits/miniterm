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

// ---------- оповещения агентов: варианты ----------
const ag = (key: string, cmd = key) => ({ activeTab: 0, tabs: [
  { root: { t: 'leaf', cwd: 'C:\\e2e' }, active: 0 },
  { root: { t: 'leaf', cwd: 'C:\\e2e\\agent', agent: { key, cmd, cwd: 'C:\\e2e\\agent' } }, active: 0 },
] });
async function agentSays(page: any, key: string, text: string, watch?: unknown) {
  if (watch) await page.addInitScript((w: unknown) => localStorage.setItem('miniterm.watch.v1', JSON.stringify(w)), watch);
  await openApp(page, { ui: { webgl: false, resumeMode: 'off' }, layout: ag(key) });
  await page.locator('#tablist .tab').nth(1).click();
  await expect.poll(() => page.evaluate(() => (window as any).__mt.count('pty_spawn'))).toBe(2);
  const id = await page.evaluate(() => (window as any).__mt.last('pty_spawn').id);
  await page.evaluate(([i, t]: [number, string]) => (window as any).__mt.emit(`pty-data-${i}`, t), [id, text]);
  await page.locator('#tablist .tab').nth(0).click();
}

for (const [name, text] of [
  ['y/n', 'Apply the patch? (y/n)'],
  ['y/n/a', 'Run command? (y/n/a)'],
  ['do you want to proceed', 'Do you want to proceed?'],
  ['press enter', 'Press enter to continue'],
] as const) {
  test(`агент mlai: вопрос «${name}» даёт ожидание`, async ({ page }) => {
    await agentSays(page, 'mlai', `working\r\n${text}\r\n`);
    await expect(page.locator('#tablist .wdot')).toHaveCount(1, { timeout: 10_000 });
  });
}

test('агент mlai: обычный вывод без вопроса ожидания не вызывает', async ({ page }) => {
  await agentSays(page, 'mlai', 'compiling...\r\nall good\r\n');
  await page.waitForTimeout(3500);
  await expect(page.locator('#tablist .wdot.ask')).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).__mt.count('plugin:window|request_user_attention'))).toBe(0);
});

test('агент не из списка наблюдения (claude выключен по умолчанию): вопрос не вызывает оповещения', async ({ page }) => {
  await agentSays(page, 'claude', 'Apply? (y/n)\r\n');
  await page.waitForTimeout(3500);
  expect(await page.evaluate(() => (window as any).__mt.count('plugin:window|request_user_attention'))).toBe(0);
});

test('оповещение выключено в настройках (flash=false): запроса внимания нет, точка есть', async ({ page }) => {
  const cfg = { watch: { mlai: true }, flash: false, sound: false, title: true, remindMin: 5, quiet: false, silence: 20, journal: false, patterns: {} };
  await agentSays(page, 'mlai', 'Apply? (y/n)\r\n', cfg);
  await expect(page.locator('#tablist .wdot')).toHaveCount(1, { timeout: 10_000 });
  expect(await page.evaluate(() => (window as any).__mt.count('plugin:window|request_user_attention'))).toBe(0);
});

// ---------- запуск с включённым WebGL (ленивое создание для фоновых вкладок) ----------
test('WebGL включён: старт с несколькими вкладками и переключение между ними без ошибок', async ({ page }) => {
  const layout = { activeTab: 0, tabs: [0, 1, 2].map(i => ({ root: { t: 'leaf', cwd: `C:\\e2e\\t${i}` }, active: 0 })) };
  const errors = await openApp(page, { ui: { webgl: true }, layout });
  await expect(page.locator('#tablist .tab')).toHaveCount(3);
  for (const i of [1, 2, 0, 2]) { await page.locator('#tablist .tab').nth(i).click(); await page.waitForTimeout(250); }
  await expect(page.locator('.xterm:visible')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('внешние плагины подгружаются после первой отрисовки: окно с терминалом уже есть, когда приходит plugins_read', async ({ page }) => {
  await page.addInitScript(() => { (window as any).__t0 = performance.now(); });
  await openApp(page, { ui: { webgl: false } });
  await expect.poll(() => page.evaluate(() => (window as any).__mt.count('plugins_read'))).toBeGreaterThan(0);
  const order = await page.evaluate(() => { const c = (window as any).__mt.calls.map((x: any) => x.cmd); return { spawn: c.indexOf('pty_spawn'), plugins: c.indexOf('plugins_read') }; });
  expect(order.spawn).toBeGreaterThanOrEqual(0);
  expect(order.spawn).toBeLessThan(order.plugins);
});

// ---------- ВРЕМЕННАЯ диагностика агентов (удалить вместе с ней) ----------
const diagLayout = (key: string) => ({ activeTab: 0, tabs: [
  { root: { t: 'leaf', cwd: 'C:\\e2e' }, active: 0 },
  { root: { t: 'leaf', cwd: 'C:\\e2e\\agent', agent: { key, cmd: key, cwd: 'C:\\e2e\\agent' } }, active: 0 },
] });
async function diagOpen(page: any, key: string, text?: string) {
  const errors = await openApp(page, { ui: { webgl: false, resumeMode: 'off' }, layout: diagLayout(key) });
  await page.locator('#tablist .tab').nth(1).click();
  await expect.poll(() => page.evaluate(() => (window as any).__mt.count('pty_spawn'))).toBe(2);
  const id = await page.evaluate(() => (window as any).__mt.last('pty_spawn').id);
  if (text) await page.evaluate(([i, t]: [number, string]) => (window as any).__mt.emit(`pty-data-${i}`, t), [id, text]);
  await page.locator('#tablist .tab').nth(0).click();
  await page.locator('#btnSet').click();
  await page.locator('.mtab[data-tab="agents"]').click();
  return errors;
}

test('диагностика агентов: показывает строки экрана, найденный вопрос и причину оповещения', async ({ page }) => {
  const errors = await diagOpen(page, 'mlai', 'thinking\r\nWaiting for your approval\r\n[y]es [n]o [a]lways\r\n');
  const d = page.locator('#tab-agents');
  await expect(d).toContainText('Диагностика (временная)');
  await expect(d).toContainText('Waiting for your approval', { timeout: 8000 });
  await expect(d).toContainText('Сработавшая строка');
  await expect(d).toContainText(/Вопрос найден: оповещение отправлено|ждём 2 секунды/, { timeout: 10_000 });
  expect(errors).toEqual([]);
});

test('диагностика агентов: вопрос не распознан — причина названа, «+ шаблон» добавляет строку и после этого вопрос находится', async ({ page }) => {
  await diagOpen(page, 'mlai', 'Proceed with deleting 3 files? Ответ: пожалуйста\r\n');
  const d = page.locator('#tab-agents');
  await expect(d).toContainText('Вопрос не найден', { timeout: 8000 });
  const line = d.locator('.mono div', { hasText: 'Proceed with deleting' });
  await line.getByRole('button', { name: '+ шаблон' }).click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('miniterm.watch.v1') || '{}').agents.mlai.patterns as string);
  expect(saved).toContain('Proceed\\s+with\\s+deleting\\s+\\d+\\s+files');   // стандартные шаблоны сохранены, цифры обобщены
  expect(saved).toContain('y\\s*/\\s*n');   // стандартные шаблоны на месте
  await expect(d).toContainText(/Вопрос найден/, { timeout: 8000 });
});

test('диагностика агентов: вкладка без агента — «Не агент», кнопки «+ шаблон» нет', async ({ page }) => {
  await openApp(page, { ui: { webgl: false } });
  await page.locator('#btnSet').click();
  await page.locator('.mtab[data-tab="agents"]').click();
  await expect(page.locator('#tab-agents')).toContainText('Не агент');
  await expect(page.locator('#tab-agents').getByRole('button', { name: '+ шаблон' })).toHaveCount(0);
});

test('диагностика агентов: агент не включён в наблюдение — причина названа (claude по умолчанию выключен)', async ({ page }) => {
  await diagOpen(page, 'claude', 'Apply? (y/n)\r\n');
  await expect(page.locator('#tab-agents')).toContainText('не включён в наблюдение', { timeout: 8000 });
});

test('диагностика: «+ шаблон» можно отменить, строки из одних линий не показываются', async ({ page }) => {
  await diagOpen(page, 'mlai', 'Proceed with deleting 3 files? Ответ: пожалуйста\r\n────────────────────\r\n');
  const d = page.locator('#tab-agents');
  await expect(d).toContainText('Вопрос не найден', { timeout: 8000 });
  await expect(d.locator('.card div.mono').first()).toBeVisible();
  expect(await d.locator('.card div.mono').allTextContents()).not.toContain('────────────────────');
  expect((await d.locator('.card div.mono').allTextContents()).join('')).not.toContain('────');
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('miniterm.watch.v1') || '{}').agents?.mlai?.patterns ?? '');
  await d.locator('.mono div', { hasText: 'Proceed with deleting' }).getByRole('button', { name: '+ шаблон' }).click();
  await expect(d).toContainText('Шаблон добавлен');
  await d.getByRole('button', { name: 'Отменить' }).click();
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem('miniterm.watch.v1') || '{}').agents.mlai.patterns);
  expect(after).toBe(before);
});

test('индикация агентов выключена: ни точек, ни оповещений', async ({ page }) => {
  await agentSays(page, 'mlai', 'Apply? (y/n)\r\n', { enabled: false, agents: { mlai: { watch: true, silence: 0, patterns: '' } } });
  await page.waitForTimeout(4000);
  await expect(page.locator('#tablist .wdot')).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).__mt.count('plugin:window|request_user_attention'))).toBe(0);
});

test('бегущая строка: появляется, пока агент ждёт, и убирается после ответа', async ({ page }) => {
  await agentSays(page, 'mlai', 'Apply? (y/n)\r\n', { tickOn: true, agents: { mlai: { watch: true, silence: 0, patterns: '' } } });
  await expect(page.locator('.agticker')).toContainText('ждёт ответа', { timeout: 10_000 });
  const id = await page.evaluate(() => (window as any).__mt.last('pty_spawn').id);
  await page.evaluate(i => (window as any).__mt.emit(`pty-data-${i}`, '\x1b[2J\x1b[Hdone, continuing\r\n'), id);
  await expect(page.locator('.agticker')).toHaveCount(0, { timeout: 10_000 });
});
