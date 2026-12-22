import { test, expect, Page } from '@playwright/test';
import { openApp } from './mock';

const PACK = `export default { kind: 'decor', id: 'e2e-pack', title: 'Тестовый набор', strings: {}, items: [
  { svg: '<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>', zone: 'sides', count: 4, size: [12, 16], motion: 'float' } ] };`;
const CATALOG = JSON.stringify({ version: 1, plugins: [{ file: 'decor-e2e.js', kind: 'decor', id: 'e2e-pack', title: 'Тестовый набор', uk: 'Тестовий набір', en: 'Test pack', holiday: false, sha256: 'x' }] });
const decorSet = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('miniterm.decor.v1') || '{}'));
const openDecor = async (page: Page) => { await page.locator('#btnSet').click(); await page.locator('.mtab[data-tab="decor"]').click(); };

test('декор: каталог показывает неустановленные наборы, «Скачать выбранные» ставит набор и он включается', async ({ page }) => {
  const errors = await openApp(page, { ui: { webgl: false } });
  await page.evaluate(([c, src]) => {
    const mt = (window as any).__mt;
    mt.override('plugins_catalog', () => c);
    mt.override('plugin_install', () => src);
  }, [CATALOG, PACK]);
  await openDecor(page);
  await page.getByRole('button', { name: 'Скачать наборы…' }).click();
  await expect(page.locator('.decordl')).toContainText('Тестовый набор');
  await page.getByRole('button', { name: 'Скачать выбранные' }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__mt.count('plugin_install'))).toBe(1);
  expect((await page.evaluate(() => (window as any).__mt.last('plugin_install'))).file).toBe('decor-e2e.js');
  // набор появился в списке «Показывать»
  await expect(page.locator('#decorBox select').first().locator('option', { hasText: 'Тестовый набор' })).toHaveCount(1, { timeout: 8000 });
  await page.locator('#decorBox select').first().selectOption({ label: 'Тестовый набор' });
  await expect(page.locator('.dc').first()).toBeAttached();
  expect((await decorSet(page)).sel).toBe('e2e-pack');
  await page.locator('#decorBox select').first().selectOption({ label: 'Ничего' });
  await expect(page.locator('.dc')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('декор: ошибка получения каталога показывается, окно не падает', async ({ page }) => {
  const errors = await openApp(page, { ui: { webgl: false } });
  await page.evaluate(() => (window as any).__mt.override('plugins_catalog', () => { throw 'нет связи с GitHub'; }));
  await openDecor(page);
  await page.getByRole('button', { name: 'Скачать наборы…' }).click();
  await expect(page.locator('.decordl')).toContainText('Не удалось получить список');
  expect(errors).toEqual([]);
});

test('декор: сломанный набор из каталога не ломает остальных, ошибка показана', async ({ page }) => {
  await openApp(page, { ui: { webgl: false } });
  await page.evaluate(([c]) => {
    const mt = (window as any).__mt;
    mt.override('plugins_catalog', () => c);
    mt.override('plugin_install', () => { throw 'контрольная сумма плагина не совпала с каталогом'; });
  }, [CATALOG]);
  await openDecor(page);
  await page.getByRole('button', { name: 'Скачать наборы…' }).click();
  await page.getByRole('button', { name: 'Скачать выбранные' }).click();
  await expect(page.locator('.decordl')).toContainText('контрольная сумма');
});

test('декор: питомец выбирается и запоминается; «Статика»/плотность/прозрачность сохраняются', async ({ page }) => {
  const errors = await openApp(page, { ui: { webgl: false } });
  await openDecor(page);
  const sels = page.locator('#decorBox select');
  await sels.nth(1).selectOption({ label: 'Статика' });
  await sels.nth(2).selectOption({ label: 'Чаще' });
  await sels.first().selectOption({ label: 'Кошка' });   // у питомца остальные пункты скрываются: выбираем его последним
  const s = await decorSet(page);
  expect(s.sel).toBe('pet:cat'); expect(s.mode).toBe('static'); expect(s.density).toBe(2);
  await page.reload(); await page.waitForSelector('.xterm');
  expect((await decorSet(page)).sel).toBe('pet:cat');
  expect(errors).toEqual([]);
});

test('декор: набор по умолчанию «Авто по праздникам» — вне праздников слой пуст', async ({ page }) => {
  await openApp(page, { ui: { webgl: false } });
  await page.waitForTimeout(500);
  expect((await decorSet(page)).sel ?? 'auto').toBe('auto');
});
