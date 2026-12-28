import { test, expect, Page } from '@playwright/test';
import { openApp } from './mock';

const SECRET = 'gsk_SECRETSECRETSECRET1234';
const acc = (id: string, prov = 'groq', extra: object = {}) => ({ id, prov, label: 'Акк ' + id, model: 'whisper-large-v3', base: '', on: true, ...extra });
const seedStt = (accs: object[], extra: object = {}) => JSON.stringify({ accs, strategy: 'fallback', lang: 'ru', primary: 'ru', vocab: '', repl: '', fillers: true, trail: false, dev: '', hk: 'Ctrl+Alt+D', hkLang: 'Ctrl+Alt+L', hkMode: 'toggle', focusStart: false, m1: true, ...extra });

async function openStt(page: Page, accs: object[], extra: object = {}) {
  await page.addInitScript(s => localStorage.setItem('miniterm.stt.v1', s), seedStt(accs, extra));
  const errors = await openApp(page, { ui: { webgl: false } });
  await page.evaluate(() => (window as any).__mt.override('db_cred_has', () => true));
  return errors;
}
const calls = (page: Page, cmd: string) => page.evaluate(c => (window as any).__mt.calls.filter((x: any) => x.cmd === c).map((x: any) => x.args), cmd);
const dictate = async (page: Page, ms = 1500) => { await page.keyboard.press('Control+Alt+D'); await page.waitForTimeout(ms); await page.keyboard.press('Control+Alt+D'); };

test('диктовка: без аккаунтов Ctrl+Alt+D показывает предупреждение и ничего не записывает', async ({ page }) => {
  await openApp(page, { ui: { webgl: false } });
  await page.keyboard.press('Control+Alt+D');
  await expect(page.locator('body')).toContainText('Не добавлен ни один аккаунт');
});

test('диктовка: запись → stt_post → распознанный текст вставляется в терминал; ключ в страницу не попадает', async ({ page }) => {
  await openStt(page, [acc('g1')]);
  await page.evaluate(() => (window as any).__mt.override('stt_post', () => [200, JSON.stringify({ text: 'привет мир', language: 'russian' })]));
  await dictate(page);
  await expect.poll(async () => (await calls(page, 'stt_post')).length, { timeout: 15_000 }).toBe(1);
  await expect.poll(() => page.evaluate(() => (window as any).__mt.calls.some((c: any) => c.cmd === 'pty_write' && c.args.data === 'привет мир')), { timeout: 10_000 }).toBe(true);
  const req = (await calls(page, 'stt_post'))[0].req;
  expect(JSON.stringify(req.headers)).toContain('{{cred:stt-g1}}');     // ссылка на ключ; значение подставит Rust
  expect(req.url).toContain('api.groq.com');
  expect(req.audio_b64.length).toBeGreaterThan(1000);
  expect(await calls(page, 'db_cred_get')).toHaveLength(0);
});

test('диктовка: если первый аккаунт отвечает ошибкой, берётся следующий', async ({ page }) => {
  await openStt(page, [acc('g1'), acc('o1', 'openai', { model: 'whisper-1' })]);
  await page.evaluate(() => (window as any).__mt.override('stt_post', (a: any) => a.req.url.includes('groq') ? [500, 'boom'] : [200, JSON.stringify({ text: 'со второго', language: 'ru' })]));
  await dictate(page);
  await expect.poll(() => page.evaluate(() => (window as any).__mt.calls.some((c: any) => c.cmd === 'pty_write' && c.args.data === 'со второго')), { timeout: 20_000 }).toBe(true);
  expect((await calls(page, 'stt_post')).length).toBe(2);
});

test('диктовка: все аккаунты упали — ошибка показывается, текст не вставляется', async ({ page }) => {
  await openStt(page, [acc('g1')]);
  await page.evaluate(() => (window as any).__mt.override('stt_post', () => [401, 'bad key']));
  await dictate(page);
  await expect(page.locator('body')).toContainText('HTTP 401', { timeout: 15_000 });
  expect(await page.evaluate(() => (window as any).__mt.calls.some((c: any) => c.cmd === 'pty_write'))).toBe(false);
});

test('диктовка: Esc во время записи отменяет её — на распознавание ничего не уходит', async ({ page }) => {
  await openStt(page, [acc('g1')]);
  await page.keyboard.press('Control+Alt+D');
  await page.waitForTimeout(800);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1500);
  expect(await calls(page, 'stt_post')).toHaveLength(0);
});

test('диктовка: аккаунт без ключа пропускается (не отправляется)', async ({ page }) => {
  await openStt(page, [acc('g1')]);
  await page.evaluate(() => (window as any).__mt.override('db_cred_has', () => false));
  await dictate(page);
  await expect(page.locator('body')).toContainText('Нет аккаунта с ключом', { timeout: 15_000 });
  expect(await calls(page, 'stt_post')).toHaveLength(0);
});

test('диктовка: замены и «слова-паразиты» применяются к тексту', async ({ page }) => {
  await openStt(page, [acc('g1')], { repl: 'мир => вселенная', fillers: true });
  await page.evaluate(() => (window as any).__mt.override('stt_post', () => [200, JSON.stringify({ text: 'ну привет мир', language: 'ru' })]));
  await dictate(page);
  await expect.poll(() => page.evaluate(() => (window as any).__mt.calls.find((c: any) => c.cmd === 'pty_write')?.args.data), { timeout: 15_000 }).toMatch(/привет вселенная/);
});

test('настройки диктовки: сохранённые аккаунты показаны; ввод ключа сохраняет его по ссылке и сбрасывает привязку хоста', async ({ page }) => {
  const errors = await openStt(page, [acc('g1')]);
  await page.locator('#btnSet').click();
  await page.locator('.mtab[data-tab="stt"]').click();
  await expect(page.locator('#pane-stt')).toContainText('Groq');
  const key = page.locator('#pane-stt input[type=password]').first();
  await key.fill(SECRET);
  await key.press('Tab');
  await expect.poll(async () => (await calls(page, 'db_cred_set')).length).toBe(1);
  const set = (await calls(page, 'db_cred_set'))[0];
  expect(set.id).toBe('stt-g1'); expect(set.secret).toBe(SECRET);
  expect((await calls(page, 'key_unbind')).map((a: any) => a.id)).toContain('stt-g1');
  expect(await page.evaluate(() => localStorage.getItem('miniterm.stt.v1'))).not.toContain(SECRET);   // в настройках значения ключа нет
  expect(errors).toEqual([]);
});

test('диктовка: долгое распознавание отменяется Esc, поздний ответ не вставляется', async ({ page }) => {
  await openStt(page, [acc('g1')]);
  await page.evaluate(() => (window as any).__mt.override('stt_post', () => new Promise(r => setTimeout(() => r([200, JSON.stringify({ text: 'поздно', language: 'ru' })]), 6000))));
  await dictate(page);
  await expect(page.locator('#btnStt')).toContainText('… 3', { timeout: 8000 });
  await page.keyboard.press('Escape');
  await expect(page.locator('body')).toContainText('Распознавание отменено');
  await page.waitForTimeout(3500);
  expect(await page.evaluate(() => (window as any).__mt.calls.some((c: any) => c.cmd === 'pty_write' && c.args.data === 'поздно'))).toBe(false);
});

test('диктовка: долгое нажатие на кнопку останавливает запись (кнопка не перерисовывается под курсором)', async ({ page }) => {
  await openStt(page, [acc('g1')]);
  await page.evaluate(() => (window as any).__mt.override('stt_post', () => [200, JSON.stringify({ text: 'ок', language: 'ru' })]));
  await page.locator('#btnStt').click();
  await expect(page.locator('#btnStt')).toHaveClass(/on/);
  await page.locator('#btnStt svg').hover();
  await page.mouse.down();
  await page.waitForTimeout(1200);
  await page.mouse.up();
  await expect.poll(async () => (await calls(page, 'stt_post')).length, { timeout: 10_000 }).toBe(1);
});

test('локальное распознавание: установка добавляет аккаунт первым, диктовка идёт на 127.0.0.1, удаление убирает его', async ({ page }) => {
  const errors = await openStt(page, [acc('g1')]);
  await page.evaluate(() => {
    const mt = (window as any).__mt; let on = false;
    mt.override('local_stt_status', () => on);
    mt.override('local_stt_install', () => { on = true; return null; });
    mt.override('local_stt_remove', () => { on = false; return null; });
    mt.override('local_stt_url', () => ['http://127.0.0.1:5555/v1', 'tok']);
    mt.override('stt_post', () => [200, JSON.stringify({ text: 'локально', language: 'ru' })]);
  });
  const settings = async () => { await page.locator('#btnSet').click(); await page.locator('.mtab[data-tab="stt"]').click(); };
  await settings();
  await page.locator('#sttLocal button').click();
  await expect(page.locator('#sttLocal button')).toHaveText('Удалить');
  const provs = () => page.evaluate(() => JSON.parse(localStorage.getItem('miniterm.stt.v1')!).accs.map((a: any) => a.prov));
  expect(await provs()).toEqual(['local', 'groq']);
  await page.keyboard.press('Escape');
  await dictate(page);
  await expect.poll(async () => (await calls(page, 'stt_post')).length, { timeout: 15_000 }).toBe(1);
  const req = (await calls(page, 'stt_post'))[0].req;
  expect(req.url).toBe('http://127.0.0.1:5555/v1/audio/transcriptions');
  expect(req.headers).toEqual([['Authorization', 'Bearer tok']]);
  await settings();
  await page.locator('#sttLocal button').click();
  await expect(page.locator('#sttLocal button')).toHaveText('Установить');
  expect(await provs()).toEqual(['groq']);
  expect(errors).toEqual([]);
});
