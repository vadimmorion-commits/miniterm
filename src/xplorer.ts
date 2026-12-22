// Explorer table mode: a folder as a table (name + optional extension / type / size / created / modified columns),
// sorting, grouping, selection, copy / cut / paste / rename / delete (to the Recycle Bin) / new folder, group operations.
import { invoke } from '@tauri-apps/api/core';
import { t, tErr } from './i18n';
import { ic, fileIcon } from './icons';
import { createQuickBar, pushRecent } from './quick';

type Meta = { name: string; dir: boolean; size: number; created: number; modified: number; hidden?: boolean };
type ColId = 'ext' | 'type' | 'size' | 'created' | 'modified';
type SortKey = 'name' | ColId;
type Group = 'none' | 'type' | 'ext';
type View = 'details' | 'list' | 'icons' | 'large';
type Prefs = { views: Record<string, View>; cols: Record<ColId, boolean>; sort: SortKey; asc: boolean; group: Group; prev: boolean; prevH: number; hidden: boolean; dirSize: boolean };
type Prev = { kind: 'text' | 'table' | 'image' | 'bin'; data: string; text: string; rows: string[][]; note: string };
type CtxItem = { label: string; hint?: string; off?: boolean; run: () => void };

export type PanelApi = { setDir: (p: string) => void; dir: () => string; load: () => Promise<void>; focus: () => void; reveal: (name: string) => void; layout: () => void; host: HTMLElement };
export type XCtx = {
  root: () => string;
  setRoot: (p: string) => void;
  cd: (p: string) => void;
  insert: (p: string) => void;
  open: (p: string) => boolean; // built-in viewer (tools panel), false if none
  sysOpen: (p: string) => void; // default Windows program, like a double click in Explorer
  dual: () => boolean; // two-panel mode
  toggleDual: () => void;
  other: () => PanelApi | null; // the second panel in two-panel mode
  confirm: (title: string, text: string, ok: string) => Promise<boolean>;
  menu: (x: number, y: number, items: CtxItem[]) => void;
  copy: (text: string) => void;
};

const KEY = 'miniterm.xp.v1';
const COLS: { id: ColId; label: string; w: string }[] = [
  { id: 'ext', label: 'Расширение', w: '64px' },
  { id: 'type', label: 'Тип', w: '96px' },
  { id: 'size', label: 'Размер', w: '72px' },
  { id: 'created', label: 'Создан', w: '118px' },
  { id: 'modified', label: 'Изменён', w: '118px' },
];
const prefs: Prefs = { views: {}, cols: { ext: false, type: false, size: true, created: false, modified: true }, sort: 'name', asc: true, group: 'none', prev: true, prevH: 200, hidden: true, dirSize: false };
const dirSizes = new Map<string, { v: number; t: number }>(); // folder size cache (60 s)
try { const j = JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<Prefs>; Object.assign(prefs, j, { cols: { ...prefs.cols, ...(j.cols ?? {}) }, views: { ...(j.views ?? {}) } }); } catch { /* ignore */ }
const savePrefs = () => { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* ignore */ } };

const TYPES: [string, string[]][] = [
  ['Изображение', ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp', 'svg', 'ico', 'tif', 'tiff', 'heic']],
  ['Видео', ['mp4', 'mkv', 'avi', 'mov', 'wmv', 'webm']],
  ['Аудио', ['mp3', 'wav', 'flac', 'ogg', 'm4a', 'aac']],
  ['Архив', ['zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz']],
  ['Документ', ['doc', 'docx', 'pdf', 'odt', 'rtf', 'ppt', 'pptx']],
  ['Таблица', ['xls', 'xlsx', 'csv', 'ods', 'tsv', 'parquet']],
  ['Текст', ['txt', 'md', 'log', 'ini', 'cfg', 'conf']],
  ['Код', ['ts', 'js', 'jsx', 'tsx', 'rs', 'py', 'go', 'java', 'cs', 'c', 'h', 'cpp', 'hpp', 'html', 'css', 'json', 'xml', 'yml', 'yaml', 'toml', 'sql', 'ps1', 'sh', 'bat', 'cmd']],
  ['Программа', ['exe', 'msi', 'dll', 'lnk']],
];
const extOf = (m: Meta) => { if (m.dir) return ''; const i = m.name.lastIndexOf('.'); return i > 0 ? m.name.slice(i + 1).toLowerCase() : ''; };
const typeOf = (m: Meta) => {
  if (m.dir) return 'Папка';
  const e = extOf(m);
  return TYPES.find(([, l]) => l.includes(e))?.[0] ?? (e ? 'Файл' : 'Файл');
};
const stemOf = (m: Meta) => { if (m.dir) return m.name; const i = m.name.lastIndexOf('.'); return i > 0 ? m.name.slice(0, i) : m.name; };
const fmtSize = (n: number) => n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(n < 10485760 ? 1 : 0)} MB` : `${(n / 1073741824).toFixed(1)} GB`;
const p2 = (n: number) => String(n).padStart(2, '0');
const fmtDate = (ms: number) => { if (!ms) return ''; const d = new Date(ms); return `${p2(d.getDate())}.${p2(d.getMonth() + 1)}.${d.getFullYear()} ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
const join = (a: string, b: string) => a.replace(/[\\/]+$/, '') + '\\' + b;

// clipboard and drag state are shared by all panels (copy in one panel, paste in the other)
let clip: { paths: string[]; cut: boolean } | null = null;
const panels = new Set<PanelApi>();

const RU = "йцукенгшщзхъфывапролджэячсмитьбю", EN = "qwertyuiop[]asdfghjkl;'zxcvbnm,.";
function swapLayout(v: string, toEn: boolean): string {
  const from = toEn ? RU : EN, to = toEn ? EN : RU;
  return Array.from(v).map(c => { const i = from.indexOf(c); return i >= 0 ? to[i] : c; }).join('');
}

export function createPanel(host: HTMLElement, ctx: XCtx): PanelApi {
  host.classList.add('xpanel');
  host.innerHTML = '<div class="xqrow"></div><div class="xpath"><input class="xpi" spellcheck="false" autocomplete="off" /></div><div class="xpfilter"><input class="xpq" spellcheck="false" /></div><div class="xpBar"></div><div class="xpHead"></div><div class="xpList"></div><div class="xpSplit"></div><div class="xpPrev"></div><div class="xpStat"></div>';
  const q = <T extends HTMLElement>(c: string) => host.querySelector<T>('.' + c)!;
  const $path = q<HTMLInputElement>('xpi');
  const $q = q<HTMLInputElement>('xpq');
  const $bar = q('xpBar');
  const $head = q('xpHead');
  const $list = q('xpList');
  const $stat = q('xpStat');
  const $split = q('xpSplit');
  const $prev = q('xpPrev');
  const qb = createQuickBar({ cur: () => dir, go: p => ctx.setRoot(p), menu: ctx.menu, other: p => { const o = ctx.other(); if (o) { /* the other panel opens it */ o.setDir(p); } } });
  q('xqrow').append(qb.el);
  $path.title = t('Путь: вставьте путь к папке или файлу и нажмите Enter');
  $q.placeholder = t('Фильтр по имени…');
  $split.title = t('Потяните, чтобы изменить высоту просмотра');
  const visible = () => host.offsetParent !== null;
  // each panel has its own view mode (details / list / icons / large icons), keyed by the panel's host id
  const VIEWS: View[] = ['details', 'list', 'icons', 'large'];
  const view = (): View => { const v = prefs.views[host.id || 'x']; return VIEWS.includes(v) ? v : 'details'; };
  const setView = (v: View) => { prefs.views[host.id || 'x'] = v; savePrefs(); draw(); };

  let dir = '';
  let all: Meta[] = [];
  let rows: Meta[] = []; // what is shown, in order (selection ranges follow it)
  const sel = new Set<string>();
  let anchor = '';
  let cursor = ''; // the moving end of a Shift selection (the anchor stays)
  let cursorAnchor = '';
  let token = 0;
  let err = '';
  let pendingSel = '';
  const hist: string[] = [];
  let hi = -1;
  let histNav = false;
  let prevTok = 0, prevT = 0;
  let typed = '', typedT = 0;

  const full = (m: Meta) => join(dir, m.name);
  const picked = () => rows.filter(m => sel.has(m.name));
  const say = (s: string, bad = false) => { $stat.textContent = s; $stat.classList.toggle('bad', bad); };
  // an error stays in the status line for a few seconds: the reload that follows a failed operation redraws the status and used to wipe it at once
  let keepErr = { text: '', until: 0 };
  const fail = (e: unknown) => { const text = tErr(e); keepErr = { text, until: Date.now() + 6000 }; say(text, true); };

  function gridCols(): string {
    return ['minmax(120px,1fr)', ...COLS.filter(c => prefs.cols[c.id]).map(c => c.w)].join(' ');
  }

  function sorted(): Meta[] {
    const f = $q.value.trim().toLowerCase();
    const vis = prefs.hidden ? all : all.filter(m => !m.hidden);
    const list = f ? vis.filter(m => m.name.toLowerCase().includes(f)) : vis.slice();
    const k = prefs.sort, s = prefs.asc ? 1 : -1;
    const cmpName = (a: Meta, b: Meta) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
    list.sort((a, b) => {
      if (a.dir !== b.dir && (k === 'name' || k === 'ext' || k === 'type')) return a.dir ? -1 : 1; // folders first when sorting by name/type; by date/size they mix in
      let r = 0;
      if (k === 'name') r = cmpName(a, b);
      else if (k === 'ext') r = extOf(a).localeCompare(extOf(b)) || cmpName(a, b);
      else if (k === 'type') r = typeOf(a).localeCompare(typeOf(b)) || cmpName(a, b);
      else if (k === 'size') r = (a.dir && !prefs.dirSize ? -1 : a.size) - (b.dir && !prefs.dirSize ? -1 : b.size) || cmpName(a, b);
      else r = (a[k] - b[k]) || cmpName(a, b);
      return r * s;
    });
    return list;
  }

  function drawBar() {
    const btn = (icon: string, title: string, on: (ev: MouseEvent) => void, off = false) => {
      const b = document.createElement('button'); b.className = 'ib sm'; b.title = title; b.disabled = off; b.innerHTML = ic(icon, 14); b.onclick = on; return b;
    };
    const n = sel.size;
    const sp = document.createElement('span'); sp.className = 'grow';
    $bar.replaceChildren(
      btn('arrow-left', t('Назад (Alt+←)'), () => nav(-1), hi <= 0),
      btn('arrow-right', t('Вперёд (Alt+→)'), () => nav(1), hi >= hist.length - 1),
      btn('arrow-up', t('На уровень вверх (Backspace)'), () => ctx.setRoot(parent(dir)), false),
      btn('refresh', t('Обновить'), () => void load(), false),
      btn('copy', t('Копировать (Ctrl+C)'), () => doCopy(false), !n),
      btn('scissors', t('Вырезать (Ctrl+X)'), () => doCopy(true), !n),
      btn('clipboard', t('Вставить (Ctrl+V)'), () => void doPaste(), !clip),
      btn('pencil', t('Переименовать (F2)'), () => startRename(), n !== 1),
      btn('trash', t('Удалить в корзину (Del)'), () => void doDelete(), !n),
      btn('folder-plus', t('Новая папка (F7)'), () => void doMkdir()),
      ...(ctx.dual() ? [
        btn('copy-to', t('Копировать в другую панель (F5)'), () => void xfer(false), !n),
        btn('move-to', t('Переместить в другую панель (F6)'), () => void xfer(true), !n),
      ] : []),
      sp,
      btn('eye', t('Просмотр файла'), () => { prefs.prev = !prefs.prev; savePrefs(); applyPrev(); drawBar(); if (prefs.prev) void showPrev(); ctx.other()?.layout(); }, false),
      btn('panel-left', ctx.dual() ? t('Один экран') : t('Два экрана'), () => ctx.toggleDual(), false),
      btn('layout-grid', t('Вид'), ev => viewMenu(ev), false),
      btn('columns', t('Колонки'), ev => colsMenu(ev), false),
    );
  }

  function colsMenu(ev: MouseEvent) {
    const items: CtxItem[] = [{ label: '✓ ' + t('Название'), off: true, run: () => { /* mandatory */ } }];
    const gl: [Group, string][] = [['none', 'Без группировки'], ['type', 'По типу'], ['ext', 'По расширению']];
    for (const c of COLS) items.push({ label: (prefs.cols[c.id] ? '✓ ' : '    ') + t(c.label), run: () => { prefs.cols[c.id] = !prefs.cols[c.id]; savePrefs(); draw(); } });
    items.push({ label: (prefs.hidden ? '✓ ' : '    ') + t('Скрытые файлы и папки'), run: () => { prefs.hidden = !prefs.hidden; savePrefs(); draw(); } });
    items.push({ label: (prefs.dirSize ? '✓ ' : '    ') + t('Размеры папок'), run: () => { prefs.dirSize = !prefs.dirSize; savePrefs(); if (prefs.dirSize) prefs.cols.size = true; draw(); void calcDirs(); } });
    for (const [v, l] of gl) items.push({ label: (prefs.group === v ? '● ' : '    ') + t(l), run: () => { prefs.group = v; savePrefs(); draw(); } });
    const r = (ev.currentTarget as HTMLElement).getBoundingClientRect();
    ctx.menu(r.left, r.bottom + 2, items);
  }

  function drawHead() {
    host.style.setProperty('--xcols', gridCols());
    host.style.setProperty('--xminw', 120 + COLS.filter(c => prefs.cols[c.id]).reduce((a, c) => a + parseInt(c.w) + 8, 0) + 16 + 'px');
    const mk = (id: SortKey, label: string) => {
      const d = document.createElement('div'); d.className = 'xh' + (prefs.sort === id ? ' on' : '') + (id === 'size' ? ' r' : '');
      d.textContent = t(label) + (prefs.sort === id ? (prefs.asc ? ' ▲' : ' ▼') : '');
      d.onclick = () => { if (prefs.sort === id) prefs.asc = !prefs.asc; else { prefs.sort = id; prefs.asc = !(id === 'size' || id === 'created' || id === 'modified'); } savePrefs(); draw(); };
      return d;
    };
    $head.replaceChildren(mk('name', 'Название'), ...COLS.filter(c => prefs.cols[c.id]).map(c => mk(c.id, c.label)));
    $head.oncontextmenu = ev => { ev.preventDefault(); colsMenu({ currentTarget: { getBoundingClientRect: () => ({ left: ev.clientX, bottom: ev.clientY - 2 }) } } as unknown as MouseEvent); };
  }

  function cell(text: string, cls = ''): HTMLElement { const d = document.createElement('div'); d.className = 'xc ' + cls; d.textContent = text; return d; }

  function drawRow(m: Meta): HTMLElement {
    const r = document.createElement('div');
    r.className = 'xr' + (sel.has(m.name) ? ' sel' : '') + (clip?.cut && clip.paths.includes(full(m)) ? ' cut' : '');
    r.dataset.n = m.name;
    const vw = view();
    const isz = vw === 'large' ? 48 : vw === 'icons' ? 32 : 14;
    const nm = document.createElement('div'); nm.className = 'xc xn' + (m.dir ? ' dir' : '');
    nm.innerHTML = m.dir ? ic('folder', isz) : fileIcon(m.name, isz);
    const lab = document.createElement('span'); lab.textContent = vw === 'details' && prefs.cols.ext ? stemOf(m) : m.name; nm.append(lab);
    nm.title = vw === 'details' ? m.name : m.name + (m.dir ? '' : '\n' + fmtSize(m.size)) + (m.modified ? '\n' + fmtDate(m.modified) : '');
    r.append(nm);
    if (prefs.cols.ext) r.append(cell(extOf(m)));
    if (prefs.cols.type) r.append(cell(t(typeOf(m))));
    if (prefs.cols.size) r.append(cell(m.dir ? (prefs.dirSize ? (dirSizes.has(full(m)) ? fmtSize(m.size) : '…') : '') : fmtSize(m.size), 'r xs'));
    if (prefs.cols.created) r.append(cell(fmtDate(m.created)));
    if (prefs.cols.modified) r.append(cell(fmtDate(m.modified)));
    r.dataset.d = m.dir ? '1' : '0';
    r.onmousedown = ev => startDrag(ev, m);
    r.onclick = ev => { if (!dragged) select(m, ev); };
    r.ondblclick = () => openItem(m);
    r.oncontextmenu = ev => { ev.preventDefault(); if (!sel.has(m.name)) { sel.clear(); sel.add(m.name); anchor = m.name; refreshSel(); } rowMenu(ev.clientX, ev.clientY, m); };
    return r;
  }

  function applyView() {
    const v = view();
    for (const x of VIEWS) $list.classList.toggle('xv-' + x, x === v);
    host.dataset.view = v;
  }

  function viewMenu(ev: MouseEvent) {
    const v = view();
    const items: CtxItem[] = [];
    const vl: [View, string][] = [['details', 'Подробно'], ['list', 'Список'], ['icons', 'Значки'], ['large', 'Крупные значки']];
    for (const [k, l] of vl) items.push({ label: (v === k ? '● ' : '    ') + t(l), run: () => setView(k) });
    const sl: [SortKey, string][] = [['name', 'Название'], ['ext', 'Расширение'], ['type', 'Тип'], ['size', 'Размер'], ['modified', 'Изменён'], ['created', 'Создан']];
    for (const [k, l] of sl) items.push({ label: (prefs.sort === k ? (prefs.asc ? '▲ ' : '▼ ') : '    ') + t('Сортировка') + ': ' + t(l), run: () => { if (prefs.sort === k) prefs.asc = !prefs.asc; else { prefs.sort = k; prefs.asc = !(k === 'size' || k === 'created' || k === 'modified'); } savePrefs(); draw(); } });
    const r = (ev.currentTarget as HTMLElement).getBoundingClientRect();
    ctx.menu(r.left, r.bottom + 2, items);
  }

  function draw() {
    applyView();
    drawBar(); drawHead();
    rows = sorted();
    const frag = document.createDocumentFragment();
    if (err) { const e = document.createElement('div'); e.className = 'xempty bad'; e.textContent = err; frag.append(e); }
    else if (!rows.length) { const e = document.createElement('div'); e.className = 'xempty'; e.textContent = all.length ? t('Ничего не найдено') : t('Папка пуста'); frag.append(e); }
    let lastG = '';
    const gname = (m: Meta) => m.dir ? t('Папки') : prefs.group === 'type' ? t(typeOf(m)) : (extOf(m) ? '.' + extOf(m) : t('Без расширения'));
    const counts = new Map<string, number>();
    if (prefs.group !== 'none') for (const m of rows) counts.set(gname(m), (counts.get(gname(m)) ?? 0) + 1);
    for (const m of rows) {
      if (prefs.group !== 'none') {
        const g = gname(m);
        if (g !== lastG) {
          lastG = g;
          const n = counts.get(g) ?? 0;
          const h = document.createElement('div'); h.className = 'xg'; h.textContent = `${g} · ${n}`; frag.append(h);
        }
      }
      frag.append(drawRow(m));
    }
    $list.replaceChildren(frag);
    updStat(); schedulePrev();
  }

  function updStat() {
    if (keepErr.text && Date.now() < keepErr.until) { say(keepErr.text, true); return; }
    const ps = picked();
    const total = ps.filter(m => !m.dir || prefs.dirSize).reduce((a, m) => a + m.size, 0);
    say(ps.length ? t('Выбрано: {n} из {all}', { n: ps.length, all: rows.length }) + (total ? ' · ' + fmtSize(total) : '') : t('Элементов: {n}', { n: rows.length }) + (clip ? ' · ' + (clip.cut ? t('вырезано') : t('скопировано')) + ': ' + clip.paths.length : ''));
  }

  function refreshSel() {
    for (const r of Array.from($list.querySelectorAll<HTMLElement>('.xr'))) r.classList.toggle('sel', sel.has(r.dataset.n ?? ''));
    drawBar(); updStat(); schedulePrev();
  }

  function select(m: Meta, ev: MouseEvent) {
    $list.focus();
    if (ev.shiftKey && anchor) {
      const a = rows.findIndex(x => x.name === anchor), b = rows.findIndex(x => x.name === m.name);
      cursor = m.name; cursorAnchor = anchor;
      if (a >= 0 && b >= 0) { if (!ev.ctrlKey) sel.clear(); for (let i = Math.min(a, b); i <= Math.max(a, b); i++) sel.add(rows[i].name); }
    } else if (ev.ctrlKey || ev.metaKey) {
      if (sel.has(m.name)) sel.delete(m.name); else sel.add(m.name);
      anchor = m.name;
    } else { sel.clear(); sel.add(m.name); anchor = m.name; }
    refreshSel();
  }

  function openItem(m: Meta) {
    const p = full(m);
    if (m.dir) { ctx.setRoot(p); return; }
    ctx.sysOpen(p);
  }

  function rowMenu(x: number, y: number, m: Meta) {
    const n = sel.size;
    ctx.menu(x, y, [
      { label: t('Открыть'), hint: 'Enter', run: () => openItem(m) },
      { label: t('Открыть во встроенном просмотре'), off: m.dir || n !== 1, run: () => { if (!ctx.open(full(m))) say(t('Для этого типа файла нет встроенного просмотра'), true); } },
      { label: t('Вставить путь в терминал'), off: n !== 1, run: () => ctx.insert(full(m)) },
      { label: t('cd в терминале'), off: !m.dir || n !== 1, run: () => ctx.cd(full(m)) },
      { label: t('Копировать'), hint: 'Ctrl+C', run: () => doCopy(false) },
      { label: t('Вырезать'), hint: 'Ctrl+X', run: () => doCopy(true) },
      { label: t('Вставить'), hint: 'Ctrl+V', off: !clip, run: () => void doPaste(m.dir && n === 1 ? full(m) : undefined) },
      { label: t('Переименовать'), hint: 'F2', off: n !== 1, run: () => startRename() },
      { label: t('Копировать путь'), run: () => ctx.copy(picked().map(full).join('\n')) },
      { label: t('Удалить в корзину'), hint: 'Del', run: () => void doDelete() },
    ]);
  }

  function doCopy(cut: boolean) {
    const ps = picked(); if (!ps.length) return;
    clip = { paths: ps.map(full), cut };
    draw();
  }

  async function doPaste(into?: string) {
    if (!clip) return;
    const c = clip, target = into ?? dir;
    try {
      const made = await invoke<string[]>('fs_transfer', { srcs: c.paths, dest: target, mv: c.cut });
      if (c.cut) clip = null;
      await load();
      if (target === dir) { sel.clear(); for (const p of made) sel.add(p.slice(p.lastIndexOf('\\') + 1)); refreshSel(); }
      say(t(c.cut ? 'Перемещено: {n}' : 'Скопировано: {n}', { n: made.length }));
    } catch (e) { fail(e); await load(); }
  }

  async function doDelete(forever = false) {
    const ps = picked(); if (!ps.length) return;
    const names = ps.slice(0, 8).map(m => m.name).join('\n') + (ps.length > 8 ? '\n…' : '');
    if (!await ctx.confirm(forever ? t('Удалить НАВСЕГДА ({n})?', { n: ps.length }) : t('Удалить в корзину ({n})?', { n: ps.length }), names + (forever ? '\n\n' + t('Это нельзя отменить.') : ''), t('Удалить'))) return;
    try { await invoke(forever ? 'fs_delete' : 'fs_trash', { paths: ps.map(full) }); sel.clear(); await load(); say(forever ? t('Удалено: {n}', { n: ps.length }) : t('Удалено в корзину: {n}', { n: ps.length })); }
    catch (e) { fail(e); await load(); }
  }

  async function doMkdir() {
    try {
      const p = await invoke<string>('fs_mkdir', { dir, name: t('Новая папка') });
      await load();
      sel.clear(); sel.add(p.slice(p.lastIndexOf('\\') + 1)); anchor = p.slice(p.lastIndexOf('\\') + 1); refreshSel();
      startRename();
    } catch (e) { fail(e); }
  }

  function startRename() {
    const ps = picked(); if (ps.length !== 1) return;
    const m = ps[0];
    const row = Array.from($list.querySelectorAll<HTMLElement>('.xr')).find(r => r.dataset.n === m.name);
    const lab = row?.querySelector('.xn span') as HTMLElement | null;
    if (!row || !lab) return;
    row.scrollIntoView({ block: 'nearest' });
    const inp = document.createElement('input'); inp.className = 'xren'; inp.value = m.name;
    lab.replaceWith(inp); inp.focus();
    const dot = m.dir ? -1 : m.name.lastIndexOf('.');
    inp.setSelectionRange(0, dot > 0 ? dot : m.name.length);
    let done = false;
    const finish = async (ok: boolean) => {
      if (done) return; done = true;
      const v = inp.value.trim();
      if (ok && v && v !== m.name) {
        try { const np = await invoke<string>('fs_rename', { path: full(m), newName: v }); await load(); const nn = np.slice(np.lastIndexOf('\\') + 1); sel.clear(); sel.add(nn); anchor = nn; refreshSel(); }
        catch (e) { fail(e); draw(); }
      } else draw();
      $list.focus();
    };
    inp.onkeydown = ev => { ev.stopPropagation(); if (ev.key === 'Enter') void finish(true); else if (ev.key === 'Escape') void finish(false); };
    inp.onblur = () => void finish(true);
    inp.onclick = ev => ev.stopPropagation();
    inp.ondblclick = ev => ev.stopPropagation();
  }

  $list.tabIndex = 0;
  const onListKey = (ev: KeyboardEvent) => {
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes((ev.target as HTMLElement).tagName)) return;
    const k = ev.key, c = ev.ctrlKey || ev.metaKey;
    const idx = Math.max(0, rows.findIndex(x => x.name === (cursor && cursorAnchor === anchor ? cursor : anchor)));
    const go = (i: number) => {
      const m = rows[Math.max(0, Math.min(rows.length - 1, i))]; if (!m) return;
      if (!ev.shiftKey) sel.clear();
      if (ev.shiftKey) { const a = rows.findIndex(x => x.name === anchor); sel.clear(); for (let j = Math.min(a < 0 ? 0 : a, i); j <= Math.max(a < 0 ? 0 : a, i); j++) sel.add(rows[Math.max(0, Math.min(rows.length - 1, j))].name); }
      else { sel.add(m.name); anchor = m.name; }
      cursor = m.name; cursorAnchor = anchor;
      refreshSel();
      Array.from($list.querySelectorAll<HTMLElement>('.xr')).find(r => r.dataset.n === m.name)?.scrollIntoView({ block: 'nearest' });
    };
    let handled = true;
    const kl = k.toLowerCase();
    const vw = view();
    // in the grid views Up/Down move a whole row, in the list view Left/Right move a whole column: nearest item in that direction
    const geo = (dx: number, dy: number): number => {
      const els = Array.from($list.querySelectorAll<HTMLElement>('.xr'));
      const cur = els[idx]; if (!cur) return idx;
      const c = cur.getBoundingClientRect(), cx = c.left + c.width / 2, cy = c.top + c.height / 2;
      let best = -1, bs = Infinity;
      for (let j = 0; j < els.length; j++) {
        if (j === idx) continue;
        const r = els[j].getBoundingClientRect(), x = r.left + r.width / 2 - cx, y = r.top + r.height / 2 - cy;
        const prim = dx ? x * dx : y * dy;
        if (prim < 8) continue;
        const s = prim + 4 * (dx ? Math.abs(y) : Math.abs(x));
        if (s < bs) { bs = s; best = j; }
      }
      return best < 0 ? idx : best;
    };
    if (vw !== 'details' && !ev.altKey && (k === 'ArrowLeft' || k === 'ArrowRight')) {
      const d = k === 'ArrowLeft' ? -1 : 1;
      go(!anchor ? 0 : vw === 'list' ? geo(d, 0) : idx + d);
    }
    else if ((vw === 'icons' || vw === 'large') && !ev.altKey && (k === 'ArrowUp' || k === 'ArrowDown')) go(!anchor ? 0 : geo(0, k === 'ArrowUp' ? -1 : 1));
    else if (k === 'ArrowDown') go(anchor ? idx + 1 : 0);
    else if (k === 'ArrowUp' && !ev.altKey) go(anchor ? idx - 1 : 0);
    else if (k === 'PageDown') go(idx + 10);
    else if (k === 'PageUp') go(idx - 10);
    else if (k === 'Home') go(0);
    else if (k === 'End') go(rows.length - 1);
    else if (k === 'Enter') { const ps = picked(); if (ps.length === 1) openItem(ps[0]); else for (const m of ps) if (!m.dir) ctx.sysOpen(full(m)); }
    else if (k === 'Backspace' || (ev.altKey && k === 'ArrowUp')) ctx.setRoot(parent(dir));
    else if (ev.altKey && k === 'ArrowLeft') nav(-1);
    else if (ev.altKey && k === 'ArrowRight') nav(1);
    else if (k === 'F5') { if (ctx.dual()) void xfer(false); else void load(); }
    else if (k === 'F6' && ctx.dual()) void xfer(true);
    else if (k === 'Tab' && ctx.dual()) ctx.other()?.focus();
    else if (k === 'F2') startRename();
    else if (k === 'F7' || (c && ev.shiftKey && kl === 'n')) void doMkdir();
    else if (k === 'F4' || (c && kl === 'l') || (ev.altKey && kl === 'd')) { $path.focus(); $path.select(); }
    else if (k === 'F3' || (c && kl === 'f')) { $q.focus(); $q.select(); }
    else if (k === 'Delete') { if (ev.shiftKey) void doDelete(true); else void doDelete(); }
    else if (c && ev.shiftKey && kl === 'c') ctx.copy(picked().map(full).join('\n'));
    else if (c && kl === 'a') { sel.clear(); for (const m of rows) sel.add(m.name); refreshSel(); }
    else if (c && kl === 'i') { const was = new Set(sel); sel.clear(); for (const m of rows) if (!was.has(m.name)) sel.add(m.name); refreshSel(); }
    else if (c && kl === 'c') doCopy(false);
    else if (c && kl === 'x') doCopy(true);
    else if (c && kl === 'v') void doPaste();
    else if (k === 'Escape') { sel.clear(); refreshSel(); }
    else if (k.length === 1 && !c && !ev.altKey && k !== ' ') {
      // type the first letters of a name: jump to it
      const now = Date.now(); typed = now - typedT > 900 ? k.toLowerCase() : typed + k.toLowerCase(); typedT = now;
      // the same keys in the other layout (typed "ф" instead of "a" and vice versa)
      // the same letter pressed again = next name with that letter (as in Windows)
      if (typed.length > 1 && Array.from(typed).every(ch => ch === typed[0])) {
        const ch = typed[0], chs = [ch, swapLayout(ch, true), swapLayout(ch, false)];
        const hits = rows.map((m, j) => j).filter(j => chs.some(a => rows[j].name.toLowerCase().startsWith(a)));
        if (hits.length) {
          const cur = rows.findIndex(m => m.name === anchor);
          const nx = hits.find(j => j > cur) ?? hits[0];
          typed = ch;
          sel.clear(); sel.add(rows[nx].name); anchor = rows[nx].name; cursor = anchor; cursorAnchor = anchor; refreshSel();
          Array.from($list.querySelectorAll<HTMLElement>('.xr')).find(r => r.dataset.n === rows[nx].name)?.scrollIntoView({ block: 'nearest' });
          say(t('Поиск') + ': ' + ch + ` (${hits.indexOf(nx) + 1}/${hits.length})`);
          ev.preventDefault(); ev.stopPropagation(); return;
        }
      }
      const alts = [typed, swapLayout(typed, true), swapLayout(typed, false)].filter((v, j, a) => a.indexOf(v) === j);
      let i = rows.findIndex(m => alts.some(a => m.name.toLowerCase().startsWith(a)));
      if (i < 0) i = rows.findIndex(m => alts.some(a => m.name.toLowerCase().includes(a)));
      say(t('Поиск') + ': ' + typed, i < 0);
      if (i >= 0) { sel.clear(); sel.add(rows[i].name); anchor = rows[i].name; refreshSel(); Array.from($list.querySelectorAll<HTMLElement>('.xr')).find(r => r.dataset.n === rows[i].name)?.scrollIntoView({ block: 'nearest' }); }
    }
    else handled = false;
    if (handled) { ev.preventDefault(); ev.stopPropagation(); }
  };
  $list.onkeydown = onListKey;
  $head.onmousedown = () => setTimeout(() => $list.focus(), 0);
  $bar.onmouseup = () => setTimeout(() => $list.focus(), 0);
  $list.onclick = ev => { if (ev.target === $list) { sel.clear(); refreshSel(); } };
  $list.oncontextmenu = ev => {
    if (ev.target !== $list && !(ev.target as HTMLElement).classList.contains('xempty')) return;
    ev.preventDefault();
    ctx.menu(ev.clientX, ev.clientY, [
      { label: t('Вставить'), hint: 'Ctrl+V', off: !clip, run: () => void doPaste() },
      { label: t('Новая папка'), hint: 'F7', run: () => void doMkdir() },
    ]);
  };

  const parent = (p: string) => {
    const s = p.replace(/[\\/]+$/, '');
    const i = Math.max(s.lastIndexOf('\\'), s.lastIndexOf('/'));
    return i <= 2 ? s.slice(0, 3) : s.slice(0, i);
  };

  /** Read the folder `ctx.root()`; `keep` = same folder (refresh after an operation): the selection stays. */
  async function load() {
    const my = ++token;
    const d = ctx.root();
    if (!d) return;
    if (d !== dir) {
      sel.clear(); anchor = '';
      if (!histNav) { hist.length = hi + 1; hist.push(d); hi = hist.length - 1; }
      histNav = false;
    }
    dir = d;
    pushRecent(d); qb.refresh();
    if (document.activeElement !== $path) $path.value = d;
    try {
      const r = await invoke<Meta[]>('list_dir_meta', { path: d });
      if (my !== token) return;
      all = r; err = '';
      for (const m of all) if (m.dir) { const c = dirSizes.get(full(m)); if (c) m.size = c.v; }
    } catch (e) { if (my !== token) return; all = []; err = tErr(e); }
    for (const n of Array.from(sel)) if (!all.some(m => m.name === n)) sel.delete(n);
    if (pendingSel) {
      const hit = all.find(m => m.name.toLowerCase() === pendingSel.toLowerCase());
      pendingSel = '';
      if (hit) { sel.clear(); sel.add(hit.name); anchor = hit.name; }
    }
    draw(); void calcDirs();
    if (sel.size) Array.from($list.querySelectorAll<HTMLElement>('.xr.sel'))[0]?.scrollIntoView({ block: 'nearest' });
  }

  // folder sizes (optional): computed one by one in the background, cells filled in place, one redraw at the end
  async function calcDirs() {
    if (!prefs.dirSize) return;
    const my = token, now = Date.now();
    const todo: Meta[] = [];
    for (const m of all) {
      if (!m.dir) continue;
      const c = dirSizes.get(full(m));
      if (c && now - c.t < 60000) m.size = c.v; else todo.push(m);
    }
    // three folders at a time: a huge folder (Windows.old) no longer holds up all the others behind it
    let at = 0;
    const worker = async () => {
      while (at < todo.length) {
        const m = todo[at++];
        if (my !== token || !prefs.dirSize) return;
        try { m.size = await invoke<number>('dir_size', { path: full(m) }); } catch { m.size = 0; }
        dirSizes.set(full(m), { v: m.size, t: Date.now() });
        if (my !== token) return;
        const row = Array.from($list.querySelectorAll<HTMLElement>('.xr')).find(x => x.dataset.n === m.name);
        const c = row?.querySelector<HTMLElement>('.xs'); if (c) c.textContent = fmtSize(m.size);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    if (my !== token || !prefs.dirSize) return;
    if (my === token && todo.length && prefs.sort === 'size') draw();
    else if (my === token) updStat();
  }

  // address bar: type or paste a folder or file path; Enter (or a paste) goes there; a file path opens its folder and selects the file
  async function goPath(raw: string) {
    let p = raw.trim().replace(/^["']+|["']+$/g, '').replace(/\//g, '\\');
    if (/^[A-Za-z]:\\*$/.test(p)) p = p.slice(0, 2) + '\\'; else p = p.replace(/\\+$/, '');
    if (!p) return;
    const kind = await invoke<string>('fs_stat', { path: p }).catch(() => 'none');
    if (kind === 'dir') ctx.setRoot(p);
    else if (kind === 'file') { pendingSel = p.slice(p.lastIndexOf('\\') + 1); ctx.setRoot(parent(p)); }
    else { $path.classList.add('bad'); window.setTimeout(() => $path.classList.remove('bad'), 900); return; }
    $path.blur();
    $list.focus();
  }
  $path.onfocus = () => $path.select();
  $path.onkeydown = ev => {
    ev.stopPropagation();
    if (ev.key === 'Enter') void goPath($path.value);
    else if (ev.key === 'Escape') { $path.value = dir; $list.focus(); }
  };
  $path.onpaste = () => window.setTimeout(() => void goPath($path.value), 0);
  $path.onblur = () => { $path.value = dir; };

  /** Copy / move the selection to the other panel's folder (or into a given folder). */
  async function xfer(mv: boolean, into?: string) {
    const o = ctx.other(); const ps = picked();
    const target = into ?? o?.dir();
    if (!target || !ps.length) return;
    try {
      const made = await invoke<string[]>('fs_transfer', { srcs: ps.map(full), dest: target, mv });
      say(t(mv ? 'Перемещено: {n}' : 'Скопировано: {n}', { n: made.length }));
    } catch (e) { fail(e); }
    for (const pn of panels) void pn.load();
  }

  // drag selected rows onto a folder or into the other panel (mouse events: the window has native file drops switched on, HTML5 drag does not fire)
  let dragged = false;
  function startDrag(ev: MouseEvent, m: Meta) {
    if (ev.button !== 0 || ev.shiftKey || ev.ctrlKey || ev.metaKey) return;
    const x0 = ev.clientX, y0 = ev.clientY;
    let ghost: HTMLElement | null = null, over: HTMLElement | null = null;
    const target = (e: MouseEvent): { host: HTMLElement; into: string } | null => {
      const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
      const chip = el?.closest('.qchip') as HTMLElement | null;
      if (chip?.dataset.path) return { host: chip, into: chip.dataset.path }; // a pinned folder is a drop target too
      const hostEl = el?.closest('.xpanel') as HTMLElement | null;
      if (!hostEl) return null;
      const pn = Array.from(panels).find(x => x.host === hostEl);
      if (!pn) return null;
      const row = el!.closest('.xr') as HTMLElement | null;
      if (row?.dataset.d === '1' && !(pn.host === host && sel.has(row.dataset.n ?? ''))) return { host: row, into: join(pn.dir(), row.dataset.n ?? '') };
      if (el!.closest('.xpList')) return { host: hostEl, into: pn.dir() };
      return null;
    };
    const move = (e: MouseEvent) => {
      if (!ghost) {
        if (Math.abs(e.clientX - x0) + Math.abs(e.clientY - y0) < 8) return;
        if (!sel.has(m.name)) { sel.clear(); sel.add(m.name); anchor = m.name; refreshSel(); }
        ghost = document.createElement('div'); ghost.className = 'xghost';
        document.body.append(ghost);
      }
      const n = sel.size;
      ghost.textContent = (e.ctrlKey ? '+ ' : '') + (n === 1 ? picked()[0]?.name ?? '' : t('Элементов: {n}', { n }));
      ghost.style.left = e.clientX + 12 + 'px'; ghost.style.top = e.clientY + 10 + 'px';
      const tg = target(e);
      over?.classList.remove('xdrop');
      over = tg?.host ?? null;
      over?.classList.add('xdrop');
    };
    const up = (e: MouseEvent) => {
      window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up);
      over?.classList.remove('xdrop'); ghost?.remove();
      if (!ghost) return;
      dragged = true; window.setTimeout(() => { dragged = false; }, 0);
      const tg = target(e);
      if (tg && tg.into !== dir) void xfer(!e.ctrlKey, tg.into);
    };
    window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
  }

  function nav(d: number) {
    const i = hi + d;
    if (i < 0 || i >= hist.length) return;
    hi = i; histNav = true;
    ctx.setRoot(hist[i]);
  }

  function applyPrev() {
    $split.hidden = $prev.hidden = !prefs.prev; // each panel has its own preview (also in two-panel mode)
    $prev.style.height = prefs.prevH + 'px';
    schedulePrev();
  }
  function prevMsg(text: string, bad = false) {
    const d = document.createElement('div'); d.className = 'xempty' + (bad ? ' bad' : ''); d.textContent = text; $prev.replaceChildren(d);
  }
  function schedulePrev() {
    if (!prefs.prev || !visible()) return;
    window.clearTimeout(prevT);
    prevT = window.setTimeout(() => void showPrev(), 120);
  }
  async function showPrev() {
    const my = ++prevTok;
    const ps = picked();
    if (ps.length !== 1) { prevMsg(ps.length ? t('Выбрано несколько элементов') : t('Выберите файл для просмотра')); return; }
    const m = ps[0];
    if (m.dir) { prevMsg(t('Папка: двойной клик — войти')); return; }
    let r: Prev;
    try { r = await invoke<Prev>('preview_file', { path: full(m) }); }
    catch (e) { if (my === prevTok) prevMsg(tErr(e), true); return; }
    if (my !== prevTok) return;
    const head = document.createElement('div'); head.className = 'xpv-h';
    head.textContent = m.name + (r.note ? ' · ' + t(r.note) : '');
    if (r.kind === 'bin') { prevMsg(t('Просмотр недоступен') + (r.note ? ': ' + t(r.note) : '')); return; }
    const body = document.createElement('div'); body.className = 'xpv-b';
    if (r.kind === 'image') {
      const img = document.createElement('img'); img.className = 'xpv-i'; body.classList.add('img'); img.src = r.data;
      img.onload = () => { head.textContent = `${m.name} · ${img.naturalWidth}×${img.naturalHeight} · ${fmtSize(m.size)}`; };
      img.onerror = () => prevMsg(t('Просмотр недоступен'));
      body.append(img);
    } else if (r.kind === 'table') {
      const tb = document.createElement('table'); tb.className = 'xpv-t';
      for (const row of r.rows) { const tr = document.createElement('tr'); for (const c of row) { const td = document.createElement('td'); td.textContent = c; tr.append(td); } tb.append(tr); }
      body.append(tb);
    } else { const pre = document.createElement('pre'); pre.textContent = r.text; body.append(pre); }
    $prev.replaceChildren(head, body);
  }
  $split.onmousedown = ev => {
    ev.preventDefault();
    const y0 = ev.clientY, h0 = prefs.prevH;
    const move = (m: MouseEvent) => { prefs.prevH = Math.max(80, Math.min(host.clientHeight - 140, h0 + (y0 - m.clientY))); $prev.style.height = prefs.prevH + 'px'; };
    const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); savePrefs(); };
    window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
  };
  $list.onscroll = () => { $head.scrollLeft = $list.scrollLeft; };
  applyPrev();

  $q.addEventListener('input', () => { if (visible()) draw(); });
  const api: PanelApi = { setDir: p => ctx.setRoot(p), dir: () => dir, load, focus: () => $list.focus(), reveal: (name: string) => { pendingSel = name; }, layout: () => { applyPrev(); drawBar(); if (prefs.prev) schedulePrev(); }, host };
  panels.add(api);
  return api;
}
