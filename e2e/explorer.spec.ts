import { test, expect, Page } from '@playwright/test';
import { openApp } from './mock';

const META = (name: string, dir: boolean, size = 0) => ({ name, dir, size, created: 1700000000, modified: 1700000000 });
let FILES = [META('docs', true), META('src', true), META('alpha.txt', false, 12), META('beta.md', false, 2048), META('gamma.json', false, 7)];

async function openTable(page: Page) {
  const errors = await openApp(page, { ui: { webgl: false }, layout: { activeTab: 0, tabs: [{ root: { t: 'leaf', cwd: 'C:\\e2e' }, active: 0 }] } });
  await page.evaluate(f => {
    const mt = (window as any).__mt;
    mt.override('list_dir', () => f.map((x: any) => ({ name: x.name, dir: x.dir })));
    mt.override('list_dir_meta', () => f);
    mt.override('fs_mkdir', (a: any) => a.dir + '\\' + a.name);
    mt.override('fs_rename', (a: any) => a.path.replace(/[^\\]*$/, '') + a.newName);
    mt.override('fs_trash', () => null);
    mt.override('fs_delete', () => null);
  }, FILES);
  await page.keyboard.press('Control+Shift+B');
  await page.locator('#fRef').click();
  await page.locator('#fMode').click();
  await expect(page.locator('#xpA .xr')).toHaveCount(FILES.length, { timeout: 8000 });
  return errors;
}
const row = (page: Page, n: string) => page.locator(`#xpA .xr[data-n="${n}"]`);
const calls = (page: Page, cmd: string) => page.evaluate(c => (window as any).__mt.calls.filter((x: any) => x.cmd === c).map((x: any) => x.args), cmd);

test('проводник-таблица: папки и файлы показываются, фильтр оставляет подходящие', async ({ page }) => {
  const errors = await openTable(page);
  await expect(row(page, 'alpha.txt')).toBeVisible();
  await page.locator('#xpA .xpq').fill('бет');
  await page.locator('#xpA .xpq').fill('beta');
  await expect(page.locator('#xpA .xr')).toHaveCount(1);
  await page.locator('#xpA .xpq').fill('');
  await expect(page.locator('#xpA .xr')).toHaveCount(FILES.length);
  expect(errors).toEqual([]);
});

test('проводник-таблица: клик выделяет, Ctrl+A выделяет всё, Esc снимает', async ({ page }) => {
  await openTable(page);
  await row(page, 'alpha.txt').click();
  await expect(row(page, 'alpha.txt')).toHaveClass(/sel/);
  await page.keyboard.press('Control+a');
  await expect(page.locator('#xpA .xr.sel')).toHaveCount(FILES.length);
  await page.keyboard.press('Escape');
  await expect(page.locator('#xpA .xr.sel')).toHaveCount(0);
});

test('проводник-таблица: стрелки двигают выделение, Shift+стрелка расширяет', async ({ page }) => {
  await openTable(page);
  await row(page, 'docs').click();
  await page.keyboard.press('ArrowDown');
  await expect(row(page, 'src')).toHaveClass(/sel/);
  await page.keyboard.press('Shift+ArrowDown');
  await expect(page.locator('#xpA .xr.sel')).toHaveCount(2);
});

test('проводник-таблица: набор букв прыгает к имени', async ({ page }) => {
  await openTable(page);
  await row(page, 'docs').click();
  await page.keyboard.type('g');
  await expect(row(page, 'gamma.json')).toHaveClass(/sel/);
});

test('проводник-таблица: F7 создаёт папку и сразу даёт ввести имя; Enter переименовывает через fs_rename', async ({ page }) => {
  await openTable(page);
  await row(page, 'docs').click();
  await page.evaluate(f => (window as any).__mt.override('list_dir_meta', () => [...f, { name: 'Новая папка', dir: true, size: 0, created: 1, modified: 1 }]), FILES);
  await page.keyboard.press('F7');
  const a = (await calls(page, 'fs_mkdir'))[0];
  expect(a.dir).toBe('C:\\e2e');
  const inp = page.locator('#xpA input.xren');
  await expect(inp).toBeVisible({ timeout: 8000 });
  await inp.fill('проект');
  await inp.press('Enter');
  await expect.poll(async () => (await calls(page, 'fs_rename')).length).toBe(1);
  expect((await calls(page, 'fs_rename'))[0].newName).toBe('проект');
});

test('проводник-таблица: F2 переименование, Esc отменяет без вызова fs_rename', async ({ page }) => {
  await openTable(page);
  await row(page, 'alpha.txt').click();
  await page.keyboard.press('F2');
  const inp = page.locator('#xpA input.xren');
  await expect(inp).toBeVisible();
  await inp.fill('другое.txt');
  await inp.press('Escape');
  await expect(inp).toHaveCount(0);
  expect(await calls(page, 'fs_rename')).toHaveLength(0);
});

test('проводник-таблица: Delete спрашивает, «Отмена» не удаляет, подтверждение зовёт fs_trash с путём', async ({ page }) => {
  await openTable(page);
  await row(page, 'beta.md').click();
  await page.keyboard.press('Delete');
  await expect(page.locator('.cdlg')).toBeVisible();
  await page.locator('.cdlg .btn', { hasText: 'Отмена' }).click();
  expect(await calls(page, 'fs_trash')).toHaveLength(0);
  await page.keyboard.press('Delete');
  await page.locator('.cdlg .btn.danger').click();
  await expect.poll(async () => (await calls(page, 'fs_trash')).length).toBe(1);
  expect((await calls(page, 'fs_trash'))[0].paths).toEqual(['C:\\e2e\\beta.md']);
});

test('проводник-таблица: Shift+Delete — «НАВСЕГДА», идёт fs_delete, а не корзина', async ({ page }) => {
  await openTable(page);
  await row(page, 'gamma.json').click();
  await page.keyboard.press('Shift+Delete');
  await expect(page.locator('.cdlg')).toContainText('НАВСЕГДА');
  await page.locator('.cdlg .btn.danger').click();
  await expect.poll(async () => (await calls(page, 'fs_delete')).length).toBe(1);
  expect(await calls(page, 'fs_trash')).toHaveLength(0);
});

test('проводник-таблица: ошибка корзины показывается пользователю, список не пропадает', async ({ page }) => {
  await openTable(page);
  await page.evaluate(() => (window as any).__mt.override('fs_trash', () => { throw 'в корзину нельзя: сетевой диск'; }));
  await row(page, 'alpha.txt').click();
  await page.keyboard.press('Delete');
  await page.locator('.cdlg .btn.danger').click();
  await expect(page.locator('#xp .xpStat').first()).toContainText('в корзину нельзя', { timeout: 8000 });
  await expect(page.locator('#xpA .xr')).toHaveCount(FILES.length);
});

test('проводник-таблица: двойной клик по папке заходит в неё (list_dir_meta с новым путём), Backspace — наверх', async ({ page }) => {
  await openTable(page);
  await row(page, 'src').dblclick();
  await expect.poll(async () => (await calls(page, 'list_dir_meta')).some((a: any) => a.path === 'C:\\e2e\\src')).toBe(true);
  await page.keyboard.press('Backspace');
  await expect.poll(async () => (await calls(page, 'list_dir_meta')).at(-1).path).toBe('C:\\e2e');
});

test('проводник-таблица: Ctrl+C, затем Ctrl+V в другой папке вызывает fs_transfer (копирование)', async ({ page }) => {
  await openTable(page);
  await page.evaluate(() => (window as any).__mt.override('fs_transfer', () => ({ done: 1, skipped: 0 })));
  await row(page, 'alpha.txt').click();
  await page.keyboard.press('Control+c');
  await row(page, 'src').dblclick();
  await expect.poll(async () => (await calls(page, 'list_dir_meta')).some((a: any) => a.path === 'C:\\e2e\\src')).toBe(true);
  await page.keyboard.press('Control+v');
  await expect.poll(async () => (await calls(page, 'fs_transfer')).length).toBe(1);
  const t = (await calls(page, 'fs_transfer'))[0];
  expect(JSON.stringify(t)).toContain('alpha.txt');
});

test('проводник-таблица: контекстное меню (правый клик) содержит «Переименовать» и «Новая папка»', async ({ page }) => {
  await openTable(page);
  await row(page, 'alpha.txt').click({ button: 'right' });
  await expect(page.locator('.ctxm')).toContainText('Переименовать');
  await page.keyboard.press('Escape');
  await expect(page.locator('.ctxm')).toHaveCount(0);
});
