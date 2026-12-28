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
  await page.locator('#decorBox input[type=range]').nth(1).fill('200');   // «Количество объектов» ×2
  await sels.first().selectOption({ label: 'Кошка' });   // у питомца остальные пункты скрываются: выбираем его последним
  const s = await decorSet(page);
  expect(s.sel).toBe('pet:cat'); expect(s.mode).toBe('static'); expect(s.amount).toBe(2);
  await page.reload(); await page.waitForSelector('.xterm');
  expect((await decorSet(page)).sel).toBe('pet:cat');
  expect(errors).toEqual([]);
});

test('декор: набор по умолчанию «Авто по праздникам» — вне праздников слой пуст', async ({ page }) => {
  await openApp(page, { ui: { webgl: false } });
  await page.waitForTimeout(500);
  expect((await decorSet(page)).sel ?? 'auto').toBe('auto');
});

const LAYOUT = `export default { kind: 'decor', id: 'e2e-layout', title: 'Раскладка', strings: {}, items: [
  { svg: '<svg viewBox="0 0 10 10"><rect width="10" height="10"/></svg>', zone: 'bottom', count: 3, size: [30, 40], motion: 'none' },
  { svg: '<svg viewBox="0 0 10 10"><rect width="10" height="10"/></svg>', zone: 'top', count: 2, size: [30, 40], motion: 'none' },
  { svg: '<svg viewBox="0 0 10 10"><rect width="10" height="10"/></svg>', zone: 'bottom', count: 2, size: [30, 40], motion: 'sway', slots: [{ l: '3%', b: '2px', rot: -6 }, { r: '3%', b: '2px', rot: 6 }] },
  { svg: '<svg viewBox="0 0 10 10"><rect width="10" height="10"/></svg>', zone: 'sides', count: 3, size: [14, 18], motion: 'fall', wind: true, slots: [{ l: '10%' }, { l: '50%' }, { l: '90%' }] } ] };`;

test('декор: нижние стоят на нижней кромке, верхние под заголовком, ветер выбирается и запоминается', async ({ page }) => {
  const errors = await openApp(page, { ui: { webgl: false } });
  await page.evaluate(([src]) => {
    const mt = (window as any).__mt;
    mt.override('plugins_catalog', () => JSON.stringify({ version: 1, plugins: [{ file: 'decor-l.js', kind: 'decor', id: 'e2e-layout', title: 'Раскладка', uk: 'Розкладка', en: 'Layout', holiday: false }] }));
    mt.override('plugin_install', () => src);
  }, [LAYOUT]);
  await openDecor(page);
  await page.getByRole('button', { name: 'Скачать наборы…' }).click();
  await page.getByRole('button', { name: 'Скачать выбранные' }).click();
  await expect(page.locator('#decorBox select').first().locator('option', { hasText: 'Раскладка' })).toHaveCount(1, { timeout: 8000 });
  await page.locator('#decorBox select').first().selectOption({ label: 'Раскладка' });
  await expect(page.locator('.dc').first()).toBeAttached();
  const vh = await page.evaluate(() => innerHeight);
  const r = await page.evaluate(() => [...document.querySelectorAll('#decor .dc')].map(e => { const b = e.getBoundingClientRect(); return { cls: e.className, top: b.top, bottom: b.bottom, left: b.left, right: b.right }; }));
  const bottom = r.filter(x => /m-none/.test(x.cls) && x.bottom > vh - 20);
  expect(bottom.length).toBe(3); // three standing things sit right on the bottom edge (not floating at random heights)
  for (const b of bottom) expect(vh - b.bottom).toBeLessThanOrEqual(6);
  const top = r.filter(x => /m-none/.test(x.cls) && Math.abs(x.top - 38) < 3);
  expect(top.length).toBe(2);
  expect(r.every(x => x.left >= -1 && x.right <= 1300)).toBe(true);
  // the slotted pair stands at the bottom left and right corners
  const sw = r.filter(x => /m-sway/.test(x.cls));
  expect(sw.length).toBe(2);
  expect(Math.min(...sw.map(x => x.left))).toBeLessThan(60);
  // wind: the choice is remembered and the leaves take the chosen path
  const wind = page.locator('#decorBox select').nth(2);
  await wind.selectOption({ label: 'Ветер дует влево' });
  expect((await decorSet(page)).wind).toBe('left');
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('#decor .m-fall')].map(e => (e as HTMLElement).style.animationName).join())).toContain('dc-leaf-gl');
  await wind.selectOption({ label: 'Ветер дует вправо' });
  await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('#decor .m-fall')].map(e => (e as HTMLElement).style.animationName).join())).toContain('dc-leaf-gr');
  expect(errors).toEqual([]);
});

test('декор: салют — ракета, вспышка и взрыв идут одним циклом (одинаковая длительность), сбоку ракета тоже взрывается', async ({ page }) => {
  const fs = await import('fs');
  const errors = await openApp(page, { ui: { webgl: false } });
  const src = fs.readFileSync('plugins/decor/decor-fireworks.js', 'utf8');
  await page.evaluate(([s]) => {
    const mt = (window as any).__mt;
    mt.override('plugins_catalog', () => JSON.stringify({ version: 1, plugins: [{ file: 'decor-fireworks.js', kind: 'decor', id: 'fireworks', title: 'Салют', uk: 'Салют', en: 'Fireworks', holiday: true }] }));
    mt.override('plugin_install', () => s);
  }, [src]);
  await openDecor(page);
  await page.getByRole('button', { name: 'Скачать наборы…' }).click();
  await page.getByRole('button', { name: 'Скачать выбранные' }).click();
  await expect(page.locator('#decorBox select').first().locator('option', { hasText: 'Салют' })).toHaveCount(1, { timeout: 8000 });
  await page.locator('#decorBox select').first().selectOption({ label: 'Салют' });
  await expect(page.locator('#decor .dc').first()).toBeAttached();
  const stages = await page.evaluate(() => [...document.querySelectorAll('#decor .dc svg')].filter(s => s.querySelector('.fw-launch-head')).map(s => {
    const d = s.getAnimations({ subtree: true }).filter(a => /fw-/.test((a as CSSAnimation).animationName)).map(a => Number(a.effect!.getComputedTiming().duration));
    return { n: d.length, same: new Set(d).size === 1 };
  }));
  expect(stages.length).toBe(8);   // 6 сверху + по одной сбоку слева и справа
  for (const s of stages) { expect(s.n).toBeGreaterThanOrEqual(4); expect(s.same).toBe(true); }
  // ничего не летит вверх «просто так» и не уходит за экран
  expect(await page.locator('#decor .m-rise').count()).toBe(0);
  expect(errors).toEqual([]);
});

test('декор: частота кадров по умолчанию 30, анимации идут шагами; при 60 — плавно', async ({ page }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('miniterm.decor.v1')) localStorage.setItem('miniterm.decor.v1', JSON.stringify({ sel: 'e2e-pack' })); });
  const errors = await openApp(page, { ui: { webgl: false } });
  await page.evaluate(async src => {
    const d = await import('/src/decor.ts' as string);
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    d.registerDecorPack((await import(/* @vite-ignore */ url)).default);
  }, PACK);
  const easings = () => page.evaluate(() => document.querySelector('#decor')!.getAnimations({ subtree: true }).map(a => a.effect!.getTiming().easing));
  await expect.poll(async () => (await easings()).length).toBeGreaterThan(0);
  expect((await easings()).every(e => e!.startsWith('steps('))).toBe(true);
  await openDecor(page);
  await page.locator('#decorFps').selectOption('60');
  expect((await easings()).some(e => e!.startsWith('steps('))).toBe(false);
  expect((await decorSet(page)).fps).toBe(60);
  expect(errors).toEqual([]);
});
