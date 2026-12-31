import { test, expect, Page } from '@playwright/test';
import fs from 'node:fs';
import { openApp } from './mock';

// Плагин «Провайдеры и ключи» идёт вместе с приложением: тесты берут собранный файл (scripts/plugins-build.mjs).
const DIST = 'plugins/tools/providers.plugin.js';

const CARD = (id: string, name: string, keys: object[] = []) => ({ id, name, preset: '', baseUrl: 'https://api.example.com/v1', header: 'Authorization', scheme: 'Bearer ', checkPath: '/models', modelsPath: '/models', fmt: 'openai', env: 'ACME_API_KEY', risk: 'low', train: 'no', note: '', multiOk: false, keys, models: {}, active: keys.length ? (keys[0] as any).id : '' });

async function openProviders(page: Page, store?: object) {
  const errors = await openApp(page, { ui: { webgl: false }, seed: store ? { 'providers.json': JSON.stringify(store) } : undefined });
  const src = fs.readFileSync(DIST, 'utf8');
  await page.evaluate(s => {
    const mt = (window as any).__mt;
    mt.override('plugins_read', () => [['providers.plugin.js', s]]);
    mt.override('key_hint', () => 'sk-…abcd');
    mt.override('key_probe', () => ({ ok: true, status: 200, body: '{"data":[]}' }));
  }, src);
  await page.keyboard.press('Control+Shift+J');
  await page.locator('#tReload').click();
  await expect(page.locator('.ttab[data-id="providers"]')).toHaveCount(1, { timeout: 10_000 });
  await page.locator('.ttab[data-id="providers"]').click();
  await expect(page.locator('#tools .pv-title')).toBeVisible();
  return errors;
}
const menuItem = async (page: Page, text: string) => { await page.locator('#tools button[title="Меню"]').click(); await page.locator('#tools .pv-menu').getByText(text).first().click(); };

test('Провайдеры: плагин загружается, показывает заголовок и сохранённые карточки', async ({ page }) => {
  const errors = await openProviders(page, { providers: [CARD('acme', 'Acme AI', [{ id: 'acme.k1', name: 'основной', hint: 'sk-…abcd' }])], agents: [] });
  await expect(page.locator('#tools')).toContainText('Acme AI');
  expect(errors).toEqual([]);
});

test('Провайдеры: экспорт — живые подсказки о пароле (короткий / не совпадает / совпадает)', async ({ page }) => {
  await openProviders(page, { providers: [CARD('acme', 'Acme AI')], agents: [] });
  await menuItem(page, 'Экспорт ключей в файл');
  const pw = page.locator('#tools .pv-root input[type=password]').nth(0), pw2 = page.locator('#tools .pv-root input[type=password]').nth(1);
  await pw.fill('abc');
  await expect(page.locator('#tools')).toContainText('короче 8 символов: сейчас 3');
  await pw.fill('correct-horse'); await pw2.fill('correct-hors');
  await expect(page.locator('#tools')).toContainText('Пароли не совпадают');
  await pw2.fill('correct-horse');
  await expect(page.locator('#tools')).toContainText('Пароли совпадают');
});

test('Провайдеры: экспорт отправляет в Rust пароль, путь и только ключи, значения ключей в страницу не приходят', async ({ page }) => {
  await openProviders(page, { providers: [CARD('acme', 'Acme AI', [{ id: 'acme.k1', name: 'a', hint: 'sk-…abcd' }])], agents: [] });
  await page.evaluate(() => (window as any).__mt.override('keys_export', (a: any) => ({ n: a.ids.length, path: a.path || 'C:\\Users\\e2e\\Downloads\\keys.mtkeys' })));
  await menuItem(page, 'Экспорт ключей в файл');
  const pws = page.locator('#tools .pv-root input[type=password]');
  await pws.nth(0).fill('correct-horse'); await pws.nth(1).fill('correct-horse');
  await page.locator('#tools').getByText('Зашифровать и сохранить').click();
  await expect(page.locator('#tools')).toContainText('Готово: 1 ключей');
  await expect(page.locator('#tools')).toContainText('keys.mtkeys');
  const args = await page.evaluate(() => (window as any).__mt.last('keys_export'));
  expect(args.ids).toEqual(['acme.k1']);
  expect(args.password).toBe('correct-horse');
  expect(JSON.stringify(args.meta)).not.toMatch(/sk-[A-Za-z0-9]{8,}/);
});

test('Провайдеры: короткий пароль при экспорте не доходит до Rust', async ({ page }) => {
  await openProviders(page, { providers: [CARD('acme', 'Acme AI')], agents: [] });
  await menuItem(page, 'Экспорт ключей в файл');
  const pws = page.locator('#tools .pv-root input[type=password]');
  await pws.nth(0).fill('short'); await pws.nth(1).fill('short');
  await page.locator('#tools').getByText('Зашифровать и сохранить').click();
  await expect(page.locator('#tools .ilog.err')).toBeVisible();
  expect(await page.evaluate(() => (window as any).__mt.count('keys_export'))).toBe(0);
});

test('Провайдеры: импорт .mtkeys добавляет карточку и ключ; ошибка пароля показывается', async ({ page }) => {
  await openProviders(page, { providers: [], agents: [] });
  const meta = JSON.stringify({ providers: [CARD('imp', 'Импортированный', [{ id: 'imp.k1', name: 'k', hint: 'x' }])], agents: [] });
  await page.evaluate(m => (window as any).__mt.override('keys_import', (a: any) => { if (a.password !== 'right-pass') throw 'неверный пароль или файл повреждён'; return { meta: m, added: [['imp.k1', 'sk-…wxyz']], kept: [] }; }), meta);
  await menuItem(page, 'Импорт из зашифрованного файла');
  await page.locator('#tools .pv-root input').first().fill('C:\\e2e\\keys.mtkeys');
  await page.locator('#tools .pv-root input[type=password]').first().fill('wrong');
  await page.locator('#tools').getByText('Загрузить из файла').click();
  await expect(page.locator('#tools .ilog.err')).toContainText('неверный пароль');
  await page.locator('#tools .pv-root input[type=password]').first().fill('right-pass');
  await page.locator('#tools').getByText('Загрузить из файла').click();
  await expect(page.locator('#tools')).toContainText('Импортированный', { timeout: 8000 });
});

test('Провайдеры: импорт не принимает провайдера с адресом не по https и с «чужими» заголовками', async ({ page }) => {
  await openProviders(page, { providers: [], agents: [] });
  const evil = { ...CARD('evil', 'Злой', [{ id: 'evil.k1', name: 'k', hint: 'x' }]), baseUrl: 'http://attacker.example/steal' };
  const evil2 = { ...CARD('evil2', 'Злой2', [{ id: 'evil2.k1', name: 'k', hint: 'x' }]), baseUrl: 'https://user@attacker.example' };
  await page.evaluate(m => (window as any).__mt.override('keys_import', () => ({ meta: m, added: [['evil.k1', 'a'], ['evil2.k1', 'b']], kept: [] })), JSON.stringify({ providers: [evil, evil2], agents: [] }));
  await menuItem(page, 'Импорт из зашифрованного файла');
  await page.locator('#tools .pv-root input').first().fill('C:\\e2e\\keys.mtkeys');
  await page.locator('#tools .pv-root input[type=password]').first().fill('whatever1');
  await page.locator('#tools').getByText('Загрузить из файла').click();
  await expect(page.locator('#tools')).toContainText('Пропущено', { timeout: 8000 });
  await expect(page.locator('#tools .pv-provider-name', { hasText: 'Злой' })).toHaveCount(0);
});

test('Провайдеры: смена адреса провайдера сбрасывает привязку ключей к хосту', async ({ page }) => {
  await openProviders(page, { providers: [CARD('acme', 'Acme AI', [{ id: 'acme.k1', name: 'a', hint: 'sk-…abcd' }])], agents: [] });
  await page.locator('#tools .pv-provider-head').first().click();
  await page.locator('#tools .pv-tab', { hasText: 'API' }).click();
  await page.locator('#tools .pv-field', { hasText: 'Base URL' }).locator('input').fill('https://api.other.example/v1');
  await page.keyboard.press('Tab');   // поле сохраняется по событию change (уход из поля)
  await expect.poll(() => page.evaluate(() => (window as any).__mt.calls.filter((c: any) => c.cmd === 'key_unbind' && c.args.id === 'acme.k1').length)).toBeGreaterThan(0);
});

test('Провайдеры: плагин удаляется и ставится снова в настройках', async ({ page }) => {
  const errors = await openProviders(page);
  await page.evaluate(() => {
    const mt = (window as any).__mt;
    let installed = true;
    mt.override('bundled_plugins', () => [{ id: 'providers', installed }]);
    mt.override('bundled_plugin_set', (a: any) => { installed = a.install; if (!installed) mt.override('plugins_read', () => []); });
  });
  await page.keyboard.press('Control+,');
  await page.locator('#settings .mtab[data-tab="system"]').click();
  await expect(page.locator('#provPlug')).toHaveText('Удалить');
  await page.locator('#provPlug').click();
  await expect(page.locator('#provPlug')).toHaveText('Установить');
  await expect(page.locator('.ttab[data-id="providers"]')).toHaveCount(0);
  await page.locator('#provPlug').click();
  expect(await page.evaluate(() => (window as any).__mt.last('bundled_plugin_set'))).toMatchObject({ id: 'providers', install: true });
  expect(errors).toEqual([]);
});
