import { test, expect, Page } from '@playwright/test';
import { openApp } from './mock';

const ui = { webgl: false };
const uiStore = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('miniterm.ui.v1') || '{}'));
const openSettings = async (page: Page, tab: string) => { if (await page.locator('#settings').isHidden()) await page.locator('#btnSet').click(); await page.locator(`.mtab[data-tab="${tab}"]`).click(); };

// ---------- настройки ----------
test('настройки: размер шрифта +/− меняет значение и сохраняется', async ({ page }) => {
  await openApp(page, { ui });
  await openSettings(page, 'term');
  const v0 = Number(await page.locator('#fsVal').textContent());
  await page.locator('#fsPlus').click();
  await expect(page.locator('#fsVal')).toHaveText(String(v0 + 1));
  await page.locator('#fsMinus').click(); await page.locator('#fsMinus').click();
  await expect(page.locator('#fsVal')).toHaveText(String(v0 - 1));
  expect((await uiStore(page)).fontSize).toBe(v0 - 1);
});

test('настройки: scrollback, WebGL, «возобновлять агентов» сохраняются в настройках', async ({ page }) => {
  await openApp(page, { ui });
  await openSettings(page, 'term');
  await page.locator('#scrollSel').selectOption({ index: 1 });
  const sb = Number(await page.locator('#scrollSel').inputValue());
  await page.locator('#glOn').check(); await page.locator('#glOn').uncheck();
  await openSettings(page, 'tabs');
  await page.locator('#resumeSel').selectOption('auto');
  const s = await uiStore(page);
  expect(s.scrollback).toBe(sb);
  expect(s.webgl).toBe(false);
  expect(s.resumeMode).toBe('auto');
});

test('настройки: режим отладки запоминает время включения и выключается переключателем', async ({ page }) => {
  await openApp(page, { ui });
  await openSettings(page, 'system');
  await page.locator('#dbgOn').check();
  const s = await uiStore(page);
  expect(s.debug).toBe(true); expect(s.debugAt).toBeGreaterThan(0);
  await page.locator('#dbgOn').uncheck();
  expect((await uiStore(page)).debugAt).toBe(0);
});

test('настройки: отладка, включённая больше суток назад, выключается при старте', async ({ page }) => {
  await openApp(page, { ui: { webgl: false, debug: true, debugAt: Date.now() - 25 * 3600_000 } });
  expect((await uiStore(page)).debug).toBe(false);
});

test('настройки: выбор языка записывается в локальное хранилище', async ({ page }) => {
  await openApp(page, { ui });
  await openSettings(page, 'appearance');
  await page.locator('#langSel').selectOption('en');
  expect(await page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => /lang/i.test(k))))).toContain('en');
});

test('настройки: поиск по настройкам оставляет подходящие пункты, пустой результат показывает «Ничего не найдено»', async ({ page }) => {
  await openApp(page, { ui });
  await page.locator('#btnSet').click();
  await page.locator('#setQ').fill('qqqqzzzz');
  await expect(page.locator('#setNone')).toBeVisible();
  await page.locator('#setQ').fill('');
  await expect(page.locator('#setNone')).toBeHidden();
});

test('настройки закрываются крестиком', async ({ page }) => {
  await openApp(page, { ui });
  await page.locator('#btnSet').click();
  await expect(page.locator('#settings')).toBeVisible();
  await page.locator('#setClose').click();
  await expect(page.locator('#settings')).toBeHidden();
});

test('настройки «Агенты»: переключатель наблюдения меняет состояние и пишется в настройки наблюдения', async ({ page }) => {
  const errors = await openApp(page, { ui });
  await openSettings(page, 'agents');
  const pane = page.locator('#pane-agents');
  await expect(pane.locator('input[type=checkbox]').first()).toBeVisible();
  const first = pane.locator('input[type=checkbox]').first();
  const was = await first.isChecked();
  await first.setChecked(!was);
  expect(await first.isChecked()).toBe(!was);
  expect(await page.evaluate(() => localStorage.getItem('miniterm.watch.v1'))).toBeTruthy();
  expect(errors).toEqual([]);
});

// ---------- история команд ----------
const HIST = [{ cmd: 'git status', t: null, d: null }, { cmd: 'npm run build', t: null, d: null }, { cmd: 'docker ps', t: null, d: null }];

test('история: Ctrl+R показывает команды, поиск фильтрует, Enter вставляет в терминал', async ({ page }) => {
  await openApp(page, { ui });
  await page.evaluate(h => (window as any).__mt.override('read_history', () => h), HIST);
  await page.keyboard.press('Control+R');
  await expect(page.locator('#histlist .hi')).toHaveCount(3);
  await page.locator('#histq').fill('docker');
  await expect(page.locator('#histlist .hi')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(page.locator('#hist')).toBeHidden();
  expect(await page.evaluate(() => (window as any).__mt.last('pty_write').data)).toBe('docker ps');
});

test('история: Esc закрывает окно, стрелки двигают выбор', async ({ page }) => {
  await openApp(page, { ui });
  await page.evaluate(h => (window as any).__mt.override('read_history', () => h), HIST);
  await page.keyboard.press('Control+R');
  await expect(page.locator('#histlist .hi')).toHaveCount(3);
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#histlist .hi').nth(1)).toHaveClass(/sel/);
  await page.keyboard.press('Escape');
  await expect(page.locator('#hist')).toBeHidden();
});

// ---------- обновление ----------
test('обновление: если версия новее, в шапке появляется кнопка с номером', async ({ page }) => {
  await page.addInitScript(() => {});
  await openApp(page, { ui });
  await page.evaluate(() => (window as any).__mt.override('check_update', () => ({ current: '0.7.1', latest: '9.9.9', newer: true, notes: 'заметки', asset_url: 'https://github.com/x/y/releases/download/v9/miniterm.exe', page: '' })));
  await openSettings(page, 'system');
  await page.locator('#updCheck').click();
  await expect(page.locator('#btnUpd')).toBeVisible();
  await expect(page.locator('#btnUpd')).toContainText('9.9.9');
  await expect(page.locator('.cdlg')).toBeVisible();            // предложение обновиться
  await page.locator('.cdlg .btn', { hasText: 'Отмена' }).click();
  expect(await page.evaluate(() => (window as any).__mt.count('apply_update'))).toBe(0);
});

test('обновление: версия не новее — «Установлена последняя», кнопки нет; ошибка сети показывается', async ({ page }) => {
  await openApp(page, { ui });
  await page.evaluate(() => (window as any).__mt.override('check_update', () => ({ current: '1.0.0', latest: '1.0.0', newer: false, notes: '', asset_url: '', page: '' })));
  await openSettings(page, 'system');
  await page.locator('#updCheck').click();
  await expect(page.locator('#updStatus')).toContainText('последняя');
  await expect(page.locator('#btnUpd')).toBeHidden();
  await page.evaluate(() => (window as any).__mt.override('check_update', () => { throw 'нет связи с GitHub'; }));
  await page.locator('#updCheck').click();
  await expect(page.locator('#updStatus')).toContainText('нет связи');
});

// ---------- панель инструментов и плагины ----------
test('инструменты: Ctrl+Shift+J открывает панель со встроенными плагинами; JSON-плагин разбирает текст', async ({ page }) => {
  const errors = await openApp(page, { ui });
  await page.keyboard.press('Control+Shift+J');
  await expect(page.locator('#tools')).toBeVisible();
  for (const id of ['json', 'http', 'db']) await expect(page.locator(`.ttab[data-id="${id}"]`)).toHaveCount(1);
  await page.locator('.ttab[data-id="json"]').click();
  await page.locator('#tools textarea').first().fill('{"привет": [1, 2, {"x": true}]}');
  await expect(page.locator('#tools .jk').first()).toContainText('привет', { timeout: 5000 });
  expect(errors).toEqual([]);
});

test('инструменты: HTTP- и DB-плагины открываются без ошибок', async ({ page }) => {
  const errors = await openApp(page, { ui });
  await page.keyboard.press('Control+Shift+J');
  await page.locator('.ttab[data-id="http"]').click();
  await expect(page.locator('#tools .tpane:visible')).not.toBeEmpty();
  await page.locator('.ttab[data-id="db"]').click();
  await expect(page.locator('#tools .tpane:visible')).not.toBeEmpty();
  expect(errors).toEqual([]);
});

const PLUGIN = `export default { id: 'e2e-hello', title: 'E2E', icon: 'star', mount(root, api) { root.textContent = 'привет из плагина ' + typeof api.invoke; } };`;

test('внешний плагин из папки plugins загружается, вкладка появляется, mount рисует содержимое', async ({ page }) => {
  const errors = await openApp(page, { ui });
  await page.evaluate(src => (window as any).__mt.override('plugins_read', () => [['e2e-hello.js', src]]), PLUGIN);
  await page.keyboard.press('Control+Shift+J');
  await page.locator('#tReload').click();
  await expect(page.locator('.ttab[data-id="e2e-hello"]')).toHaveCount(1, { timeout: 8000 });
  await page.locator('.ttab[data-id="e2e-hello"]').click();
  await expect(page.locator('#tools')).toContainText('привет из плагина function');
  expect(errors).toEqual([]);
});

test('сломанный внешний плагин пропускается, остальные работают', async ({ page }) => {
  await openApp(page, { ui });
  await page.evaluate(src => (window as any).__mt.override('plugins_read', () => [['bad.js', 'export default {{{ syntax'], ['e2e-hello.js', src]]), PLUGIN);
  await page.keyboard.press('Control+Shift+J');
  await page.locator('#tReload').click();
  await expect(page.locator('.ttab[data-id="e2e-hello"]')).toHaveCount(1, { timeout: 8000 });
  await expect(page.locator('.ttab[data-id="json"]')).toHaveCount(1);
});

// ---------- проводник ----------
test('проводник: Ctrl+Shift+B открывает панель, список папки из list_dir показывается', async ({ page }) => {
  const errors = await openApp(page, { ui, layout: { activeTab: 0, tabs: [{ root: { t: 'leaf', cwd: 'C:\\e2e' }, active: 0 }] } });
  await page.evaluate(() => (window as any).__mt.override('list_dir', () => [{ name: 'src', dir: true }, { name: 'docs', dir: true }, { name: 'readme.md', dir: false }]));
  await page.keyboard.press('Control+Shift+B');
  await expect(page.locator('#files')).toBeVisible();
  await page.locator('#fRef').click();
  await expect(page.locator('#ftree')).toContainText('readme.md', { timeout: 8000 });
  await expect(page.locator('#ftree')).toContainText('src');
  await page.keyboard.press('Control+Shift+B');
  await expect(page.locator('#files')).toBeHidden();
  expect(errors).toEqual([]);
});

test('проводник: ошибка list_dir не ломает окно', async ({ page }) => {
  const errors = await openApp(page, { ui, layout: { activeTab: 0, tabs: [{ root: { t: 'leaf', cwd: 'C:\\e2e' }, active: 0 }] } });
  await page.evaluate(() => (window as any).__mt.override('list_dir', () => { throw 'нет доступа'; }));
  await page.keyboard.press('Control+Shift+B');
  await page.locator('#fRef').click();
  await expect(page.locator('#files')).toBeVisible();
  expect(errors).toEqual([]);
});

test('история команд: бейдж Esc кликабелен и закрывает окно мышью', async ({ page }) => {
  await openApp(page, { ui: { webgl: false } });
  await page.locator('#btnHist').click();
  await expect(page.locator('#hist')).toBeVisible();
  await page.locator('#histX').click();
  await expect(page.locator('#hist')).toBeHidden();
});

test('настройки: экспорт берёт только настройки; импорт применяется после перезапуска, чужой файл отклоняется', async ({ page }) => {
  const errors = await openApp(page, { ui: { webgl: false } });
  await page.evaluate(() => (window as any).__mt.override('write_downloads', (a: any) => 'C:\\Downloads\\' + a.name));
  await page.locator('#btnSet').click();
  const pick = (body: string) => page.setInputFiles('#xsFile', { name: 's.json', mimeType: 'application/json', buffer: Buffer.from(body) });
  await page.locator('.mtab[data-tab="system"]').click();
  await page.locator('#xsExport').click();
  await expect(page.locator('#xsMsg')).toContainText('miniterm-settings.json');
  const file = JSON.parse(await page.evaluate(() => (window as any).__mt.last('write_downloads').text));
  expect(Object.keys(file.data)).toContain('miniterm.ui.v1');
  expect(Object.keys(file.data)).not.toContain('miniterm.layout.v1');

  await pick('{"miniterm":"tabs"}');
  const ok = page.locator('.cdlg button', { hasText: 'OK' });
  await expect(page.locator('.cdlg')).toContainText('Это список вкладок');
  await ok.click();
  await pick('не json');
  await expect(page.locator('.cdlg')).toContainText('не файл настроек');
  await ok.click();

  await pick(JSON.stringify({ miniterm: 'settings', v: 1, data: { 'miniterm.phrases.v1': [{ text: 'из файла', send: false }], 'miniterm.layout.v1': { bad: 1 } } }));
  await expect(page.locator('.cdlg')).toContainText('ещё не применены');
  await expect(page.locator('.cdlg button')).toHaveCount(1);
  await ok.click();
  const read = () => page.evaluate(() => [localStorage.getItem('miniterm.phrases.v1') || '', localStorage.getItem('miniterm.layout.v1') || '']);
  expect((await read())[0]).not.toContain('из файла');
  await page.reload();
  await page.waitForSelector('.xterm');
  const [phrases, layout] = await read();
  expect(phrases).toContain('из файла');
  expect(layout).not.toContain('bad');
  expect(errors).toEqual([]);
});

test('обновление: кнопка в шапке берёт самый новый релиз, а не найденный раньше, и показывает загрузку', async ({ page }) => {
  await openApp(page, { ui });
  await page.evaluate(() => (window as any).__mt.override('check_update', () => ({ current: '0.7.1', latest: '9.9.9', newer: true, notes: '', asset_url: 'https://github.com/x/y/releases/download/v9.9.9/miniterm.exe', page: '' })));
  await openSettings(page, 'system');
  await page.locator('#updCheck').click();
  await page.locator('.cdlg .btn', { hasText: 'Отмена' }).click();
  await page.keyboard.press('Escape');
  await page.evaluate(() => (window as any).__mt.override('check_update', () => ({ current: '0.7.1', latest: '9.9.10', newer: true, notes: '', asset_url: 'https://github.com/x/y/releases/download/v9.9.10/miniterm.exe', page: '' })));
  await page.evaluate(() => (window as any).__mt.override('apply_update', () => new Promise(() => {})));
  await page.locator('#btnUpd').click();
  await expect(page.locator('.cdlg')).toContainText('9.9.10');
  await page.locator('.cdlg .btn', { hasText: 'Обновить и перезапустить' }).click();
  await expect(page.locator('#btnUpd')).toBeDisabled();
  await expect(page.locator('#btnUpd')).toContainText('Скачиваю');
});
