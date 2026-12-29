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

// настоящие диалоги Claude Code: красная точка есть и без галки наблюдения (галка включает только оповещения)
for (const [name, text] of [
  ['команда', 'Do you want to proceed?\r\n 1. Yes\r\n 2. No\r\nEsc to cancel'],
  ['новый файл', 'Do you want to create notes.md?\r\n 1. Yes\r\n 2. No'],
  ['одобрить план', 'Would you like to proceed?\r\n 1. Yes\r\n 2. No, keep planning'],
  ['выбор из вариантов', ' 1. Red\r\n 2. Green\r\nEnter to select · ↑/↓ to navigate · Esc to cancel'],
  ['доверие к папке', 'Is this a project you created or one you trust?\r\n 1. Yes, I trust this folder\r\n 2. No, exit\r\nEnter to confirm · Esc to cancel'],
  ['лимит', 'What do you want to do?\r\n 1. Stop and wait\r\n 2. Upgrade'],
] as const) {
  test(`claude, диалог «${name}» даёт красную точку`, async ({ page }) => {
    await agentSays(page, 'claude', `working\r\n${text}\r\n`);
    await expect(page.locator('#tablist .wdot.ask')).toHaveCount(1, { timeout: 10_000 });
  });
}

test('агент mlai: обычный вывод без вопроса ожидания не вызывает', async ({ page }) => {
  await agentSays(page, 'mlai', 'compiling...\r\nall good\r\n');
  await page.waitForTimeout(3500);
  await expect(page.locator('#tablist .wdot.ask')).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).__mt.count('plugin:window|request_user_attention'))).toBe(0);
});

const claudeOff = { claudeSeeded: true, agents: { mlai: { watch: true }, claude: { watch: false } } };

test('настройки, сохранённые раньше: галка claude включается один раз сама', async ({ page }) => {
  await agentSays(page, 'claude', 'Apply? (y/n)\r\n', { agents: { mlai: { watch: true }, claude: { watch: false } } });
  await expect.poll(() => page.evaluate(() => (window as any).__mt.count('plugin:window|request_user_attention')), { timeout: 10_000 }).toBeGreaterThan(0);
});

test('агент не из списка наблюдения (галка claude снята): вопрос не вызывает оповещения', async ({ page }) => {
  await agentSays(page, 'claude', 'Apply? (y/n)\r\n', claudeOff);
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

test.skip('диагностика агентов: показывает строки экрана, найденный вопрос и причину оповещения', async ({ page }) => {
  const errors = await diagOpen(page, 'mlai', 'thinking\r\nWaiting for your approval\r\n[y]es [n]o [a]lways\r\n');
  const d = page.locator('#tab-agents');
  await expect(d).toContainText('Диагностика (временная)');
  await expect(d).toContainText('Waiting for your approval', { timeout: 8000 });
  await expect(d).toContainText('Сработавшая строка');
  await expect(d).toContainText(/Вопрос найден: оповещение отправлено|ждём 2 секунды/, { timeout: 10_000 });
  expect(errors).toEqual([]);
});

test.skip('диагностика агентов: вопрос не распознан — причина названа, «+ шаблон» добавляет строку и после этого вопрос находится', async ({ page }) => {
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

test.skip('диагностика агентов: вкладка без агента — «Не агент», кнопки «+ шаблон» нет', async ({ page }) => {
  await openApp(page, { ui: { webgl: false } });
  await page.locator('#btnSet').click();
  await page.locator('.mtab[data-tab="agents"]').click();
  await expect(page.locator('#tab-agents')).toContainText('Не агент');
  await expect(page.locator('#tab-agents').getByRole('button', { name: '+ шаблон' })).toHaveCount(0);
});

test.skip('диагностика агентов: агент не включён в наблюдение — причина названа (галка claude снята)', async ({ page }) => {
  await page.addInitScript((w: unknown) => localStorage.setItem('miniterm.watch.v1', JSON.stringify(w)), claudeOff);
  await diagOpen(page, 'claude', 'Apply? (y/n)\r\n');
  await expect(page.locator('#tab-agents')).toContainText('не включён в наблюдение', { timeout: 8000 });
});

test.skip('диагностика: «+ шаблон» можно отменить, строки из одних линий не показываются', async ({ page }) => {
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

test('копирование из программы (OSC 52) попадает в буфер обмена, запрос чтения остаётся без ответа', async ({ page }) => {
  await openApp(page);
  const id = await page.evaluate(() => (window as any).__mt.last('pty_spawn').id);
  const data = Buffer.from('привет, буфер', 'utf8').toString('base64');
  await page.evaluate(([i, d]: [number, string]) => (window as any).__mt.emit(`pty-data-${i}`, `\x1b]52;c;${d}\x07\x1b]52;c;?\x07`), [id, data] as [number, string]);
  await expect.poll(() => page.evaluate(() => (window as any).__mt.calls.filter((c: any) => c.cmd === 'clip_write').map((c: any) => c.args.text))).toEqual(['привет, буфер']);
});

test('кнопка «В конец»: появляется при прокрутке вверх без нового вывода', async ({ page }) => {
  await openApp(page, { ui: { webgl: false } });
  const id = await page.evaluate(() => (window as any).__mt.last('pty_spawn').id);
  await page.evaluate(i => (window as any).__mt.emit(`pty-data-${i}`, Array.from({ length: 200 }, (_, n) => `line ${n}`).join('\r\n')), id);
  await expect(page.locator('.xterm-rows')).toContainText('line 199');
  await expect(page.locator('.tobottom')).toBeHidden();
  await page.locator('.xterm').hover();
  await page.mouse.wheel(0, -600);
  await expect(page.locator('.tobottom')).toBeVisible();
  await page.locator('.tobottom').click();
  await expect(page.locator('.tobottom')).toBeHidden();
});

test('кнопка «В конец» в полноэкранном чате claude: колесо вверх показывает, нажатие шлёт Ctrl+End', async ({ page }) => {
  await openApp(page, { ui: { webgl: false } });
  const id = await page.evaluate(() => (window as any).__mt.last('pty_spawn').id);
  const out = (t: string) => page.evaluate(([i, d]: [number, string]) => (window as any).__mt.emit(`pty-data-${i}`, d), [id, t] as [number, string]);
  await out('PS C:\\e2e> claude');
  await expect(page.locator('.xterm-rows')).toContainText('claude');
  await page.locator('.xterm').click();
  await page.keyboard.press('Enter');
  await out('\x1b[?1049h\x1b[?1000h\x1b[?1006h\x1b[2J\x1b[Hnewest text');
  await expect(page.locator('.xterm-rows')).toContainText('newest text');
  await page.locator('.xterm').hover();
  await page.mouse.wheel(0, -300);
  await out('\x1b[2J\x1b[Holder text');
  await expect(page.locator('.tobottom')).toBeVisible();
  await page.locator('.tobottom').click();
  await expect(page.locator('.tobottom')).toBeHidden();
  expect(await page.evaluate(() => (window as any).__mt.last('pty_write').data)).toBe('\x1b[1;5F');
  // wheel down that changes nothing means the chat is at its end
  await page.mouse.wheel(0, -300);
  await out('\x1b[2J\x1b[Heven older');
  await expect(page.locator('.tobottom')).toBeVisible();
  await page.waitForTimeout(1700);
  await page.mouse.wheel(0, 300);
  await expect(page.locator('.tobottom')).toBeHidden();
});

test('кнопка «В конец»: если чат сам показывает «Jump to latest ↓», по этой строке и щёлкаем', async ({ page }) => {
  await openApp(page, { ui: { webgl: false } });
  const id = await page.evaluate(() => (window as any).__mt.last('pty_spawn').id);
  const out = (t: string) => page.evaluate(([i, d]: [number, string]) => (window as any).__mt.emit(`pty-data-${i}`, d), [id, t] as [number, string]);
  await out('PS C:\\e2e> opencode');
  await expect(page.locator('.xterm-rows')).toContainText('opencode');
  await page.locator('.xterm').click();
  await page.keyboard.press('Enter');
  await out('\x1b[?1049h\x1b[?1000h\x1b[?1006h\x1b[2J\x1b[Hnewest text');
  await expect(page.locator('.xterm-rows')).toContainText('newest text');
  await page.locator('.xterm').hover();
  await page.mouse.wheel(0, -300);
  await out('\x1b[2J\x1b[Holder text\x1b[5;11HJump to latest \u2193');
  await expect(page.locator('.tobottom')).toBeVisible();
  await page.locator('.tobottom').click();
  expect(await page.evaluate(() => (window as any).__mt.last('pty_write').data)).toBe('\x1b[<0;13;5M\x1b[<0;13;5m');
  // without that line: OpenCode's own key
  await page.mouse.wheel(0, -300);
  await out('\x1b[2J\x1b[Heven older');
  await expect(page.locator('.tobottom')).toBeVisible();
  await page.locator('.tobottom').click();
  expect(await page.evaluate(() => (window as any).__mt.last('pty_write').data)).toBe('\x1b\x07');
});

test('Free Pi без запроса мыши: колесо уходит программе как мышь, а не стрелками по истории ввода', async ({ page }) => {
  await openApp(page, { ui: { webgl: false } });
  const id = await page.evaluate(() => (window as any).__mt.last('pty_spawn').id);
  const out = (t: string) => page.evaluate(([i, d]: [number, string]) => (window as any).__mt.emit(`pty-data-${i}`, d), [id, t] as [number, string]);
  const writes = () => page.evaluate(() => (window as any).__mt.calls.filter((c: any) => c.cmd === 'pty_write').map((c: any) => c.args.data).join(''));
  await out('PS C:\\e2e> npx -y free-pi-cli@latest');
  await expect(page.locator('.xterm-rows')).toContainText('free-pi-cli');
  await page.locator('.xterm').click();
  await page.keyboard.press('Enter');
  await out('\x1b[?1049h\x1b[2J\x1b[Hnewest text');
  await expect(page.locator('.xterm-rows')).toContainText('newest text');
  await page.locator('.xterm').hover();
  const before = (await writes()).length;
  await page.mouse.wheel(0, -100);
  await expect.poll(async () => (await writes()).slice(before)).toMatch(/^(\x1b\[<64;\d+;\d+M){2}$/);
  await out('\x1b[2J\x1b[Holder text');
  await expect(page.locator('.tobottom')).toBeVisible();
  await page.locator('.tobottom').click();
  expect(await page.evaluate(() => (window as any).__mt.last('pty_write').data)).toBe('\x1b[1;5F');
});

test('быстрые фразы: цифра вставляет без Enter, «продолжай» отправляется, список меняется в настройках', async ({ page }) => {
  await openApp(page, { ui: { webgl: false } });
  const writes = () => page.evaluate(() => (window as any).__mt.calls.filter((c: any) => c.cmd === 'pty_write').map((c: any) => c.args.data).join('|'));
  await page.locator('.xterm').click();
  await page.keyboard.press('Control+Shift+Space');
  await expect(page.locator('#phrases .phrase')).toHaveCount(3);
  await page.keyboard.press('Digit2');
  await expect(page.locator('#phrases')).toHaveCount(0);
  await expect.poll(writes).toContain('комит пуш');
  await page.waitForTimeout(400);
  expect(await writes()).not.toContain('\r');
  await page.locator('#btnPhrases').click();
  await page.keyboard.press('Enter');
  await expect.poll(writes).toMatch(/продолжай\|\r$/);
  await page.keyboard.press('Control+Comma');
  await expect(page.locator('#settings')).toBeVisible();
  await page.locator('.mtab[data-tab="term"]').click();
  await page.locator('#phraseBox .padd').click();
  await page.locator('#phraseBox .phrow input[type="text"], #phraseBox .phrow .field').last().fill('покажи diff');
  await page.keyboard.press('Control+Comma');
  await expect(page.locator('#settings')).toBeHidden();
  await page.locator('#btnPhrases').click();
  await expect(page.locator('#phrases .phrase')).toHaveCount(4);
});

test('поиск по справке: остаются подходящие строки, Esc сначала очищает поиск', async ({ page }) => {
  await openApp(page);
  await page.locator('#btnHelp').click();
  await page.locator('#helpQ').fill('Ctrl+Shift+F');
  await expect(page.locator('#help-guide li:visible').first()).toContainText('Ctrl+Shift+F');
  for (const s of await page.locator('#help-guide li:visible').allTextContents()) expect(s).toContain('Ctrl+Shift+F');
  await page.locator('#helpQ').fill('ъъъъ');
  await expect(page.locator('#helpNone')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#help')).toBeVisible();
  await expect(page.locator('#helpQ')).toHaveValue('');
  await expect(page.locator('#help-guide li:visible').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#help')).toBeHidden();
});

test('освобождать графику скрытых вкладок: через 5 с у скрытых нет холстов, при открытии они возвращаются', async ({ page }) => {
  const layout = { activeTab: 0, tabs: [0, 1, 2].map(i => ({ root: { t: 'leaf', cwd: `C:\\e2e\\t${i}` }, active: 0 })) };
  const errors = await openApp(page, { ui: { webgl: true, glSleep: true }, layout });
  const tab = (i: number) => page.locator('#tablist .tab').nth(i);
  for (const i of [1, 2, 0]) { await tab(i).click(); await page.waitForTimeout(300); }
  const canvases = () => page.evaluate(() => { const all = Array.from(document.querySelectorAll('.xterm')); const shown = all.filter(x => (x as HTMLElement).offsetParent); const n = (l: Element[]) => l.reduce((s, x) => s + x.querySelectorAll('canvas').length, 0); return { shown: n(shown), hidden: n(all.filter(x => !shown.includes(x))) }; });
  expect((await canvases()).shown).toBeGreaterThan(0);
  expect((await canvases()).hidden).toBeGreaterThan(0);
  await expect.poll(async () => (await canvases()).hidden, { timeout: 10_000 }).toBe(0);
  expect((await canvases()).shown).toBeGreaterThan(0);
  await tab(1).click();
  await expect.poll(async () => (await canvases()).shown).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
