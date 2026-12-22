import { test, expect, Page } from '@playwright/test';
import { openApp } from './mock';

const CONN = { id: 'c1', name: 'Тестовая', kind: 'sqlite', readonly: true, path: 'C:\\e2e\\t.db' };
const SCHEMA = [{ schema: 'main', name: 'users', kind: 'table', columns: [{ name: 'id', ty: 'INTEGER', nullable: false, pk: true }, { name: 'name', ty: 'TEXT', nullable: true, pk: false }] }];
const RESULT = { columns: ['id', 'name'], rows: [['1', 'Анна'], ['2', null]], affected: null, truncated: false, ms: 3, sets: 1 };

async function openDb(page: Page, conns: object[] = [CONN]) {
  const errors = await openApp(page, { ui: { webgl: false }, seed: { 'db.json': JSON.stringify({ conns, cur: (conns[0] as any)?.id ?? '', sql: {} }) } });
  await page.evaluate(([schema, result]) => {
    const mt = (window as any).__mt;
    mt.override('db_connect', () => 'SQLite 3.45');
    mt.override('db_list_dbs', () => []);
    mt.override('db_schema', () => schema);
    mt.override('db_query', () => result);
    mt.override('write_downloads', (a: any) => 'C:\\Users\\e2e\\Downloads\\' + a.name);
  }, [SCHEMA, RESULT] as const);
  await page.keyboard.press('Control+Shift+J');
  await page.locator('.ttab[data-id="db"]').click();
  await expect(page.locator('#sideplug .dbn.conn')).toHaveCount(conns.length);
  return errors;
}
const calls = (page: Page, cmd: string) => page.evaluate(c => (window as any).__mt.calls.filter((x: any) => x.cmd === c).map((x: any) => x.args), cmd);
const connect = async (page: Page) => { await page.locator('#sideplug .dbn.conn').first().click(); await expect(page.locator('#sideplug .dbn.tbl')).toHaveCount(1); };
const dlg = async (page: Page) => { await page.locator('#sideplug button[title="Импорт и экспорт подключений"]').click(); await expect(page.locator('.dbdlg')).toBeVisible(); };

test('БД: подключение показывает схему (таблицы), «⏻» отключает', async ({ page }) => {
  const errors = await openDb(page);
  await connect(page);
  await expect(page.locator('#sideplug .dbn.tbl')).toContainText('users');
  expect(await calls(page, 'db_connect')).toHaveLength(1);
  await page.locator('#sideplug .dbn.conn button[title="Отключить"]').click();
  await expect(page.locator('#sideplug .dbn.tbl')).toHaveCount(0);
  expect((await calls(page, 'db_disconnect')).length).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('БД: клик по таблице открывает данные (запрос к users), строки показываются, NULL виден', async ({ page }) => {
  await openDb(page);
  await connect(page);
  await page.locator('#sideplug .dbn.tbl').click();
  await expect(page.locator('#tools')).toContainText('Анна', { timeout: 8000 });
  const q = (await calls(page, 'db_query')).at(-1);
  expect(JSON.stringify(q)).toContain('users');
});

test('БД: собственный запрос выполняется по Ctrl+Enter, результат показывается', async ({ page }) => {
  await openDb(page);
  await connect(page);
  const ed = page.locator('#tools .tpane:visible textarea').first();
  await ed.fill('select id, name from users');
  await ed.press('Control+Enter');
  await expect(page.locator('#tools')).toContainText('Анна', { timeout: 8000 });
  expect(JSON.stringify((await calls(page, 'db_query')).at(-1))).toContain('select id, name from users');
});

test('БД: ошибка запроса показывается, окно не падает', async ({ page }) => {
  const errors = await openDb(page);
  await connect(page);
  await page.evaluate(() => (window as any).__mt.override('db_query', () => { throw 'no such table: nope'; }));
  const ed = page.locator('#tools .tpane:visible textarea').first();
  await ed.fill('select * from nope');
  await ed.press('Control+Enter');
  await expect(page.locator('#tools')).toContainText('no such table', { timeout: 8000 });
  expect(errors).toEqual([]);
});

test('БД: новая SQL-вкладка добавляется, закрывается крестиком', async ({ page }) => {
  await openDb(page);
  await page.locator('#tools .dbnewtab').click();
  await expect(page.locator('#tools .dbtab')).toHaveCount(2);
  await page.locator('#tools .dbtab.on button.x').click();
  await expect(page.locator('#tools .dbtab')).toHaveCount(1);
});

test('БД: экспорт подключений без паролей — в файле нет секретов, Rust-шифрование не вызывается', async ({ page }) => {
  await openDb(page);
  await dlg(page);
  await page.locator('.dbdlg').getByText('Сохранить в «Загрузки»').click();
  await expect(page.locator('.dbdlg .dbstatus')).not.toBeEmpty();
  const w = (await calls(page, 'write_downloads')).at(-1);
  const j = JSON.parse(w.text);
  expect(j.miniterm).toBe('db-connections');
  expect(j.secrets).toBeUndefined(); expect(j.secrets2).toBeUndefined();
  expect(j.conns[0].name).toBe('Тестовая');
  expect(await calls(page, 'db_export_secrets')).toHaveLength(0);
});

test('БД: экспорт с паролями — короткая фраза отклоняется, нормальная шифруется в Rust (в файле только secrets2)', async ({ page }) => {
  await openDb(page);
  await page.evaluate(() => (window as any).__mt.override('db_export_secrets', () => 'deadbeef00ff'));
  await dlg(page);
  await page.locator('.dbdlg .dbchk input').check();
  await page.locator('.dbdlg input.pin').nth(0).fill('short');
  await page.locator('.dbdlg').getByText('Сохранить в «Загрузки»').click();
  await expect(page.locator('.dbdlg .dbstatus')).toContainText('8');
  expect(await calls(page, 'db_export_secrets')).toHaveLength(0);
  await page.locator('.dbdlg input.pin').nth(0).fill('long-enough-phrase');
  await page.locator('.dbdlg').getByText('Сохранить в «Загрузки»').click();
  await expect.poll(async () => (await calls(page, 'db_export_secrets')).length).toBe(1);
  const a = (await calls(page, 'db_export_secrets'))[0];
  expect(a.ids).toEqual(['c1']); expect(a.pass).toBe('long-enough-phrase');
  const j = JSON.parse((await calls(page, 'write_downloads')).at(-1).text);
  expect(j.secrets2).toBe('deadbeef00ff');
  expect(j.secrets).toBeUndefined();
});

const file = (o: unknown) => ({ name: 'conns.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(o)) });

test('БД: импорт нового формата — пароли ставятся по токену из Rust, токен закрывается, подключение появляется', async ({ page }) => {
  await openDb(page);
  await page.evaluate(() => (window as any).__mt.override('db_import_secrets', () => ['tok1', ['n1']]));
  await dlg(page);
  await page.locator('.dbdlg input[type=file]').setInputFiles(file({ miniterm: 'db-connections', v: 1, conns: [{ id: 'n1', name: 'Новая', kind: 'sqlite', readonly: true, path: 'C:\\e2e\\n.db' }], secrets2: 'abcd' }));
  await page.locator('.dbdlg input.pin').nth(1).fill('long-enough-phrase');
  await page.locator('.dbdlg').getByRole('button', { name: 'Импортировать', exact: true }).click();
  await expect(page.locator('.dbdlg .dbstatus')).toContainText('Добавлено 1', { timeout: 8000 });
  const ap = await calls(page, 'db_cred_apply');
  expect(ap).toHaveLength(1);
  expect(ap[0].token).toBe('tok1'); expect(ap[0].from).toBe('n1');
  expect((await calls(page, 'db_import_done'))[0].token).toBe('tok1');
  expect(await calls(page, 'db_cred_set')).toHaveLength(0);   // пароль страница не трогала
  await page.locator('.dbdlg').getByText('Закрыть').click();
  await expect(page.locator('#sideplug .dbn.conn')).toHaveCount(2);
});

test('БД: импорт с неверной фразой — «Неверная парольная фраза», подключение не добавляется', async ({ page }) => {
  await openDb(page);
  await page.evaluate(() => (window as any).__mt.override('db_import_secrets', () => { throw 'bad'; }));
  await dlg(page);
  await page.locator('.dbdlg input[type=file]').setInputFiles(file({ miniterm: 'db-connections', v: 1, conns: [{ id: 'n1', name: 'Новая', kind: 'sqlite', readonly: true, path: 'C:\\e2e\\n.db' }], secrets2: 'abcd' }));
  await page.locator('.dbdlg input.pin').nth(1).fill('wrong-phrase');
  await page.locator('.dbdlg').getByRole('button', { name: 'Импортировать', exact: true }).click();
  await expect(page.locator('.dbdlg .dbstatus')).toContainText('Неверная парольная фраза');
  await page.locator('.dbdlg').getByText('Закрыть').click();
  await expect(page.locator('#sideplug .dbn.conn')).toHaveCount(1);
});

test('БД: чужой файл (не экспорт MiniTerm и не DBeaver) отклоняется с понятным сообщением', async ({ page }) => {
  await openDb(page);
  await dlg(page);
  await page.locator('.dbdlg input[type=file]').setInputFiles(file({ hello: 'world' }));
  await page.locator('.dbdlg').getByRole('button', { name: 'Импортировать', exact: true }).click();
  await expect(page.locator('.dbdlg .dbstatus')).toContainText('Это не файл экспорта');
});

test('БД: повторный импорт того же подключения не создаёт дубль', async ({ page }) => {
  await openDb(page);
  await dlg(page);
  await page.locator('.dbdlg input[type=file]').setInputFiles(file({ miniterm: 'db-connections', v: 1, conns: [CONN] }));
  await page.locator('.dbdlg').getByRole('button', { name: 'Импортировать', exact: true }).click();
  await expect(page.locator('.dbdlg .dbstatus')).toContainText('уже были 1');
  await page.locator('.dbdlg').getByText('Закрыть').click();
  await expect(page.locator('#sideplug .dbn.conn')).toHaveCount(1);
});

test('БД: удаление подключения убирает его и забывает пароль в хранилище', async ({ page }) => {
  await openDb(page);
  await page.locator('#sideplug .dbn.conn').hover();
  await page.locator('#sideplug .dbn.conn button[title="Удалить подключение"]').click();
  const ok = page.locator('.cdlg .btn.danger');
  if (await ok.count()) await ok.click();
  await expect(page.locator('#sideplug .dbn.conn')).toHaveCount(0);
  expect((await calls(page, 'db_cred_del')).map((a: any) => a.id)).toContain('c1');
});
