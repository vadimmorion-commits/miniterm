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

test('git: сводка (не закоммичено, не отправлено, сборка), поиск и история', async ({ page }) => {
  const errors = await openApp(page, { ui: { webgl: false } });
  const head = 'a'.repeat(40);
  await page.evaluate(([o, sha]) => {
    const m = (window as any).__mt;
    m.override('git_overview', () => ({ ...o, unpushed: 1, upstream: 'origin/main', remote_url: 'https://github.com/o/r.git', pushed_head: sha, last_push: { hash: sha, time: 1700000000 },
      files: (o as any).files.map((f: any, i: number) => ({ ...f, add: i ? null : 3, del: i ? null : 1 })) }));
    m.override('ci_commit', () => [{ name: 'CI', status: 'completed', conclusion: 'failure', url: 'https://github.com/o/r/actions/runs/1' }]);
    m.override('git_history', () => [{ hash: 'b'.repeat(40), author: 'me', time: 1700000100, subject: 'local <b>work</b>', pushed: false }, { hash: sha, author: 'me', time: 1700000000, subject: 'sent', pushed: true }]);
    m.override('git_commit_files', () => [{ path: 'src/a.ts', orig: null, add: 2, del: 0 }]);
    m.override('git_remote_check', () => ({ server: sha, has_head: false }));
  }, [overview, head] as const);
  await page.keyboard.press('Control+Shift+J');
  await page.locator('.ttab[data-id="git"]').click();
  const sum = page.locator('.gitsum');
  await expect(sum).toContainText('Не закоммичено: файлов 3');
  await expect(sum).toContainText('+3 −1');
  await expect(sum).toContainText('Не отправлено коммитов: 1');
  await expect(sum).toContainText('Сборка упала: CI (aaaaaaaa)');
  expect(await page.evaluate(() => (window as any).__mt.last('ci_commit'))).toMatchObject({ repo: 'o/r', user: '' });
  expect(await page.evaluate(() => (window as any).__mt.count('git_remote_check'))).toBe(0); // the server is asked only by the button
  await sum.getByRole('button', { name: 'Проверить на сервере' }).click();
  await expect(sum).toContainText('ваших новых коммитов на сервере нет');
  await page.locator('.gitfind').fill('a.ts');
  await expect(page.locator('.gitpane .gitrow')).toHaveCount(1);
  await page.locator('.gitfind').fill('');
  await page.locator('.gittab', { hasText: 'История' }).click();
  await expect(page.locator('.gitsubj')).toHaveText(['local <b>work</b>', 'sent']); // shown as text, not as markup
  await expect(page.locator('.gitmark')).toHaveText(['↑', '✓']);
  await page.locator('.gitcommit', { hasText: 'sent' }).click();
  await expect(page.locator('.gitfiles .gitrow')).toContainText('a.ts');
  expect(errors).toEqual([]);
});

test('git: коммит только отмеченных файлов, пуш после подтверждения, «Как настроить»', async ({ page }) => {
  const errors = await openApp(page, { ui: { webgl: false } });
  await page.evaluate(() => {
    const m = (window as any).__mt;
    const files = [
      { x: ' ', y: 'M', path: 'src/a.ts', orig: null }, { x: 'R', y: ' ', path: 'src/new.ts', orig: 'src/old.ts' },
      { x: ' ', y: 'M', path: '.env', orig: null }, { x: '?', y: '?', path: 'docs/1.md', orig: null },
      { x: '?', y: '?', path: 'docs/2.md', orig: null }, { x: '?', y: '?', path: 'docs/sub/3.md', orig: null },
    ];
    m.override('git_overview', () => ({ root: 'C:/e2e', branch: 'main', ahead: 0, behind: 0, truncated: false, unpushed: 0, upstream: 'origin/main', files }));
    m.override('git_commit', () => null);
    m.override('git_push', () => 'origin/main');
  });
  await page.keyboard.press('Control+Shift+J');
  await page.locator('.ttab[data-id="git"]').click();
  const pane = page.locator('.gitpane');
  const commit = pane.getByRole('button', { name: /^Закоммитить \(/ });
  await expect(commit).toHaveText('Закоммитить (2)'); // new files and the secret one are not ticked
  await expect(commit).toBeDisabled(); // no message yet
  await pane.locator('.gitfolder input').check();
  await expect(commit).toHaveText('Закоммитить (5)');
  await pane.getByRole('checkbox', { name: 'Включить в коммит' }).first().uncheck();
  await pane.locator('.gitmsg').fill('work');
  await pane.getByRole('button', { name: 'Закоммитить и отправить' }).click();
  await expect(pane.locator('.gitask')).toContainText('отправить коммитов: 1 в origin/main?');
  expect(await page.evaluate(() => (window as any).__mt.count('git_commit'))).toBe(0); // nothing before the answer
  await pane.locator('.gityes').click();
  await expect(pane.locator('.gitask')).toContainText('Отправлено в origin/main');
  const sent = await page.evaluate(() => (window as any).__mt.last('git_commit'));
  expect(sent.message).toBe('work');
  expect(sent.paths).not.toContain('.env');
  expect(sent.paths).toEqual(expect.arrayContaining(['docs/1.md', 'docs/2.md', 'docs/sub/3.md']));
  expect(await page.evaluate(() => (window as any).__mt.count('git_push'))).toBe(1);
  await pane.getByRole('button', { name: 'Как настроить' }).first().click();
  await expect(page.locator('#help')).toBeVisible();
  await expect(page.locator('#help-guide .hsec[open] summary')).toHaveText('Git и GitHub: настройка');
  expect(errors).toEqual([]);
});
