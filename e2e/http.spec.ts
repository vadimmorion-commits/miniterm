import { test, expect, Page } from '@playwright/test';
import { openApp } from './mock';

const RESP = (o: object = {}) => ({ status: 200, status_text: 'OK', headers: [['content-type', 'application/json']], body: '{"ok": true, "items": [1, 2]}', size: 28, time_ms: 12, binary: false, ...o });
async function openHttp(page: Page) {
  const errors = await openApp(page, { ui: { webgl: false } });
  await page.evaluate(r => (window as any).__mt.override('http_request', () => r), RESP());
  await page.keyboard.press('Control+Shift+J');
  await page.locator('.ttab[data-id="http"]').click();
  await expect(page.locator('#tools .hurl')).toBeVisible();
  return errors;
}
const calls = (page: Page, cmd: string) => page.evaluate(c => (window as any).__mt.calls.filter((x: any) => x.cmd === c).map((x: any) => x.args), cmd);

test('HTTP: GET отправляется, статус, время и JSON-ответ показываются деревом', async ({ page }) => {
  const errors = await openHttp(page);
  await page.locator('#tools .hurl').fill('https://api.example.com/items');
  await page.locator('#tools .hsend').click();
  await expect(page.locator('#tools .hbadge')).toContainText('200 OK');
  await expect(page.locator('#tools .hbody .jk').first()).toContainText('ok');
  const req = (await calls(page, 'http_request'))[0].req;
  expect(req.method).toBe('GET'); expect(req.url).toBe('https://api.example.com/items');
  expect(errors).toEqual([]);
});

test('HTTP: Enter в строке адреса тоже отправляет; без адреса — подсказка и запроса нет', async ({ page }) => {
  await openHttp(page);
  await page.locator('#tools .hsend').click();
  expect(await calls(page, 'http_request')).toHaveLength(0);
  await page.locator('#tools .hurl').fill('https://x.example/');
  await page.locator('#tools .hurl').press('Enter');
  await expect.poll(async () => (await calls(page, 'http_request')).length).toBe(1);
});

test('HTTP: метод выбирается и уходит в запросе', async ({ page }) => {
  await openHttp(page);
  await page.locator('#tools .hmethod').selectOption('DELETE');
  await page.locator('#tools .hurl').fill('https://x.example/1');
  await page.locator('#tools .hsend').click();
  await expect.poll(async () => (await calls(page, 'http_request')).length).toBe(1);
  expect((await calls(page, 'http_request'))[0].req.method).toBe('DELETE');
});

test('HTTP: вставка curl в строку адреса разбирает метод, адрес, заголовки и тело', async ({ page }) => {
  await openHttp(page);
  await page.locator('#tools .hurl').fill(`curl -X POST https://api.example.com/v1/x -H "Content-Type: application/json" -H "X-Test: 1" -d '{"a":1}'`);
  await expect(page.locator('#tools .hurl')).toHaveValue('https://api.example.com/v1/x');
  await expect(page.locator('#tools .hmethod')).toHaveValue('POST');
  await page.locator('#tools .hsend').click();
  await expect.poll(async () => (await calls(page, 'http_request')).length).toBe(1);
  const req = (await calls(page, 'http_request'))[0].req;
  expect(req.method).toBe('POST');
  expect(JSON.stringify(req.headers)).toContain('X-Test');
  expect(req.body).toContain('"a":1');
});

test('HTTP: ошибка (нет связи) показывается, окно не падает', async ({ page }) => {
  const errors = await openHttp(page);
  await page.evaluate(() => (window as any).__mt.override('http_request', () => { throw 'нет связи: connection refused'; }));
  await page.locator('#tools .hurl').fill('https://down.example/');
  await page.locator('#tools .hsend').click();
  await expect(page.locator('#tools .hresp')).toContainText('connection refused');
  expect(errors).toEqual([]);
});

test('HTTP: статус 404/500 подсвечивается как ошибка, заголовки ответа открываются', async ({ page }) => {
  await openHttp(page);
  await page.evaluate(r => (window as any).__mt.override('http_request', () => r), RESP({ status: 500, status_text: 'Server Error', body: 'oops', headers: [['x-trace', 'abc123']] }));
  await page.locator('#tools .hurl').fill('https://x.example/');
  await page.locator('#tools .hsend').click();
  await expect(page.locator('#tools .hbadge.bad')).toContainText('500');
  await page.locator('#tools .hresp').getByRole('button', { name: /Заголовки/ }).click();
  await expect(page.locator('#tools .hresp')).toContainText('abc123');
});

test('HTTP: переменные окружения {{host}} подставляются в адрес', async ({ page }) => {
  await openHttp(page);
  await page.evaluate(() => document.querySelectorAll('#tools details').forEach(d => ((d as HTMLDetailsElement).open = true)));
  await page.locator('#tools textarea[placeholder^="host="]').fill('host=https://env.example.com');
  await page.locator('#tools .hurl').fill('{{host}}/ping');
  await page.locator('#tools .hsend').click();
  await expect.poll(async () => (await calls(page, 'http_request')).length).toBe(1);
  expect((await calls(page, 'http_request'))[0].req.url).toBe('https://env.example.com/ping');
});

test('HTTP: сохранённые запросы переживают перезагрузку (пишутся через store_write)', async ({ page }) => {
  await openHttp(page);
  await page.locator('#tools .hurl').fill('https://persist.example/');
  await page.waitForTimeout(700);
  await page.reload();
  await page.waitForSelector('.xterm');
  if (await page.locator('#tools').isHidden()) await page.keyboard.press('Control+Shift+J');
  await page.locator('.ttab[data-id="http"]').click();
  await expect(page.locator('#tools .hurl')).toHaveValue('https://persist.example/');
});
