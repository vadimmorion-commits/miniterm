import { test, expect, Page } from '@playwright/test';
import { openApp } from './mock';

const ui = { webgl: false };
const written = (page: Page) => page.evaluate(() => (window as any).__mt.calls.filter((x: any) => x.cmd === 'pty_write').map((x: any) => x.args.data).join(''));
const forget = (page: Page) => page.evaluate(() => { (window as any).__mt.calls.length = 0; });
/** What a line editor would show after those bytes. */
const line = (s: string) => { const out: string[] = []; for (const c of s) { if (c === '\x7f') out.pop(); else out.push(c); } return out.join(''); };
const doubleShift = async (page: Page) => { await page.keyboard.press('Shift'); await page.keyboard.press('Shift'); await page.waitForTimeout(150); };

async function start(page: Page) {
  await openApp(page, { ui });
  await expect.poll(() => page.evaluate(() => (window as any).__mt.count('pty_spawn'))).toBeGreaterThan(0);
  await page.locator('.pane .xterm').first().click();
  await forget(page);
}

test('раскладка: двойной Shift — слово, ещё раз — всё набранное, третий — как было', async ({ page }) => {
  await start(page);
  await page.keyboard.type('ghbdtn? rfr ltkf', { delay: 10 });
  await doubleShift(page);
  expect(line(await written(page))).toBe('ghbdtn? rfr дела');
  await expect.poll(() => page.evaluate(() => (window as any).__mt.last('layout_set')?.lang)).toBe('ru');
  await doubleShift(page);
  expect(line(await written(page))).toBe('привет, как дела');
  await doubleShift(page);
  expect(line(await written(page))).toBe('ghbdtn? rfr ltkf');
});

test('раскладка: английский, набранный кириллицей, и русское начало не трогается', async ({ page }) => {
  await start(page);
  await page.keyboard.insertText('привет пше ыефегы');
  await expect.poll(() => written(page)).toBe('привет пше ыефегы');
  await doubleShift(page);
  expect(line(await written(page))).toBe('привет пше status');
  await expect.poll(() => page.evaluate(() => (window as any).__mt.last('layout_set')?.lang)).toBe('en');
});

test('раскладка: после стрелки в строке неизвестно что — ничего не стирается, есть подсказка', async ({ page }) => {
  await start(page);
  await page.keyboard.type('ghbdtn', { delay: 10 });
  await page.keyboard.press('ArrowLeft');
  await forget(page);
  await doubleShift(page);
  expect(await written(page)).toBe('');
  await expect(page.locator('.layhint')).toBeVisible();
});

test('раскладка: Shift с буквой и два медленных Shift не срабатывают', async ({ page }) => {
  await start(page);
  await page.keyboard.type('ghbdtn', { delay: 10 });
  await page.keyboard.press('Shift+A');
  await page.keyboard.press('Shift');
  await page.waitForTimeout(700);
  await page.keyboard.press('Shift');
  await page.waitForTimeout(150);
  expect(await written(page)).toBe('ghbdtnA');
});

test('раскладка: пока окно активно, залипание клавиш Windows не открывается; при уходе настройка возвращается', async ({ page }) => {
  await start(page);
  const last = () => page.evaluate(() => (window as any).__mt.last('sticky_guard')?.on);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect.poll(last).toBe(true);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect.poll(last).toBe(false);
});
