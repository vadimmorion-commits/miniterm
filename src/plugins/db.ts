import type { PluginApi, PluginHandle } from './types';
import { h } from './dom';
import { ic } from '../icons';
import { t as _t, tErr } from '../i18n';

/** A small stroke icon from the shared icon set (replaces colour emoji). */
const ico = (n: string, sz = 13, cls = 'pico') => h('span', { class: cls, innerHTML: ic(n, sz) });

type Kind = 'sqlite' | 'postgres';
interface Conn {
  id: string; name: string; kind: Kind; readonly: boolean;
  folder?: string; parent?: string; path?: string; host?: string; port?: number; user?: string; database?: string; ssl?: string;
}
interface Script { id: string; name: string; sql: string; conn?: string }
interface Store { conns: Conn[]; cur: string; sql: Record<string, string>; editorH?: number; scripts?: Script[] }
interface Col { name: string; ty: string; nullable: boolean; pk: boolean }
interface TI { schema: string; name: string; kind: string; columns: Col[] }
interface QR { columns: string[]; rows: (string | null)[][]; affected: number | null; truncated: boolean; ms: number; sets: number }
interface Live { info?: string; tables: TI[]; err?: string; busy?: boolean; dbs?: string[] }
interface Meta { conn: string; schema: string; table: string; kind: string; pk: string[] }
type Ord = { col: string; dir: 'ASC' | 'DESC' } | null;
type Edits = Map<number, Map<string, string | null>>;
/** One result tab: a SQL script (own editor text) or an opened table. The live state variables below mirror the active tab. */
interface Tab {
  id: string; kind: 'sql' | 'table'; title: string; conn: string; sql: string; savedAs?: string; savedSql?: string; auto?: boolean;
  res: QR | null; meta: Meta | null; page: number; where: string; order: Ord; colf: Record<string, string>;
  edits: Edits; dels: Set<number>; inserts: Record<string, string | null>[]; status: string; statusErr: boolean; showF: boolean;
}

const STORE = 'db.json';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const qi = (s: string) => '"' + s.replace(/"/g, '""') + '"';
const lit = (v: string | null) => (v === null ? 'NULL' : "'" + v.replace(/'/g, "''") + "'");
const errText = (e: unknown) => tErr(typeof e === 'string' ? e : e instanceof Error ? e.message : JSON.stringify(e));
const SSL_LABEL: Record<string, string> = { prefer: _t('prefer (если сервер умеет)'), disable: _t('disable (без шифрования)'), require: _t('require (шифрование)'), verify: _t('verify (с проверкой сертификата)') };

function parsePgUrl(s: string): (Partial<Conn> & { password?: string }) | null {
  try {
    const u = new URL(s.trim());
    if (!/^postgres(ql)?:$/.test(u.protocol)) return null;
    const sm = (u.searchParams.get('sslmode') || '').toLowerCase();
    const ssl = sm === 'disable' ? 'disable' : sm === 'require' ? 'require' : sm.startsWith('verify') ? 'verify' : sm ? 'prefer' : undefined;
    return {
      host: u.hostname, port: u.port ? Number(u.port) : 5432, user: decodeURIComponent(u.username),
      password: decodeURIComponent(u.password), database: decodeURIComponent(u.pathname.slice(1)), ssl,
    };
  } catch { return null; }
}

function csvOf(cols: string[], rows: (string | null)[][], sep: string): string {
  const esc = (v: string | null) => {
    if (v === null) return '';
    return /[",;\r\n\t]/.test(v) || v !== v.trim() ? '"' + v.replace(/"/g, '""') + '"' : v;
  };
  return [cols.map(esc).join(sep), ...rows.map(r => r.map(esc).join(sep))].join('\r\n');
}

// ---------- export / import of connections ----------
const b64 = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (t: string) => Uint8Array.from(atob(t), c => c.charCodeAt(0));
async function aesKey(pass: string, salt: Uint8Array, usage: KeyUsage[]) {
  const km = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt as BufferSource, iterations: 200_000, hash: 'SHA-256' }, km, { name: 'AES-GCM', length: 256 }, false, usage);
}
async function decryptJson(box: { salt: string; iv: string; data: string }, pass: string): Promise<Record<string, string>> {
  const buf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) as BufferSource }, await aesKey(pass, unb64(box.salt), ['decrypt']), unb64(box.data));
  return JSON.parse(new TextDecoder().decode(buf)) as Record<string, string>;
}
const connKey = (c: Partial<Conn>) => c.kind === 'sqlite' ? 'sqlite|' + (c.path || '').toLowerCase() : `pg|${(c.host || '').toLowerCase()}|${c.port || 5432}|${(c.database || '').toLowerCase()}|${(c.user || '').toLowerCase()}`;

/** DBeaver credentials-config.json: AES-128-CBC with DBeaver's fixed key, first 16 bytes = IV. */
async function dbeaverCreds(bytes: number[]): Promise<Record<string, { user?: string; password?: string }>> {
  try {
    const raw = new Uint8Array(bytes);
    const hex = 'babb4a9f774ab853c96c2d653dfe544a';
    const kb = new Uint8Array(16); for (let i = 0; i < 16; i++) kb[i] = parseInt(hex.substr(i * 2, 2), 16);
    const key = await crypto.subtle.importKey('raw', kb as BufferSource, 'AES-CBC', false, ['decrypt']);
    const buf = await crypto.subtle.decrypt({ name: 'AES-CBC', iv: raw.slice(0, 16) as BufferSource }, key, raw.slice(16) as BufferSource);
    const j = JSON.parse(new TextDecoder().decode(buf).replace(/^\uFEFF/, '')) as Record<string, { '#connection'?: { user?: string; password?: string } }>;
    const out: Record<string, { user?: string; password?: string }> = {};
    for (const [k, v] of Object.entries(j)) if (v?.['#connection']) out[k] = v['#connection'];
    return out;
  } catch { return {}; }
}
/** DBeaver data-sources.json (+ decrypted logins/passwords when available) -> our connections. */
function fromDbeaver(text: string, creds: Record<string, { user?: string; password?: string }> = {}): { conns: Conn[]; skipped: number; secrets: Record<string, string> } {
  const j = JSON.parse(text.replace(/^\uFEFF/, '')) as { connections?: Record<string, { provider?: string; driver?: string; name?: string; folder?: string; configuration?: Record<string, unknown> }> };
  const out: Conn[] = []; const secrets: Record<string, string> = {}; let skipped = 0;
  for (const [dbId, c] of Object.entries(j.connections ?? {})) {
    const cfg = c.configuration ?? {}; const prov = `${c.provider ?? ''} ${c.driver ?? ''}`.toLowerCase();
    const folder = c.folder || ''; const name = c.name || '';
    const cr = creds[dbId] ?? {};
    if (prov.includes('postgres')) {
      let host = String(cfg.host ?? ''), port = Number(cfg.port) || 5432, database = String(cfg.database ?? '');
      const m = /^jdbc:postgresql:\/\/([^:/?]+)(?::(\d+))?\/?([^?]*)/.exec(String(cfg.url ?? ''));
      if (m) { host = host || m[1]; if (m[2]) port = Number(m[2]); database = database || m[3]; }
      const id = uid();
      out.push({ id, name: name || database || host, folder, kind: 'postgres', readonly: true, host: host || 'localhost', port, database, user: cr.user || String(cfg.user ?? ''), ssl: 'prefer' });
      if (cr.password) secrets[id] = cr.password;
    } else if (prov.includes('sqlite')) {
      const path = String(cfg.database ?? cfg.url ?? '').replace(/^jdbc:sqlite:/, '');
      if (path) out.push({ id: uid(), name: name || path.split(/[\\/]/).pop() || path, folder, kind: 'sqlite', readonly: true, path }); else skipped++;
    } else skipped++;
  }
  return { conns: out, skipped, secrets };
}
/** Folder + title for the tree; old imports have "folder / name" baked into the name. Decorative runs of === are dropped. */
function names(c: Conn): { folder: string; title: string } {
  let folder = c.folder || '', title = c.name;
  if (!folder) { const i = title.lastIndexOf(' / '); if (i > 0) { folder = title.slice(0, i); title = title.slice(i + 3); } }
  const clean = (x: string) => x.replace(/[=\-_*~#]{3,}/g, ' ').replace(/\s+/g, ' ').trim();
  return { folder: clean(folder), title: clean(title) || title };
}

/** ← → ↑ ↓ move the focus between the buttons of a dialog (Enter presses the focused one natively). */
function arrowFocus(ov: HTMLElement, e: KeyboardEvent) {
  if (!e.key.startsWith('Arrow')) return;
  const bs = Array.from(ov.querySelectorAll<HTMLButtonElement>('.cdlg-b button')); if (bs.length < 2) return;
  e.preventDefault(); e.stopPropagation();
  const i = bs.indexOf(document.activeElement as HTMLButtonElement), d = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1;
  bs[(i + d + bs.length) % bs.length].focus();
}

/** Own confirmation window (the app-wide one lives in main.ts); `detail` is shown in a scrollable code box. */
function confirmBox(title: string, text: string, ok: string, detail = '', danger = true): Promise<boolean> {
  return new Promise(resolve => {
    const ov = h('div', { class: 'cdlg-ov' });
    const done = (v: boolean) => { ov.remove(); window.removeEventListener('keydown', key, true); resolve(v); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); done(false); } else arrowFocus(ov, e); };
    window.addEventListener('keydown', key, true);
    const no = h('button', { class: 'btn', onclick: () => done(false) }, _t('Отмена'));
    const yes = h('button', { class: danger ? 'btn danger' : 'btn primary', onclick: () => done(true) }, ok);
    const box = h('div', { class: 'cdlg dbdlg' }, h('div', { class: 'cdlg-t' }, title), h('p', { class: 'cdlg-p' }, text));
    if (detail) box.append(h('pre', { class: 'dbpre' }, detail));
    box.append(h('div', { class: 'cdlg-f' }, h('span'), h('div', { class: 'cdlg-b' }, no, yes)));
    ov.append(box); document.body.append(ov); no.focus();
  });
}

/** Dialog with any number of buttons; resolves with the index of the pressed one (-1 = Esc). */
function choose(title: string, text: string, buttons: string[]): Promise<number> {
  return new Promise(resolve => {
    const ov = h('div', { class: 'cdlg-ov' });
    const done = (v: number) => { ov.remove(); window.removeEventListener('keydown', key, true); resolve(v); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); done(-1); } else arrowFocus(ov, e); };
    window.addEventListener('keydown', key, true);
    const bs = buttons.map((t, i) => h('button', { class: i === 0 ? 'btn primary' : 'btn', onclick: () => done(i) }, t));
    ov.append(h('div', { class: 'cdlg dbdlg' }, h('div', { class: 'cdlg-t' }, title), h('p', { class: 'cdlg-p' }, text), h('div', { class: 'cdlg-f' }, h('span'), h('div', { class: 'cdlg-b' }, ...bs))));
    document.body.append(ov); bs[0].focus();
  });
}
function askName(title: string, def: string): Promise<string | null> {
  return new Promise(resolve => {
    const ov = h('div', { class: 'cdlg-ov' });
    const done = (v: string | null) => { ov.remove(); window.removeEventListener('keydown', key, true); resolve(v); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); done(null); } };
    window.addEventListener('keydown', key, true);
    const inp = h('input', { class: 'pin', value: def, spellcheck: false });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') done(inp.value.trim() || null); });
    ov.append(h('div', { class: 'cdlg dbdlg' }, h('div', { class: 'cdlg-t' }, title), inp,
      h('div', { class: 'cdlg-f' }, h('span'), h('div', { class: 'cdlg-b' }, h('button', { class: 'btn', onclick: () => done(null) }, _t('Отмена')), h('button', { class: 'btn primary', onclick: () => done(inp.value.trim() || null) }, _t('Сохранить'))))));
    document.body.append(ov); inp.focus(); inp.select();
  });
}

export function mountDb(root: HTMLElement, api: PluginApi): PluginHandle {
  let st: Store = { conns: [], cur: '', sql: {} };
  const live = new Map<string, Live>();
  const subs = new Map<string, Conn>(); // per-database sessions of a PG connection (id = parent|db)
  const open = new Set<string>(); // expanded tree nodes
  const closedF = new Set<string>(); // collapsed folders / database nodes (open by default)
  let query = '';
  let res: QR | null = null;
  let meta: Meta | null = null;
  let page = 0, pageSize = 200, maxRows = 5000, where = '', order: { col: string; dir: 'ASC' | 'DESC' } | null = null;
  let sep = ';';
  let colf: Record<string, string> = {}; // per-column filters of the open table
  let edits = new Map<number, Map<string, string | null>>();
  let dels = new Set<number>();
  let inserts: Record<string, string | null>[] = [];
  let statusMsg = ''; let statusErr = false;
  let showF = false; // column-filter row visible

  let saveT = 0;
  const save = () => {
    window.clearTimeout(saveT);
    saveT = window.setTimeout(() => { void api.invoke('store_write', { name: STORE, text: JSON.stringify(st) }); }, 400);
  };
  const flush = async () => { window.clearTimeout(saveT); await api.invoke('store_write', { name: STORE, text: JSON.stringify(st) }); };
  const conn = (id = st.cur) => st.conns.find(c => c.id === id) ?? subs.get(id);
  const lv = (id = st.cur) => live.get(id);
  const isLive = (id = st.cur) => !!live.get(id)?.info;

  // ---------- layout ----------
  const side = api.sidebar ? api.sidebar() : h('div');
  const tree = h('div', { class: 'dbtree', 'data-keepscroll': '1' });
  const hdrBox = h('div');
  const search = h('input', { class: 'pin dbsearch', placeholder: _t('Поиск: схема, таблица, колонка…'), spellcheck: false });
  search.addEventListener('input', () => { query = search.value.trim().toLowerCase(); renderTree(); });

  const connSel = h('select', { class: 'pin dbsel', title: _t('Подключение для запросов') });
  connSel.addEventListener('change', () => { st.cur = connSel.value; if (active.kind === 'sql') active.conn = st.cur; save(); renderBar(); renderTree(); });
  const roBtn = h('button', { class: 'pbtn', onclick: () => void toggleReadonly() });
  const runBtn = h('button', { class: 'pbtn on', title: _t('Ctrl+Enter — выполнить (если выделен фрагмент — только он). Ctrl+Shift+Enter — запрос, на котором стоит курсор (между «;»)'), onclick: () => void runEditor() }, _t('▶ Выполнить'));
  const saveBtn = h('button', { class: 'pbtn', title: _t('Сохранить запрос (Ctrl+S)'), onclick: () => void saveTab(active) }, ico('save'), _t('Сохранить'));
  const savedBtn = h('button', { class: 'pbtn', title: _t('Сохранённые запросы'), onclick: () => openScripts() }, ico('folder-open'), _t('Запросы'));
  const bar = h('div', { class: 'prow dbbar' }, connSel, roBtn, runBtn, saveBtn, savedBtn);
  const tabBar = h('div', { class: 'dbtabs' });
  const editor = h('textarea', { class: 'pta dbsql', spellcheck: false, placeholder: _t('SELECT * FROM …   (Ctrl+Enter — выполнить)') });
  editor.addEventListener('input', () => { active.sql = editor.value; renderTabs(); });
  const syncRunLabel = () => {
    const has = editor.selectionEnd > editor.selectionStart;
    runBtn.textContent = has ? _t('▶ Выделенное') : _t('▶ Выполнить');
  };
  for (const ev of ['select', 'keyup', 'mouseup', 'input', 'focus']) editor.addEventListener(ev, syncRunLabel);
  editor.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); void saveTab(active); }
    else if (e.key === 'Enter' && e.shiftKey && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void runEditor(true); }
    else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void runEditor(); }
    else if (e.key === 'Tab') { e.preventDefault(); const s = editor.selectionStart; editor.setRangeText('  ', s, editor.selectionEnd, 'end'); editor.dispatchEvent(new Event('input')); }
  });
  const status = h('div', { class: 'dbstatus' });
  const toolbar = h('div', { class: 'prow dbtool' });
  const pendBar = h('div', { class: 'prow dbpend' });
  const grid = h('div', { class: 'ptable dbgrid' });
  const grip = h('div', { class: 'dbgrip', title: _t('Потяните, чтобы изменить высоту редактора (двойной клик — по умолчанию)') });
  const applyH = () => { editor.style.height = (st.editorH ?? 130) + 'px'; };
  grip.addEventListener('mousedown', ev => {
    ev.preventDefault();
    const y0 = ev.clientY, h0 = editor.offsetHeight;
    const mv = (e: MouseEvent) => { st.editorH = Math.max(60, Math.min(window.innerHeight - 160, h0 + e.clientY - y0)); applyH(); fitGrid(); };
    const up = () => { window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); save(); };
    window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up);
  });
  grip.addEventListener('dblclick', () => { st.editorH = undefined; applyH(); save(); });
  applyH();
  grid.tabIndex = 0;
  root.append(bar, tabBar, editor, grip, status, toolbar, pendBar, grid);
  root.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'f' && res && res.columns.length && (meta || e.target !== editor)) { e.preventDefault(); toggleFilters(); }
  });

  // ---------- tabs (SQL scripts and opened tables) ----------
  const tabs: Tab[] = [];
  const newTab = (kind: 'sql' | 'table', title: string, conn0: string): Tab => ({
    id: uid(), kind, title, conn: conn0, sql: '', res: null, meta: null, page: 0, where: '', order: null, colf: {},
    edits: new Map(), dels: new Set(), inserts: [], status: '', statusErr: false, showF: false,
  });
  let sqlN = 0;
  const first = newTab('sql', _t('Запрос {n}', { n: 1 }), ''); first.auto = true; sqlN = 1; tabs.push(first);
  let active: Tab = first;
  const dirty = (t: Tab) => t.kind === 'sql' && t.sql.trim() !== '' && t.sql !== (t.savedSql ?? '');
  const pendOf = (t: Tab) => (t === active ? edits.size + dels.size + inserts.length : t.edits.size + t.dels.size + t.inserts.length);
  function stash() {
    const t = active;
    if (t.kind === 'sql') t.sql = editor.value;
    t.res = res; t.meta = meta; t.page = page; t.where = where; t.order = order; t.colf = colf;
    t.edits = edits; t.dels = dels; t.inserts = inserts; t.status = statusMsg; t.statusErr = statusErr; t.showF = showF;
  }
  function activate(t: Tab, stashPrev = true) {
    if (stashPrev) stash();
    active = t;
    res = t.res; meta = t.meta; page = t.page; where = t.where; order = t.order; colf = t.colf;
    edits = t.edits; dels = t.dels; inserts = t.inserts; showF = t.showF;
    editor.value = t.sql;
    editor.hidden = grip.hidden = t.kind !== 'sql';
    if (t.conn && conn(t.conn)) st.cur = t.conn;
    setStatus(t.status, t.statusErr);
    renderBar(); renderTabs(); renderResult(); renderTree();
  }
  function addSqlTab(sql = '', title = '', conn0 = st.cur): Tab {
    const t = newTab('sql', title || _t('Запрос {n}', { n: ++sqlN }), conn0); t.sql = sql; t.auto = !title;
    tabs.push(t); activate(t); return t;
  }
  /** Active SQL tab (switching to / creating one if a table tab is in front): where editor-bound actions land. */
  function ensureSql(): Tab {
    if (active.kind === 'sql') return active;
    const t = [...tabs].reverse().find(x => x.kind === 'sql');
    if (t) { activate(t); return t; }
    return addSqlTab();
  }
  async function closeTab(t: Tab) {
    if (t === active && t.kind === 'sql') t.sql = editor.value;
    if (t.kind === 'sql' ? dirty(t) : pendOf(t) > 0) {
      if (t.kind === 'sql') {
        const r = await choose(_t('Запрос не сохранён'), _t('«{title}» изменён и не сохранён.', { title: t.title }), [_t('Сохранить'), _t('Не сохранять'), _t('Отмена')]);
        if (r === 0) { if (!(await saveTab(t))) return; } else if (r !== 1) return;
      } else if (!(await confirmBox(_t('Есть неприменённые изменения'), _t('В таблице «{title}» есть неприменённые изменения. Если закрыть вкладку, они будут потеряны.', { title: t.title }), _t('Закрыть')))) return;
    }
    const i = tabs.indexOf(t); if (i < 0) return;
    tabs.splice(i, 1);
    if (!tabs.length) { addSqlTab(); return; }
    if (t === active) activate(tabs[Math.min(i, tabs.length - 1)], false); else renderTabs();
  }
  async function saveTab(t: Tab): Promise<boolean> {
    if (t.kind !== 'sql') return true;
    if (t === active) t.sql = editor.value;
    const list = st.scripts ?? (st.scripts = []);
    let sc = t.savedAs ? list.find(x => x.id === t.savedAs) : undefined;
    if (!sc) {
      const name = await askName(_t('Сохранить запрос — название'), t.auto ? '' : t.title);
      if (!name) return false;
      sc = { id: uid(), name, sql: t.sql, conn: t.conn }; list.push(sc); t.savedAs = sc.id; t.title = name; t.auto = false;
    } else { sc.sql = t.sql; sc.conn = t.conn; }
    t.savedSql = t.sql;
    try { await flush(); } catch (e) { setStatus(_t('Не удалось сохранить: {err}', { err: errText(e) }), true); return false; }
    renderTabs(); setStatus(_t('Запрос «{title}» сохранён', { title: t.title }));
    return true;
  }
  function openScripts() {
    const ov = h('div', { class: 'cdlg-ov' });
    const close = () => { ov.remove(); window.removeEventListener('keydown', key, true); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    window.addEventListener('keydown', key, true);
    const list = h('div', { class: 'dbscripts' });
    const draw = () => {
      list.replaceChildren();
      const sc = st.scripts ?? [];
      if (!sc.length) list.append(h('div', { class: 'sempty' }, _t('Сохранённых запросов пока нет. Напишите запрос и нажмите «Сохранить».')));
      for (const x of sc) list.append(h('div', { class: 'dbscript', onclick: (ev: Event) => {
        if ((ev.target as HTMLElement).closest('button')) return;
        close();
        const ex = tabs.find(t => t.savedAs === x.id);
        if (ex) { activate(ex); return; }
        const t = addSqlTab(x.sql, x.name, x.conn && conn(x.conn) ? x.conn : st.cur); t.savedAs = x.id; t.savedSql = x.sql; renderTabs();
      } }, h('b', {}, x.name), h('span', { class: 'dbhint' }, x.sql.replace(/\s+/g, ' ').slice(0, 90)),
        h('button', { class: 'x on', title: _t('Удалить сохранённый запрос'), innerHTML: ic('x', 12), onclick: async () => {
          if (!(await confirmBox(_t('Удалить сохранённый запрос?'), _t('«{name}» будет удалён. Открытая вкладка останется.', { name: x.name }), _t('Удалить')))) return;
          st.scripts = (st.scripts ?? []).filter(y => y.id !== x.id);
          for (const t of tabs) if (t.savedAs === x.id) { t.savedAs = undefined; t.savedSql = undefined; }
          await flush(); renderTabs(); draw();
        } })));
    };
    draw();
    ov.append(h('div', { class: 'cdlg dbdlg' }, h('div', { class: 'cdlg-t' }, _t('Сохранённые запросы')), list,
      h('div', { class: 'cdlg-f' }, h('span'), h('div', { class: 'cdlg-b' }, h('button', { class: 'btn', onclick: close }, _t('Закрыть'))))));
    document.body.append(ov);
  }
  function renderTabs() {
    tabBar.replaceChildren(...tabs.map(t => h('div', {
      class: 'dbtab' + (t === active ? ' on' : '') + (t.kind === 'table' ? ' tbl' : ''),
      title: t.kind === 'table' && t.meta ? _t('{name} (таблица)', { name: t.meta.schema + '.' + t.meta.table }) : t.title,
      onclick: (ev: Event) => { if ((ev.target as HTMLElement).closest('.x')) return; if (t !== active) activate(t); },
      onauxclick: (ev: Event) => { if ((ev as MouseEvent).button === 1) { ev.preventDefault(); void closeTab(t); } },
    }, h('span', { class: 'dbtic' }, t.kind === 'table' ? '▦' : '✎'), h('span', { class: 'dbtt' }, t.title),
      dirty(t) ? h('span', { class: 'dbdirty', title: _t('Не сохранено') }, '●') : null,
      h('button', { class: 'x on', title: _t('Закрыть вкладку'), innerHTML: ic('x', 11), onclick: () => void closeTab(t) }))),
      h('button', { class: 'pbtn dbnewtab', title: _t('Новый SQL-запрос'), onclick: () => addSqlTab() }, '+'));
  }
  function toggleFilters() {
    showF = !showF; renderToolbar(); renderGrid();
    if (showF) grid.querySelector<HTMLInputElement>('.dbfi')?.focus();
  }

  const setStatus = (t: string, err = false) => { statusMsg = t; statusErr = err; status.textContent = t; status.classList.toggle('err', err); fitGrid(); };

  // ---------- connections ----------
  function params(c: Conn) {
    return { kind: c.kind, path: c.path, host: c.host, port: c.port, user: c.user, database: c.database, ssl: c.ssl, readonly: c.readonly, cred_id: c.parent };
  }
  async function connect(c: Conn): Promise<boolean> {
    if (c.kind === 'postgres' && !c.user) { live.set(c.id, { tables: [], err: _t('Не указан пользователь — откройте настройки (карандаш)') }); renderTree(); editConn(c); return false; }
    live.set(c.id, { tables: [], busy: true }); renderTree();
    try {
      const info = await api.invoke<string>('db_connect', { id: c.id, params: params(c) });
      const tables = await api.invoke<TI[]>('db_schema', { id: c.id });
      let dbs: string[] | undefined;
      if (c.kind === 'postgres' && !c.parent) { try { dbs = await api.invoke<string[]>('db_list_dbs', { id: c.id }); } catch { /* no access to pg_database: show only own db */ } }
      live.set(c.id, { info, tables, dbs });
      open.add('c:' + c.id);
      if (!st.cur || !isLive(st.cur)) { st.cur = c.id; save(); }
      renderBar(); renderTree();
      return true;
    } catch (e) {
      live.set(c.id, { tables: [], err: errText(e) });
      setStatus(`${c.name}: ${errText(e)}`, true);
      renderBar(); renderTree();
      return false;
    }
  }
  async function dropSubs(pid: string) {
    for (const [k, sc] of [...subs]) if (sc.parent === pid) { await api.invoke('db_disconnect', { id: sc.id }); live.delete(sc.id); subs.delete(k); if (st.cur === sc.id) st.cur = pid; }
  }
  async function openSub(c: Conn, dn: string) {
    const k = c.id + '|' + dn;
    let sc = subs.get(k);
    if (!sc) { sc = { ...c, id: k, parent: c.id, name: `${names(c).title} / ${dn}`, database: dn, folder: '' }; subs.set(k, sc); }
    if (!live.get(k)?.busy) await connect(sc);
  }
  async function disconnect(c: Conn) {
    await dropSubs(c.id);
    await api.invoke('db_disconnect', { id: c.id });
    live.delete(c.id);
    if (st.cur === c.id) st.cur = st.conns.find(x => isLive(x.id))?.id ?? c.id;
    renderBar(); renderTree();
  }
  async function refreshSchema(c: Conn) {
    try { const tables = await api.invoke<TI[]>('db_schema', { id: c.id }); const l = live.get(c.id); if (l) l.tables = tables; renderTree(); }
    catch (e) { setStatus(errText(e), true); }
  }
  async function toggleReadonly() {
    const c = conn(); if (!c) return;
    if (c.readonly) {
      const ok = await confirmBox(_t('Разрешить изменения?'), _t('Подключение «{name}» будет переоткрыто в режиме записи. Каждое изменение данных всё равно покажет SQL и спросит подтверждение.', { name: c.name }), _t('Разрешить'));
      if (!ok) return;
    }
    c.readonly = !c.readonly; save();
    await dropSubs(c.id);
    await api.invoke('db_disconnect', { id: c.id }); live.delete(c.id);
    await connect(c);
    if (meta) renderResult();
  }

  // ---------- connection dialog ----------
  function editConn(c0?: Conn, presetPath?: string) {
    const isNew = !c0;
    const c: Conn = c0 ? { ...c0 } : { id: uid(), name: '', kind: presetPath ? 'sqlite' : 'postgres', readonly: true, host: 'localhost', port: 5432, ssl: 'prefer', path: presetPath };
    const ov = h('div', { class: 'cdlg-ov' });
    const close = () => { ov.remove(); window.removeEventListener('keydown', key, true); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    window.addEventListener('keydown', key, true);
    const inp = (v: string | number | undefined, ph = '', type = 'text') => h('input', { class: 'pin', value: v == null ? '' : String(v), placeholder: ph, type, spellcheck: false, autocomplete: 'off' });
    const name = inp(c.name, _t('Название'));
    const kind = h('select', { class: 'pin' }, h('option', { value: 'postgres' }, 'PostgreSQL'), h('option', { value: 'sqlite' }, 'SQLite'));
    kind.value = c.kind;
    const path = inp(c.path, _t('C:\\путь\\к\\базе.sqlite'));
    const url = inp('', _t('или вставьте строку: postgres://user:pass@host:5432/db?sslmode=require'));
    const host = inp(c.host, 'host'), port = inp(c.port, '5432', 'number'), user = inp(c.user, 'user');
    const pass = inp('', '', 'password');
    const db = inp(c.database, 'database');
    const ssl = h('select', { class: 'pin' }, ...Object.entries(SSL_LABEL).map(([k, v]) => h('option', { value: k }, v)));
    ssl.value = c.ssl || 'prefer';
    const ro = h('input', { type: 'checkbox', checked: c.readonly });
    const err = h('div', { class: 'dbstatus err' });
    const lab = (t: string, el: HTMLElement) => h('label', { class: 'dbf' }, h('span', {}, t), el);
    const pgBox = h('div', { class: 'dbfs' }, lab(_t('Строка подключения'), url), lab(_t('Сервер'), host), lab(_t('Порт'), port), lab(_t('Пользователь'), user), lab(_t('Пароль'), pass), lab(_t('База'), db), lab('SSL', ssl));
    const sqBox = h('div', { class: 'dbfs' }, lab(_t('Файл базы'), path));
    const sync = () => { pgBox.hidden = kind.value !== 'postgres'; sqBox.hidden = kind.value !== 'sqlite'; };
    kind.addEventListener('change', sync); sync();
    url.addEventListener('input', () => {
      const p = parsePgUrl(url.value); if (!p) return;
      host.value = p.host ?? ''; port.value = String(p.port ?? 5432); user.value = p.user ?? ''; db.value = p.database ?? '';
      if (p.password) pass.value = p.password; if (p.ssl) ssl.value = p.ssl;
      if (!name.value) name.value = `${p.database || p.host}`;
    });
    const hasPass = isNew ? Promise.resolve(false) : api.invoke<boolean>('db_cred_has', { id: c.id });
    void hasPass.then(v => { if (v) pass.placeholder = _t('(сохранён; оставьте пустым, чтобы не менять)'); });
    const okB = h('button', { class: 'btn primary', onclick: async () => {
      err.textContent = '';
      c.kind = kind.value as Kind; c.readonly = ro.checked;
      if (c.kind === 'sqlite') {
        c.path = path.value.trim().replace(/^"|"$/g, '');
        if (!c.path) { err.textContent = _t('Укажите файл базы'); return; }
        c.name = name.value.trim() || c.path.split(/[\\/]/).pop() || 'SQLite';
      } else {
        c.host = host.value.trim() || 'localhost'; c.port = Number(port.value) || 5432; c.user = user.value.trim(); c.database = db.value.trim(); c.ssl = ssl.value;
        c.name = name.value.trim() || `${c.database || c.host}`;
        if (pass.value) { try { await api.invoke('db_cred_set', { id: c.id, secret: pass.value }); } catch (e) { err.textContent = errText(e); return; } }
      }
      const i = st.conns.findIndex(x => x.id === c.id);
      if (i >= 0) { st.conns[i] = c; await dropSubs(c.id); await api.invoke('db_disconnect', { id: c.id }); live.delete(c.id); } else st.conns.push(c);
      save(); close(); renderTree();
      await connect(c);
    } }, _t('Сохранить и подключиться'));
    ov.append(h('div', { class: 'cdlg dbdlg' },
      h('div', { class: 'cdlg-t' }, isNew ? _t('Новое подключение') : _t('Подключение')),
      lab(_t('Название'), name), lab(_t('Тип'), kind), pgBox, sqBox,
      h('label', { class: 'dbchk' }, ro, _t('Только чтение (рекомендуется; изменения можно включить позже)')),
      h('div', { class: 'cdlg-h' }, _t('Пароль хранится в диспетчере учётных данных Windows, а не в файле настроек.')),
      err,
      h('div', { class: 'cdlg-f' }, h('span'), h('div', { class: 'cdlg-b' }, h('button', { class: 'btn', onclick: close }, _t('Отмена')), okB))));
    document.body.append(ov);
    (isNew ? name : pass).focus();
  }

  // ---------- export / import dialog ----------
  function transferDialog() {
    const ov = h('div', { class: 'cdlg-ov' });
    const close = () => { ov.remove(); window.removeEventListener('keydown', key, true); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    window.addEventListener('keydown', key, true);
    const msg = h('div', { class: 'dbstatus' });
    const say = (t: string, err = false) => { msg.textContent = t; msg.classList.toggle('err', err); };
    const withPass = h('input', { type: 'checkbox' });
    const pass = h('input', { class: 'pin', type: 'password', placeholder: _t('Парольная фраза (для шифрования паролей)'), autocomplete: 'off' });
    const file = h('input', { type: 'file', accept: '.json,application/json' });
    const ipass = h('input', { class: 'pin', type: 'password', placeholder: _t('Парольная фраза файла (если пароли были включены)'), autocomplete: 'off' });

    async function doExport() {
      try {
        if (!st.conns.length) { say(_t('Нет подключений для экспорта'), true); return; }
        const out: { miniterm: string; v: number; conns: Conn[]; secrets?: unknown; secrets2?: string } = { miniterm: 'db-connections', v: 1, conns: st.conns };
        if (withPass.checked) {
          if (pass.value.length < 8) { say(_t('Для паролей нужна парольная фраза (от 8 символов)'), true); return; }
          // the passwords are read and encrypted on the Rust side: only the encrypted text comes back to the page
          out.secrets2 = await api.invoke<string>('db_export_secrets', { ids: st.conns.map(c => c.id), pass: pass.value });
        }
        const path = await api.invoke<string>('write_downloads', { name: 'miniterm-db-connections.json', text: JSON.stringify(out, null, 2) });
        say(_t('Сохранено ({n}): {path}', { n: st.conns.length, path }) + '\n' + (withPass.checked ? _t('Пароли зашифрованы вашей фразой — без неё файл их не раскроет.') : _t('Без паролей — их придётся ввести при первом подключении.')));
      } catch (e) { say(errText(e), true); }
    }
    /** token = passwords held by Rust after opening a new-format export: they are applied by id, never read by the page. */
    async function addConns(list: Conn[], secrets: Record<string, string> = {}, token = '') {
      const put = (from: string, to: string) => token ? api.invoke('db_cred_apply', { token, from, to }) : api.invoke('db_cred_set', { id: to, secret: secrets[from] });
      const have = new Set(st.conns.map(connKey)); let added = 0, dup = 0, upd = 0;
      for (const c of list) {
        if (c.kind === 'postgres' && c.user) {
          const e = st.conns.find(x => x.kind === 'postgres' && !x.user && (x.host || '').toLowerCase() === (c.host || '').toLowerCase() && (x.port || 5432) === (c.port || 5432) && (x.database || '').toLowerCase() === (c.database || '').toLowerCase());
          if (e) {
            e.user = c.user; e.folder = c.folder; e.name = c.name; upd++;
            if (secrets[c.id]) await put(c.id, e.id);
            have.add(connKey(e)); continue;
          }
        }
        if (have.has(connKey(c))) { dup++; continue; }
        const oldId = c.id; c.id = uid(); have.add(connKey(c));
        if (secrets[oldId]) await put(oldId, c.id);
        st.conns.push(c); added++;
      }
      save(); renderTree(); renderBar();
      return { added, dup, upd };
    }
    async function doImportFile() {
      try {
        const f = file.files?.[0]; if (!f) { say(_t('Выберите файл .json'), true); return; }
        const j = JSON.parse((await f.text()).replace(/^\uFEFF/, '')) as { miniterm?: string; conns?: Conn[]; secrets?: { salt: string; iv: string; data: string }; secrets2?: string };
        if (j.miniterm !== 'db-connections' || !Array.isArray(j.conns)) {
          if ((j as { connections?: unknown }).connections) { const d = fromDbeaver(JSON.stringify(j)); const r = await addConns(d.conns); say(_t('DBeaver: добавлено {added}, дополнено {upd}, уже были {dup}, пропущено (другие СУБД) {skipped}.', { added: r.added, upd: r.upd, dup: r.dup, skipped: d.skipped }) + ' ' + _t('Логины и пароли из файла не читаются — используйте «Найти и импортировать».')); return; }
          say(_t('Это не файл экспорта MiniTerm и не data-sources.json DBeaver'), true); return;
        }
        let secrets: Record<string, string> = {};
        let token = '';
        if (j.secrets2) {
          if (!ipass.value) { say(_t('В файле есть пароли: введите парольную фразу'), true); return; }
          try { const [tk, ids] = await api.invoke<[string, string[]]>('db_import_secrets', { blob: j.secrets2, pass: ipass.value }); token = tk; for (const id of ids) secrets[id] = '1'; }
          catch { say(_t('Неверная парольная фраза'), true); return; }
        } else if (j.secrets) {
          if (!ipass.value) { say(_t('В файле есть пароли: введите парольную фразу'), true); return; }
          try { secrets = await decryptJson(j.secrets, ipass.value); } catch { say(_t('Неверная парольная фраза'), true); return; }   // older files (made before 0.7.36)
        }
        const r = await addConns(j.conns, secrets, token);
        if (token) void api.invoke('db_import_done', { token }).catch(() => {});
        say(_t('Добавлено {added}, уже были {dup}.', { added: r.added, dup: r.dup }) + ((j.secrets || j.secrets2) ? ' ' + _t('Паролей перенесено: {n}.', { n: Object.keys(secrets).length }) : ' ' + _t('Пароли в файле не передавались.')));
      } catch (e) { say(errText(e), true); }
    }
    async function doDbeaver() {
      try {
        const home = (await api.invoke<string>('downloads_dir')).replace(/[\\/]Downloads$/, '');
        const path = `${home}\\AppData\\Roaming\\DBeaverData\\workspace6\\General\\.dbeaver\\data-sources.json`;
        let text = '';
        try { text = await api.invoke<string>('read_text_file', { path }); }
        catch { say(_t('Файл DBeaver не найден по обычному пути.\nВыберите вручную data-sources.json выше («Импорт из файла»).'), true); return; }
        let creds: Record<string, { user?: string; password?: string }> = {};
        try { creds = await dbeaverCreds(await api.invoke<number[]>('read_file_bytes', { path: path.replace(/data-sources\.json$/, 'credentials-config.json') })); } catch { /* no credentials file */ }
        const d = fromDbeaver(text, creds); const r = await addConns(d.conns, d.secrets);
        const n = Object.keys(d.secrets).length;
        say(_t('DBeaver: добавлено {added}, дополнено {upd}, уже были {dup}, пропущено (другие СУБД) {skipped}.', { added: r.added, upd: r.upd, dup: r.dup, skipped: d.skipped }) + '\n' + (n ? _t('Логины и пароли перенесены: {n}.', { n }) : _t('Логины/пароли прочитать не удалось — введите их при первом подключении.')));
      } catch (e) { say(errText(e), true); }
    }
    ov.append(h('div', { class: 'cdlg dbdlg' },
      h('div', { class: 'cdlg-t' }, _t('Импорт и экспорт подключений')),
      h('div', { class: 'cdlg-h' }, _t('Экспорт')),
      h('label', { class: 'dbchk' }, withPass, _t('Включить пароли (шифруются парольной фразой)')),
      pass,
      h('div', { class: 'prow' }, h('button', { class: 'pbtn on', onclick: () => void doExport() }, _t('Сохранить в «Загрузки»'))),
      h('div', { class: 'cdlg-h' }, _t('Импорт из файла (MiniTerm .json или DBeaver data-sources.json)')),
      file, ipass,
      h('div', { class: 'prow' }, h('button', { class: 'pbtn on', onclick: () => void doImportFile() }, _t('Импортировать'))),
      h('div', { class: 'cdlg-h' }, _t('Импорт из DBeaver (автоматически)')),
      h('div', { class: 'prow' }, h('button', { class: 'pbtn', onclick: () => void doDbeaver() }, _t('Найти и импортировать'))),
      msg,
      h('div', { class: 'cdlg-f' }, h('span'), h('div', { class: 'cdlg-b' }, h('button', { class: 'btn', onclick: close }, _t('Закрыть'))))));
    document.body.append(ov);
  }

  // ---------- sidebar tree ----------
  function renderTree() {
    const keepTop = tree.scrollTop;
    const anc: [HTMLElement, number][] = []; for (let e = side.parentElement; e && e !== document.body; e = e.parentElement) if (e.scrollTop) anc.push([e, e.scrollTop]);
    if (!hdrBox.parentElement) side.append(hdrBox, search, tree);
    const live0 = st.conns.filter(c => isLive(c.id)).length;
    hdrBox.replaceChildren(
      h('div', { class: 'shd' }, h('span', {}, h('span', { innerHTML: ic('database', 14) }), h('span', { class: 'tt' }, _t('БД ({live}/{total})', { live: live0, total: st.conns.length }))),
        h('span', { class: 'prow' }, h('button', { class: 'pbtn', onclick: transferDialog, title: _t('Импорт и экспорт подключений') }, '⇅'), h('button', { class: 'pbtn', onclick: () => editConn(), title: _t('Новое подключение') }, _t('+ Подключение')))));
    tree.replaceChildren();
    if (!st.conns.length) tree.append(h('div', { class: 'sempty' }, _t('Нет подключений. Нажмите «+ Подключение» (SQLite или PostgreSQL).')));
    let shown = 0; const CAP = 600;
    const groups = new Map<string, Conn[]>();
    for (const c of st.conns) { const f = names(c).folder; let g = groups.get(f); if (!g) { g = []; groups.set(f, g); } g.push(c); }
    const dep = (el: HTMLElement, n: number) => { el.style.setProperty('--d', String(n)); return el; };
    const tblHit = (c: Conn, t: TI) => (c.name + ' ' + t.schema + ' ' + t.name).toLowerCase().includes(query) || t.columns.some(x => x.name.toLowerCase().includes(query));
    const renderTables = (c: Conn, tables: TI[], sd: number, flat: boolean, all = false) => {
      const schemas = new Map<string, TI[]>();
      for (const t of tables) {
        if (query && !all && !tblHit(c, t)) continue;
        let a = schemas.get(t.schema); if (!a) { a = []; schemas.set(t.schema, a); } a.push(t);
      }
      const KINDS: [string, string][] = [['table', _t('Таблицы')], ['view', _t('Представления')], ['function', _t('Функции')], ['procedure', _t('Процедуры')]];
      for (const [sn, tabs] of schemas) {
        const skey = `s:${c.id}:${sn}`;
        const sopen = flat || open.has(skey) || (!!query && !all);
        if (!flat) tree.append(dep(h('div', { class: 'dbn schema', onclick: () => { if (open.has(skey)) open.delete(skey); else open.add(skey); renderTree(); } },
          h('span', { class: 'dbarr' }, sopen ? '▾' : '▸'), h('span', { class: 'dbname' }, sn), h('span', { class: 'dbcnt' }, String(tabs.length))), sd));
        if (!sopen) continue;
        const gd = flat ? sd : sd + 1; // depth of group headers
        const kinds = KINDS.filter(([k]) => tabs.some(t => t.kind === k));
        const hdr = !flat || kinds.length > 1;
        for (const [kind, label] of kinds) {
          const items = tabs.filter(t => t.kind === kind);
          const gkey = `g:${c.id}:${sn}:${kind}`;
          // tables are open by default, the rest closed by default
          const gopen = (!!query && !all) || (kind === 'table' ? !closedF.has(gkey) : open.has(gkey));
          if (hdr) tree.append(dep(h('div', { class: 'dbn group', onclick: () => {
            if (kind === 'table') { if (closedF.has(gkey)) closedF.delete(gkey); else closedF.add(gkey); }
            else if (open.has(gkey)) open.delete(gkey); else open.add(gkey);
            renderTree();
          } }, h('span', { class: 'dbarr' }, gopen ? '▾' : '▸'), h('span', { class: 'dbname' }, label), h('span', { class: 'dbcnt' }, String(items.length))), gd));
          if (hdr && !gopen) continue;
          const id0 = hdr ? gd + 1 : gd;
          for (const t of items) {
            if (shown++ > CAP) break;
            if (kind === 'function' || kind === 'procedure') {
              const pn = t.name.slice(0, t.name.indexOf('('));
              tree.append(dep(h('div', { class: 'dbn tbl', title: _t('{name} — клик: вставить вызов в редактор', { name: sn + '.' + t.name }),
                onclick: () => { insertAtCursor(`${qi(sn)}.${qi(pn)}()`); } },
                h('span', { class: 'dbarr' }), h('span', { class: 'dbico fn' }, 'ƒ'), h('span', { class: 'dbname' }, t.name)), id0));
              continue;
            }
            const tkey = `t:${c.id}:${sn}.${t.name}`;
            const topen = open.has(tkey) || (!!query && t.columns.some(x => x.name.toLowerCase().includes(query)) && !(t.name.toLowerCase().includes(query)));
            const cur = meta && meta.conn === c.id && meta.schema === t.schema && meta.table === t.name;
            tree.append(dep(h('div', { class: 'dbn tbl' + (cur ? ' cur' : ''), title: _t('{name} — клик: данные, стрелка: колонки', { name: sn + '.' + t.name }),
              onclick: (ev: Event) => {
                if ((ev.target as HTMLElement).closest('.dbarr,button')) return;
                void openTable(c, t);
              } },
              h('span', { class: 'dbarr', onclick: () => { if (open.has(tkey)) open.delete(tkey); else open.add(tkey); renderTree(); } }, topen ? '▾' : '▸'),
              h('span', { class: 'dbico' + (t.kind === 'view' ? ' view' : '') }, t.kind === 'view' ? '◫' : '▦'),
              h('span', { class: 'dbname' }, t.name),
              h('button', { class: 'x', title: _t('Вставить SELECT в редактор'), innerHTML: '↵', onclick: () => {
                setEditor(`SELECT * FROM ${c.kind === 'sqlite' ? qi(t.name) : qi(t.schema) + '.' + qi(t.name)} LIMIT 100;`);
              } })), id0));
            if (topen) for (const col of t.columns) {
              tree.append(dep(h('div', { class: 'dbn col' + (query && col.name.toLowerCase().includes(query) ? ' hit' : ''), title: _t('{col} — клик: вставить имя в редактор', { col: `${col.name}: ${col.ty}${col.nullable ? '' : ' NOT NULL'}` }),
                onclick: () => insertAtCursor(qi(col.name)) },
                h('span', { class: 'dbname' }, col.name), col.pk ? h('span', { class: 'dbpk', title: _t('Первичный ключ'), innerHTML: ic('key', 11) }) : null, h('span', { class: 'dbty' }, col.ty)), id0 + 1));
            }
          }
        }
      }
    };
    for (const [fname, gconns] of [...groups].sort((a, b) => (a[0] === '' ? -1 : 0) - (b[0] === '' ? -1 : 0))) {
      const fkey = 'f:' + fname; const fopen = !closedF.has(fkey) || !!query;
      if (fname) {
        const nl = gconns.filter(x => isLive(x.id)).length;
        tree.append(dep(h('div', { class: 'dbn folder', title: fname, onclick: () => { if (closedF.has(fkey)) closedF.delete(fkey); else closedF.add(fkey); renderTree(); } },
          h('span', { class: 'dbarr' }, fopen ? '▾' : '▸'), ico('folder', 14, 'dbico'), h('span', { class: 'dbname' }, fname), h('span', { class: 'dbcnt' }, nl ? `${nl}/${gconns.length}` : String(gconns.length))), 0));
      }
      if (!fopen) continue;
      const base = fname ? 1 : 0;
      for (const c of gconns) {
      const l = live.get(c.id);
      const on = !!l?.info;
      const key = 'c:' + c.id;
      const expanded = on && (open.has(key) || !!query);
      const row = h('div', { class: 'dbn conn' + (c.id === st.cur ? ' cur' : ''), title: l?.err ?? (c.kind === 'sqlite' ? (c.path ?? c.name) : `${c.name}
${c.host}:${c.port}`),
        onclick: (ev: Event) => {
          if ((ev.target as HTMLElement).closest('button')) return;
          if (!on) { if (!l?.busy) void connect(c); return; }
          st.cur = c.id; save(); renderBar();
          if (open.has(key)) open.delete(key); else open.add(key);
          renderTree();
        } },
        h('span', { class: 'dbarr' }, on ? (expanded ? '▾' : '▸') : ''),
        h('span', { class: 'dbdot ' + (l?.busy ? 'busy' : on ? 'on' : l?.err ? 'bad' : '') }),
        h('span', { class: 'dbname' }, names(c).title),
        c.kind === 'sqlite' ? h('span', { class: 'dbbadge' }, 'SQLite') : null,
        c.readonly ? null : h('span', { class: 'dbbadge rw', title: _t('Запись разрешена') }, 'RW'),
        h('span', { class: 'dbacts' },
        h('button', { class: 'x', title: _t('Обновить схему'), innerHTML: ic('refresh', 12), onclick: () => { if (on) void refreshSchema(c); else void connect(c); } }),
        on ? h('button', { class: 'x', title: _t('Отключить'), innerHTML: '⏻', onclick: () => void disconnect(c) }) : null,
        h('button', { class: 'x', title: _t('Настройки подключения'), innerHTML: ic('pencil', 12), onclick: () => editConn(c) }),
        h('button', { class: 'x', title: _t('Удалить подключение'), innerHTML: ic('x', 12), onclick: async () => {
          if (!(await confirmBox(_t('Удалить подключение?'), _t('«{name}» будет удалено вместе с сохранённым паролем. Сама база не затрагивается.', { name: c.name }), _t('Удалить')))) return;
          if (on) { await dropSubs(c.id); await api.invoke('db_disconnect', { id: c.id }); }
          await api.invoke('db_cred_del', { id: c.id });
          live.delete(c.id); st.conns = st.conns.filter(x => x.id !== c.id);
          if (st.cur === c.id) st.cur = st.conns.find(x => isLive(x.id))?.id ?? st.conns[0]?.id ?? '';
          save(); renderBar(); renderTree();
        } })));
      tree.append(dep(row, base));
      if (l?.err && !on) tree.append(dep(h('div', { class: 'dberr' }, l.err), base + 1));
      if (!expanded) continue;
      if (c.kind === 'sqlite') { renderTables(c, l!.tables, base + 1, true); continue; }
      const cur0 = l!.dbs?.[0] ?? c.database ?? '';
      const list = l!.dbs && l!.dbs.length > 1 ? l!.dbs.slice(1) : [cur0];
      for (const dn of list) {
        const own = dn === cur0;
        const sc = own ? c : subs.get(c.id + '|' + dn);
        const sl = own ? l : sc ? live.get(sc.id) : undefined;
        const dbMatch = !!query && dn.toLowerCase().includes(query);
        if (query && !dbMatch && !(sl?.info && sl.tables.some(t => tblHit(sc!, t)))) continue;
        const dkey = `d:${c.id}:${dn}`;
        const dopen = !!query ? !!sl?.info : (own ? !closedF.has(dkey) : open.has(dkey));
        tree.append(dep(h('div', { class: 'dbn dbnode', title: dn, onclick: () => {
          if (own) { if (closedF.has(dkey)) closedF.delete(dkey); else closedF.add(dkey); }
          else if (open.has(dkey)) open.delete(dkey);
          else { open.add(dkey); if (!sl?.info) void openSub(c, dn); }
          renderTree();
        } },
          h('span', { class: 'dbarr' }, dopen ? '▾' : '▸'), h('span', { class: 'dbico' }, '⛁'), h('span', { class: 'dbname' }, dn),
          sl?.busy ? h('span', { class: 'dbcnt' }, '…') : null), base + 1));
        if (sl?.err && !sl.info && dopen) tree.append(dep(h('div', { class: 'dberr' }, sl.err), base + 2));
        if (dopen && sc && sl?.info) renderTables(sc, sl.tables, base + 2, false, dbMatch);
      }
    }
  }
    if (shown > CAP) tree.append(h('div', { class: 'sempty' }, _t('Показаны не все совпадения — уточните поиск.')));
    if (query && st.conns.some(c => !isLive(c.id))) tree.append(h('div', { class: 'sempty' }, _t('Поиск идёт только по подключённым базам.')));
    tree.scrollTop = keepTop;
    for (const [e, t] of anc) e.scrollTop = t;
  }

  function setEditor(sql: string) { ensureSql(); editor.value = sql; active.sql = sql; renderTabs(); }
  function insertAtCursor(t: string) { ensureSql(); editor.focus(); editor.setRangeText(t, editor.selectionStart, editor.selectionEnd, 'end'); editor.dispatchEvent(new Event('input')); }

  // ---------- top bar ----------
  function renderBar() {
    if (active.kind === 'sql') active.conn = st.cur; else if (conn(active.conn)) st.cur = active.conn;
    const isSql = active.kind === 'sql';
    runBtn.hidden = saveBtn.hidden = !isSql; connSel.disabled = !isSql;
    connSel.replaceChildren(...[...st.conns, ...subs.values()].filter(c => isLive(c.id)).map(c => h('option', { value: c.id }, `${c.name} (${c.kind === 'sqlite' ? 'SQLite' : 'PG'})`)));
    const c = conn();
    if (c && isLive(c.id)) connSel.value = c.id;
    roBtn.hidden = !c || !isLive(c.id);
    if (c) {
      roBtn.replaceChildren(ico(c.readonly ? 'lock' : 'pencil'), c.readonly ? _t('только чтение') : _t('запись разрешена'));
      roBtn.title = c.readonly ? _t('Нажмите, чтобы разрешить изменения') : _t('Нажмите, чтобы вернуть режим «только чтение»');
      roBtn.classList.toggle('danger', !c.readonly);
    }
    runBtn.disabled = !c || !isLive(c.id);
  }

  // ---------- running queries ----------
  const MUTATING = /(^|;)\s*(insert|update|delete|drop|alter|truncate|create|replace|grant|revoke|vacuum|reindex|attach|detach)\b/i;
  /** The statement under the cursor: bounded by ';' (quotes respected) or the ends of the text. */
  function statementAtCursor(): string {
    const t = editor.value; const pos = editor.selectionStart;
    let start = 0; let q = ''; const bounds: number[] = [];
    for (let i = 0; i < t.length; i++) {
      const ch = t[i];
      if (q) { if (ch === q) q = ''; }
      else if (ch === "'" || ch === '"') q = ch;
      else if (ch === '-' && t[i + 1] === '-') { while (i < t.length && t[i] !== '\n') i++; }
      else if (ch === ';') bounds.push(i);
    }
    let end = t.length;
    for (const b of bounds) { if (b < pos) start = b + 1; else { end = b + 1; break; } }
    return t.slice(start, end).trim();
  }
  async function runEditor(atCursor = false) {
    active.sql = editor.value;
    const c = conn(active.conn) ?? conn();
    if (!c || !isLive(c.id)) { setStatus(_t('Сначала подключитесь к базе (клик по подключению слева).'), true); return; }
    const sel = editor.value.slice(editor.selectionStart, editor.selectionEnd).trim();
    const sql = (atCursor && !sel ? statementAtCursor() : (sel || editor.value)).trim();
    if (!sql) return;
    if (!c.readonly && MUTATING.test(sql)) {
      if (!(await confirmBox(_t('Выполнить изменяющий запрос?'), _t('Подключение «{name}» открыто для записи. Запрос изменит данные или структуру; откатить его после выполнения нельзя.', { name: c.name }), _t('Выполнить'), sql))) return;
    }
    meta = null; page = 0; where = ''; order = null; colf = {};
    await exec(c, sql);
  }
  async function exec(c: Conn, sql: string) {
    const tab = active;
    setStatus(_t('Выполняется…'));
    runBtn.disabled = true;
    let r: QR | null = null; let errMsg = '';
    try { r = await api.invoke<QR>('db_query', { id: c.id, sql, maxRows }); } catch (e) { errMsg = errText(e); }
    if (active !== tab) {
      // the user switched tabs while the query ran: park the result in its own tab
      tab.res = r; tab.edits = new Map(); tab.dels = new Set(); tab.inserts = [];
      tab.status = r ? _t('{n} строк · {ms} мс', { n: r.rows.length, ms: r.ms }) : errMsg; tab.statusErr = !r;
      runBtn.disabled = false; renderTabs(); return;
    }
    // an empty table returns no rows and so no column names: take them from the schema
    if (r && meta && !r.columns.length && !r.rows.length) {
      const ti = live.get(meta.conn)?.tables.find(x => x.schema === meta!.schema && x.name === meta!.table);
      if (ti) { r.columns = ti.columns.map(x => x.name); r.affected = null; }
    }
    try {
      if (!r) throw errMsg;
      res = r;
      edits = new Map(); dels = new Set(); inserts = [];
      const parts: string[] = [];
      if (res.columns.length) parts.push(_t('{n} строк', { n: res.rows.length }) + (res.truncated ? ' ' + _t('(показаны первые {max}; увеличьте лимит или добавьте LIMIT)', { max: maxRows }) : ''));
      else parts.push(_t('Выполнено') + (res.affected != null ? _t(', затронуто строк: {n}', { n: res.affected }) : ''));
      if (res.sets > 1) parts.push(_t('запросов: {n} (показан результат последнего)', { n: res.sets }));
      parts.push(_t('{ms} мс', { ms: res.ms }));
      setStatus(parts.join(' · '));
      if (!res.columns.length && /\b(create|drop|alter)\b/i.test(sql)) void refreshSchema(c);
    } catch (e) {
      res = null; setStatus(errText(e), true);
    }
    runBtn.disabled = false;
    renderResult(); renderTree();
  }
  async function openTable(c: Conn, t: TI) {
    const ex = tabs.find(x => x.kind === 'table' && x.meta && x.meta.conn === c.id && x.meta.schema === t.schema && x.meta.table === t.name);
    if (ex) { activate(ex); return; }
    const nt = newTab('table', t.name, c.id); tabs.push(nt); activate(nt);
    meta = { conn: c.id, schema: t.schema, table: t.name, kind: t.kind, pk: t.columns.filter(x => x.pk).map(x => x.name) };
    await loadPreview();
  }
  const tableRef = (m: Meta) => (conn(m.conn)?.kind === 'sqlite' ? qi(m.table) : qi(m.schema) + '.' + qi(m.table));
  async function loadPreview() {
    if (!meta) return;
    const c = conn(meta.conn); if (!c) return;
    let sql = `SELECT * FROM ${tableRef(meta)}`;
    const conds: string[] = [];
    if (where.trim()) conds.push(`(${where.trim()})`);
    const like = c.kind === 'sqlite' ? 'LIKE' : 'ILIKE';
    for (const [col, v0] of Object.entries(colf)) {
      const v = v0.trim(); if (!v) continue;
      if (v === '\\N') conds.push(`${qi(col)} IS NULL`);
      else if (v.startsWith('=')) conds.push(`CAST(${qi(col)} AS TEXT) = ${lit(v.slice(1))}`);
      else conds.push(`CAST(${qi(col)} AS TEXT) ${like} ${lit('%' + v + '%')}`);
    }
    if (conds.length) sql += ` WHERE ${conds.join(' AND ')}`;
    if (order) sql += ` ORDER BY ${qi(order.col)} ${order.dir}`;
    sql += ` LIMIT ${pageSize} OFFSET ${page * pageSize}`;
    st.cur = c.id; renderBar();
    const tb = active;
    await exec(c, sql);
    if (active === tb) renderTree();
  }
  async function discardPending(): Promise<boolean> {
    if (!pendingCount()) return true;
    return confirmBox(_t('Есть неприменённые изменения'), _t('Если продолжить, они будут потеряны.'), _t('Отбросить'));
  }

  // ---------- result grid + editing ----------
  const pendingCount = () => edits.size + dels.size + inserts.length;
  const editable = () => !!(meta && res && res.columns.length && meta.kind === 'table' && meta.pk.length && !conn(meta.conn)?.readonly && meta.pk.every(k => res!.columns.includes(k)));

  /** The grid takes all the room left below the toolbar, down to the window edge. */
  function fitGrid() {
    if (!grid.isConnected || !grid.offsetParent) return;
    const top = grid.getBoundingClientRect().top;
    grid.style.maxHeight = Math.max(120, window.innerHeight - top - 14 - (parseFloat(document.body.style.paddingBottom) || 0)) + 'px';
  }
  new ResizeObserver(() => fitGrid()).observe(root);
  window.addEventListener('resize', fitGrid);
  function renderResult() {
    renderToolbar(); renderPending(); renderGrid(); fitGrid();
  }

  function renderToolbar() {
    toolbar.replaceChildren();
    if (!res || !res.columns.length) return;
    toolbar.append(meta
      ? h('span', { class: 'dbmode tbl', title: _t('Открыта таблица: страницы, фильтры по колонкам, правка') }, `▦ ${meta.kind === 'view' ? _t('Представление') : _t('Таблица')} ${meta.schema === 'main' ? '' : meta.schema + '.'}${meta.table}`)
      : h('span', { class: 'dbmode qry', title: _t('Результат запроса из редактора') }, _t('⌕ Результат запроса')));
    if (meta) {
      const prev = h('button', { class: 'pbtn', title: _t('Предыдущая страница'), disabled: page === 0, onclick: async () => { if (await discardPending()) { page--; await loadPreview(); } } }, '‹');
      const next = h('button', { class: 'pbtn', title: _t('Следующая страница'), disabled: res.rows.length < pageSize, onclick: async () => { if (await discardPending()) { page++; await loadPreview(); } } }, '›');
      const size = h('select', { class: 'pin small', title: _t('Строк на странице') }, ...[100, 200, 500, 1000].map(n => h('option', { value: String(n) }, String(n))));
      size.value = String(pageSize);
      size.addEventListener('change', async () => { if (await discardPending()) { pageSize = Number(size.value); page = 0; await loadPreview(); } else size.value = String(pageSize); });
      const wh = h('input', { class: 'pin dbwhere', placeholder: _t('WHERE: например  status = \'new\' AND id > 10'), value: where, spellcheck: false });
      wh.addEventListener('keydown', async e => { if (e.key === 'Enter') { if (await discardPending()) { where = wh.value; page = 0; await loadPreview(); } } });
      toolbar.append(prev, h('span', { class: 'dbpg' }, _t('стр. {n}', { n: page + 1 })), next, size, wh,
        h('button', { class: 'pbtn', title: _t('Обновить'), innerHTML: ic('refresh', 12), onclick: async () => { if (await discardPending()) { where = wh.value; await loadPreview(); } } }));
      const nf = Object.values(colf).filter(v => v.trim()).length;
      toolbar.append(h('button', { class: 'pbtn' + (showF ? ' on' : ''), title: _t('Фильтры по колонкам (Ctrl+F)'), onclick: toggleFilters }, nf ? _t('⚲ Фильтры ({n})', { n: nf }) : _t('⚲ Фильтры')));
      if (nf) toolbar.append(h('button', { class: 'pbtn', title: _t('Сбросить все фильтры по колонкам'), onclick: async () => { if (await discardPending()) { colf = {}; page = 0; await loadPreview(); } } }, _t('✕ Сброс')));
      if (editable()) toolbar.append(h('button', { class: 'pbtn', title: _t('Добавить новую строку'), onclick: () => { inserts.push({}); renderResult(); } }, _t('+ Строка')));
      else if (meta.kind === 'table' && !conn(meta.conn)?.readonly && !meta.pk.length) toolbar.append(h('span', { class: 'dbhint' }, _t('Нет первичного ключа — редактирование недоступно')));
      else if (conn(meta.conn)?.readonly) toolbar.append(h('span', { class: 'dbhint' }, _t('Чтение. Для правки: «только чтение» → разрешить')));
    } else {
      const mr = h('select', { class: 'pin small', title: _t('Максимум строк в результате') }, ...[1000, 5000, 20000, 100000].map(n => h('option', { value: String(n) }, String(n))));
      mr.value = String(maxRows);
      mr.addEventListener('change', () => { maxRows = Number(mr.value); });
      toolbar.append(h('span', { class: 'dbhint' }, _t('Лимит строк:')), mr);
      const nf = Object.values(colf).filter(v => v.trim()).length;
      toolbar.append(h('button', { class: 'pbtn' + (showF ? ' on' : ''), title: _t('Фильтры по колонкам среди загруженных строк (Ctrl+F)'), onclick: toggleFilters }, nf ? _t('⚲ Фильтры ({n})', { n: nf }) : _t('⚲ Фильтры')));
      if (nf) toolbar.append(h('button', { class: 'pbtn', title: _t('Сбросить фильтры'), onclick: () => { colf = {}; renderToolbar(); renderGrid(); } }, _t('✕ Сброс')));
    }
    const sp = h('select', { class: 'pin small', title: _t('Разделитель CSV (для русского/украинского Excel — «;»)') }, h('option', { value: ';' }, 'CSV ;'), h('option', { value: ',' }, 'CSV ,'), h('option', { value: '\t' }, 'TSV'));
    sp.value = sep; sp.addEventListener('change', () => { sep = sp.value; });
    toolbar.append(sp,
      h('button', { class: 'pbtn', title: _t('Сохранить результат в папку «Загрузки»'), onclick: () => void exportCsv() }, _t('⭳ В файл')),
      h('button', { class: 'pbtn', title: _t('Скопировать результат в буфер обмена'), onclick: () => { if (res) { api.copy(csvOf(res.columns, res.rows, sep)); setStatus(_t('Скопировано строк: {n}', { n: res.rows.length })); } } }, _t('Копировать')));
  }

  async function exportCsv() {
    if (!res) return;
    const d = new Date(); const p2 = (n: number) => String(n).padStart(2, '0');
    const base = (meta ? meta.table : 'query') + `-${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}`;
    try {
      const path = await api.invoke<string>('write_downloads', { name: base + (sep === '\t' ? '.tsv' : '.csv'), text: csvOf(res.columns, res.rows, sep) });
      setStatus(_t('Сохранено ({n} строк): {path}', { n: res.rows.length, path }));
    } catch (e) { setStatus(errText(e), true); }
  }

  function renderPending() {
    pendBar.replaceChildren();
    const n = pendingCount();
    pendBar.hidden = !n;
    if (!n) { fitGrid(); return; }
    pendBar.append(h('span', { class: 'dbhint' }, _t('Неприменённых изменений: {n}', { n })),
      h('button', { class: 'pbtn on', onclick: () => void applyPending() }, _t('Применить…')),
      h('button', { class: 'pbtn', onclick: () => { edits = new Map(); dels = new Set(); inserts = []; renderResult(); } }, _t('Отменить все')));
  }

  function buildStatements(): string[] {
    if (!meta || !res) return [];
    const t = tableRef(meta);
    const where = (row: (string | null)[]) => meta!.pk.map(k => { const v = row[res!.columns.indexOf(k)]; return v === null ? `${qi(k)} IS NULL` : `${qi(k)} = ${lit(v)}`; }).join(' AND ');
    const out: string[] = [];
    for (const [i, ch] of edits) {
      if (dels.has(i) || !ch.size) continue;
      out.push(`UPDATE ${t} SET ${[...ch].map(([c, v]) => `${qi(c)} = ${lit(v)}`).join(', ')} WHERE ${where(res.rows[i])};`);
    }
    for (const i of dels) out.push(`DELETE FROM ${t} WHERE ${where(res.rows[i])};`);
    for (const ins of inserts) {
      const ks = Object.keys(ins);
      out.push(ks.length ? `INSERT INTO ${t} (${ks.map(qi).join(', ')}) VALUES (${ks.map(k => lit(ins[k])).join(', ')});` : `INSERT INTO ${t} DEFAULT VALUES;`);
    }
    return out;
  }

  async function applyPending() {
    const c = meta && conn(meta.conn); if (!c || !meta) return;
    const stmts = buildStatements();
    if (!stmts.length) return;
    const ok = await confirmBox(_t('Применить изменения?'),
      _t('{n} операций в базе «{name}». Выполнятся одной транзакцией: если любая не пройдёт или затронет не одну строку, откатится всё.', { n: stmts.length, name: c.name }), _t('Применить'), stmts.join('\n'));
    if (!ok) return;
    try {
      const counts = await api.invoke<number[]>('db_exec_tx', { id: c.id, statements: stmts.map(s => s.replace(/;$/, '')), expect: 1 });
      edits = new Map(); dels = new Set(); inserts = [];
      await loadPreview();
      setStatus(_t('Применено операций: {n}', { n: counts.length }));
    } catch (e) { setStatus(_t('Не применено: {err}', { err: errText(e) }), true); }
  }

  function renderGrid() {
    grid.replaceChildren();
    if (!res) return;
    if (!res.columns.length) {
      grid.append(h('div', { class: 'sempty' }, res.affected != null ? _t('Готово. Затронуто строк: {n}', { n: res.affected }) : _t('Готово. Запрос не вернул строк.')));
      return;
    }
    const can = editable();
    const thead = h('tr', {}, h('th', { class: 'idx' }, can ? '' : '#'));
    for (const col of res.columns) {
      const isPk = !!meta?.pk.includes(col);
      const th = h('th', { title: meta ? _t('Клик — сортировка') : _t('Клик — сортировка (среди загруженных строк)'), onclick: async () => {
        if (!meta) { order = order && order.col === col ? { col, dir: order.dir === 'ASC' ? 'DESC' : 'ASC' } : { col, dir: 'ASC' }; renderGrid(); return; }
        if (!(await discardPending())) return;
        order = order && order.col === col ? { col, dir: order.dir === 'ASC' ? 'DESC' : 'ASC' } : { col, dir: 'ASC' };
        page = 0; await loadPreview();
      } }, isPk ? ico('key', 11, 'dbpk') : null, col + (order?.col === col ? (order.dir === 'ASC' ? ' ▲' : ' ▼') : ''));
      thead.append(th);
    }
    const thead2 = (showF || Object.values(colf).some(v => v.trim())) ? h('tr', { class: 'dbfilt' }, h('th', { class: 'idx' }, '⚲')) : null;
    if (thead2) for (const col of res.columns) {
      const fi = h('input', { class: 'dbfi' + (colf[col] ? ' on' : ''), placeholder: _t('фильтр'), value: colf[col] ?? '', spellcheck: false, title: _t('Enter — применить. Текст — «содержит», =текст — точно, \\N — NULL') });
      fi.addEventListener('keydown', async e => {
        if (e.key !== 'Enter') return;
        if (!meta) { if (fi.value.trim()) colf[col] = fi.value; else delete colf[col]; renderToolbar(); renderGrid(); return; }
        if (!(await discardPending())) return;
        if (fi.value.trim()) colf[col] = fi.value; else delete colf[col];
        page = 0; await loadPreview();
      });
      thead2.append(h('th', {}, fi));
    }
    const body = h('tbody');
    const cell = (v: string | null, cls = '') => h('td', { class: cls, title: v ?? 'NULL' }, v === null ? h('span', { class: 'dbnull' }, 'NULL') : v);
    // new rows
    inserts.forEach((ins, ii) => {
      const tr = h('tr', { class: 'dbnew' }, h('td', { class: 'idx' }, h('button', { class: 'x on', title: _t('Убрать новую строку'), innerHTML: ic('x', 12), onclick: () => { inserts.splice(ii, 1); renderResult(); } })));
      for (const col of res!.columns) {
        const inp = h('input', { class: 'dbcell', placeholder: _t('по умолч.'), value: ins[col] === undefined ? '' : ins[col] === null ? '\\N' : ins[col]!, spellcheck: false });
        inp.addEventListener('input', () => { if (inp.value === '') delete ins[col]; else ins[col] = inp.value === '\\N' ? null : inp.value; renderPending(); });
        tr.append(h('td', {}, inp));
      }
      body.append(tr);
    });
    let view = res.rows.map((_, i) => i);
    if (!meta) {
      // query results: sort / filter happen here, on the rows already loaded
      const fl = Object.entries(colf).filter(([, v]) => v.trim()).map(([c, v]) => [res!.columns.indexOf(c), v.trim()] as const).filter(([ci]) => ci >= 0);
      if (fl.length) view = view.filter(i => fl.every(([ci, v]) => {
        const x = res!.rows[i][ci];
        if (v === '\N') return x === null;
        if (v.startsWith('=')) return x === v.slice(1);
        return x !== null && x.toLowerCase().includes(v.toLowerCase());
      }));
      if (order) {
        const oi = res.columns.indexOf(order.col), sg = order.dir === 'ASC' ? 1 : -1;
        view.sort((a, b) => {
          const x = res!.rows[a][oi], y = res!.rows[b][oi];
          if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1; // NULLs last either way
          const nx = Number(x), ny = Number(y);
          return sg * (x.trim() !== '' && y.trim() !== '' && Number.isFinite(nx) && Number.isFinite(ny) ? nx - ny : x.localeCompare(y, undefined, { numeric: true }));
        });
      }
    }
    view.forEach((i, vi) => {
      const row = res!.rows[i];
      const gone = dels.has(i);
      const tr = h('tr', { class: gone ? 'dbdel' : '' });
      tr.append(can
        ? h('td', { class: 'idx' }, h('button', { class: 'x on', title: gone ? _t('Не удалять') : _t('Удалить строку'), innerHTML: gone ? '↩' : ic('x', 12), onclick: () => { if (gone) dels.delete(i); else dels.add(i); renderResult(); } }))
        : h('td', { class: 'idx' }, String(page * pageSize + vi + 1)));
      row.forEach((v0, ci) => {
        const col = res!.columns[ci];
        const ch = edits.get(i);
        const changed = ch?.has(col);
        const v = changed ? ch!.get(col)! : v0;
        const td = cell(v, changed ? 'dbchg' : '');
        if (can && !gone) td.addEventListener('dblclick', () => startEdit(td, i, col, v0));
        tr.append(td);
      });
      body.append(tr);
    });
    grid.append(h('table', {}, thead2 ? h('thead', {}, thead, thead2) : h('thead', {}, thead), body));
  }

  function startEdit(td: HTMLElement, i: number, col: string, orig: string | null) {
    const cur = edits.get(i)?.has(col) ? edits.get(i)!.get(col)! : orig;
    const inp = h('input', { class: 'dbcell', value: cur === null ? '\\N' : cur, spellcheck: false, title: _t('\\N = NULL; Enter — принять; Esc — отмена') });
    td.replaceChildren(inp); td.title = ''; inp.focus(); inp.select();
    let done = false;
    const finish = (ok: boolean) => {
      if (done) return; done = true;
      if (ok) {
        const nv = inp.value === '\\N' ? null : inp.value;
        let m = edits.get(i);
        if (nv === orig) { m?.delete(col); if (m && !m.size) edits.delete(i); }
        else { if (!m) { m = new Map(); edits.set(i, m); } m.set(col, nv); }
      }
      renderResult();
    };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') finish(true); else if (e.key === 'Escape') { e.stopPropagation(); finish(false); } });
    inp.addEventListener('blur', () => finish(true));
  }

  // ---------- start ----------
  void (async () => {
    try {
      const txt = await api.invoke<string>('store_read', { name: STORE });
      if (txt) { const p = JSON.parse(txt) as Partial<Store>; st = { conns: p.conns ?? [], cur: p.cur ?? '', sql: p.sql ?? {}, editorH: p.editorH, scripts: p.scripts ?? [] }; applyH(); }
    } catch { /* first run */ }
    if (!st.cur && st.conns.length) st.cur = st.conns[0].id;
    first.conn = st.cur;
    activate(first, false);
  })();

  return {
    /** Offered before the app closes: every unsaved SQL tab asks to be saved. false = the user cancelled the close. */
    async beforeClose() {
      stash();
      for (const t of tabs.filter(dirty)) {
        activate(t);
        const r = await choose(_t('Запрос не сохранён'), _t('«{title}» изменён и не сохранён. Сохранить перед закрытием?', { title: t.title }), [_t('Сохранить'), _t('Не сохранять'), _t('Отмена')]);
        if (r === 0) { if (!(await saveTab(t))) return false; } else if (r !== 1) return false;
      }
      return true;
    },
    /** A .sqlite/.db file opened from the explorer: add (or reuse) a read-only connection and connect. */
    open(path: string) {
      void (async () => {
        let c = st.conns.find(x => x.kind === 'sqlite' && x.path?.toLowerCase() === path.toLowerCase());
        if (!c) { c = { id: uid(), name: path.split(/[\\/]/).pop() || path, kind: 'sqlite', readonly: true, path }; st.conns.push(c); save(); }
        st.cur = c.id; renderTree();
        if (!isLive(c.id)) await connect(c);
        renderBar();
      })();
    },
  };
}
