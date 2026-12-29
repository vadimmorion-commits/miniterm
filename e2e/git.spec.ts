import { test, expect } from '@playwright/test';
import { openApp } from './mock';

const overview = { root: 'C:/e2e', branch: 'main', ahead: 2, behind: 0, truncated: false, files: [
  { x: 'M', y: ' ', path: 'src/a.ts', orig: null },
  { x: ' ', y: 'M', path: 'b.txt', orig: null },
  { x: '?', y: '?', path: 'new <img>.txt', orig: null },
] };

test('git: ветка, файлы по группам, клик показывает различия, повторный клик закрывает', async ({ page }) => {
  const errors = await openApp(page, { ui: { webgl: false } });
  await page.evaluate(o => {
    const m = (window as any).__mt;
    m.override('git_overview', () => o);
    m.override('git_file_diff', () => ({ text: '@@ -1 +1 @@\n-<b>one</b>\n+two', truncated: false }));
  }, overview);
  await page.keyboard.press('Control+Shift+J');
  await page.locator('.ttab[data-id="git"]').click();
  const pane = page.locator('.gitpane');
  await expect(pane.locator('.githead')).toContainText('main');
  await expect(pane.locator('.githead')).toContainText('↑2');
  await expect(pane.locator('.gitgrp')).toHaveText(['Подготовлено к коммиту (1)', 'Изменено (1)', 'Новые файлы (1)']);
  await expect(pane.locator('.gitrow')).toHaveCount(3);
  await expect(pane.locator('.gitdir')).toHaveText(['src', '', '']); // a file at the root has no folder
  await pane.locator('.gitrow', { hasText: 'a.ts' }).click();
  await expect(pane.locator('.gitdiff .gd')).toHaveText('-<b>one</b>'); // shown as text, not as markup
  await expect(pane.locator('.gitdiff .ga')).toHaveText('+two');
  expect(await page.evaluate(() => (window as any).__mt.last('git_file_diff'))).toMatchObject({ root: 'C:/e2e', path: 'src/a.ts', staged: true, untracked: false });
  await pane.locator('.gitrow', { hasText: 'a.ts' }).click();
  await expect(pane.locator('.gitdiff')).toBeHidden();
  expect(errors).toEqual([]);
});

test('git: папка без репозитория; git не запрашивается, пока вкладка не открыта', async ({ page }) => {
  const errors = await openApp(page, { ui: { webgl: false } });
  expect(await page.evaluate(() => (window as any).__mt.count('git_overview'))).toBe(0);
  await page.evaluate(() => (window as any).__mt.override('git_overview', () => ({ root: null, branch: '', ahead: 0, behind: 0, files: [], truncated: false })));
  await page.keyboard.press('Control+Shift+J');
  await page.locator('.ttab[data-id="git"]').click();
  await expect(page.locator('.gitpane')).toContainText('нет репозитория Git');
  expect(errors).toEqual([]);
});
