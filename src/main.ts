import './style.css';
import '@fontsource-variable/manrope';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/cyrillic-400.css';
import '@fontsource/ibm-plex-mono/latin-700.css';
import '@fontsource/ibm-plex-mono/cyrillic-700.css';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebglAddon } from '@xterm/addon-webgl';
import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { initSideLayout } from './sidelayout';
import { THEME_LIST, isThemeId, xtermTheme, type ThemeId } from './themes';
import { ic, hydrateIcons } from './icons';
import { favs, loadFavs, saveFavs, findFav, folderNames, upsertFav, removeFav, DEFAULT_FOLDER, type Fav } from './favorites';
import { plugins, type PluginApi, type PluginHandle } from './plugins';

// ---------- UI settings ----------
const UI_KEY = 'miniterm.ui.v1';
const ui = { side: true, files: false, tools: false, wide: false, toolsW: 440, tool: 'json', fontSize: 14, sideSplit: null as number | null, hotkeyOn: true, hotkey: 'F8', hotkeyMode: 'hold', debug: true, theme: 'dark' as ThemeId,
  fontFamily: "'JetBrains Mono Variable', 'Cascadia Mono', Consolas, monospace", lineHeight: 1.2, cursorStyle: 'block' as 'block' | 'bar' | 'underline', cursorBlink: true, density: 'compact' as 'compact' | 'comfortable' };
try { Object.assign(ui, JSON.parse(localStorage.getItem(UI_KEY) || '{}')); } catch { /* ignore */ }
if (!isThemeId(ui.theme)) ui.theme = 'dark';
ui.fontFamily = ui.fontFamily.replace(/'JetBrains Mono'(?! Variable)/, "'JetBrains Mono Variable'");
document.documentElement.dataset.theme = ui.theme;
if (ui.density !== 'compact' && ui.density !== 'comfortable') ui.density = 'compact';
document.documentElement.dataset.density = ui.density;
hydrateIcons();
// ---------- hotkey button (presses a real key for external tools, e.g. a speech-recognition hotkey) ----------
let keyHeld = false;
let keySwallowUntil = 0;
const parseCombo = (s: string): string[] | null => {
  const k = s.split('+').map(x => x.trim()).filter(Boolean);
  return k.length >= 1 && k.length <= 4 ? k : null;
};
/** Our own synthetic key must not reach the shell (F8 would start history search there). */
function isOwnKey(e: KeyboardEvent): boolean {
  if (!keyHeld && Date.now() > keySwallowUntil) return false;
  const norm = (x: string) => { const l = x.toLowerCase(); return l === 'ctrl' ? 'control' : l === 'esc' ? 'escape' : l === 'win' ? 'meta' : l; };
  return (parseCombo(ui.hotkey) ?? []).some(k => norm(k) === norm(e.key));
}
function saveUi() { try { localStorage.setItem(UI_KEY, JSON.stringify(ui)); } catch { /* ignore */ } }

// ---------- model ----------
type Leaf = { t: 'leaf'; id: number };
type Split = { t: 'split'; dir: 'row' | 'col'; a: Node; b: Node; r: number };
type Node = Leaf | Split;
type Tab = { root: Node; active: number };
type Pane = {
  id: number; term: Terminal; fit: FitAddon; el: HTMLElement; cwd: string;
  unlisten: UnlistenFn[]; spawned: boolean;
};

const STORE_KEY = 'miniterm.layout.v1';
const panes = new Map<number, Pane>();
let tabs: Tab[] = [];
let activeTab = 0;
let nextId = 1;

const $tabs = document.getElementById('tablist')!;
const $tabq = document.getElementById('tabq') as HTMLInputElement;
const $main = document.getElementById('main')!;

// ---------- persistence ----------
type SNode = { t: 'leaf'; cwd: string } | { t: 'split'; dir: 'row' | 'col'; a: SNode; b: SNode; r: number };
type SState = { tabs: { root: SNode; active: number }[]; activeTab: number };

function ser(n: Node, activeId: number, out: { idx: number }): SNode {
  if (n.t === 'leaf') {
    if (n.id === activeId) out.idx = leafOrder;
    leafOrder++;
    return { t: 'leaf', cwd: panes.get(n.id)?.cwd ?? '' };
  }
  return { t: 'split', dir: n.dir, a: ser(n.a, activeId, out), b: ser(n.b, activeId, out), r: n.r };
}
let leafOrder = 0;

let saveTimer: number | undefined;
function save() {
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(saveNow, 400);
}
function saveNow() {
  try {
    const st: SState = {
      activeTab,
      tabs: tabs.map(t => {
        leafOrder = 0;
        const out = { idx: 0 };
        const root = ser(t.root, t.active, out);
        return { root, active: out.idx };
      }),
    };
    localStorage.setItem(STORE_KEY, JSON.stringify(st));
  } catch { /* ignore */ }
}
window.addEventListener('beforeunload', saveNow);

function loadState(): SState | null {
  try {
    const s = JSON.parse(localStorage.getItem(STORE_KEY) || 'null') as SState | null;
    if (s && Array.isArray(s.tabs) && s.tabs.length) return s;
  } catch { /* ignore */ }
  return null;
}

// ---------- tree helpers ----------
function leaves(n: Node): Leaf[] {
  return n.t === 'leaf' ? [n] : [...leaves(n.a), ...leaves(n.b)];
}
function replaceNode(root: Node, target: Node, repl: Node): Node {
  if (root === target) return repl;
  if (root.t === 'split') {
    root.a = replaceNode(root.a, target, repl);
    root.b = replaceNode(root.b, target, repl);
  }
  return root;
}
function findParent(root: Node, target: Node): Split | null {
  if (root.t !== 'split') return null;
  if (root.a === target || root.b === target) return root;
  return findParent(root.a, target) ?? findParent(root.b, target);
}
function findLeaf(root: Node, id: number): Leaf | null {
  return leaves(root).find(l => l.id === id) ?? null;
}

// ---------- panes ----------
function basename(p: string): string {
  const s = p.replace(/[\\/]+$/, '');
  const i = Math.max(s.lastIndexOf('/'), s.lastIndexOf('\\'));
  return (i >= 0 ? s.slice(i + 1) : s) || p || 'shell';
}

function parseOsc7(data: string): string | null {
  const m = /^file:\/\/[^/]*\/(.*)$/.exec(data);
  if (!m) return null;
  try { return decodeURIComponent(m[1]); } catch { return m[1]; }
}

// ---------- debug log (cursor / typed-text state), written to <data dir>/debug.log ----------
let dbgBuf: string[] = [];
let dbgTimer = 0;
function dlog(tag: string, data: Record<string, unknown>) {
  if (!ui.debug) return;
  dbgBuf.push(`${new Date().toISOString().slice(11, 23)} ${tag} ${JSON.stringify(data)}`);
  if (!dbgTimer) dbgTimer = window.setTimeout(() => {
    dbgTimer = 0;
    const text = dbgBuf.join('\n') + '\n'; dbgBuf = [];
    invoke<string>('debug_log', { text }).then(p => { const el = document.getElementById('dbgPath'); if (el) el.textContent = p; }).catch(() => {});
  }, 300);
}
/** Snapshot of where the cursor is and what the line being typed looks like. */
function termState(t: Terminal) {
  const b = t.buffer.active;
  const absY = b.baseY + b.cursorY;
  let first = absY; while (first > 0 && b.getLine(first)?.isWrapped) first--;
  let last = absY; while (b.getLine(last + 1)?.isWrapped) last++;
  let text = '';
  for (let y = first; y <= last; y++) text += b.getLine(y)?.translateToString(y === last) ?? '';
  return {
    cols: t.cols, rows: t.rows, buf: b.type, curX: b.cursorX, curY: b.cursorY, baseY: b.baseY, absY,
    lineFirst: first, lineLast: last, lineRows: last - first + 1, lineLen: text.length,
    lineHead: text.slice(0, 30), lineTail: text.slice(-30),
    wrapFlags: Array.from({ length: Math.min(last - first + 1, 8) }, (_, i) => b.getLine(first + i)?.isWrapped ? 1 : 0).join(''),
  };
}

async function createPane(cwd: string): Promise<number> {
  const id = nextId++;
  const el = document.createElement('div');
  el.className = 'pane';
  const term = new Terminal({
    fontFamily: ui.fontFamily,
    fontSize: ui.fontSize,
    lineHeight: ui.lineHeight,
    cursorStyle: ui.cursorStyle,
    cursorBlink: ui.cursorBlink,
    scrollback: 10000,
    allowProposedApi: true,
    // the shell sits behind ConPTY, which repaints/reflows on its own: tell xterm so it does not fight it
    windowsPty: { backend: 'conpty', buildNumber: 22631 },
    theme: xtermTheme(ui.theme),
  });
  const fit = new FitAddon();
  term.loadAddon(fit);
  const pane: Pane = { id, term, fit, el, cwd, unlisten: [], spawned: false };
  panes.set(id, pane);

  term.open(el);
  try {
    const gl = new WebglAddon();
    gl.onContextLoss(() => gl.dispose());
    term.loadAddon(gl);
  } catch { /* DOM renderer fallback */ }

  term.parser.registerOscHandler(7, data => {
    const p = parseOsc7(data);
    if (p) { pane.cwd = p; updateTabTitles(); syncExplorer(); save(); }
    return true;
  });
  term.onData(d => {
    void invoke('pty_write', { id, data: d });
    if (ui.debug) dlog('input', { pane: id, data: d.length > 20 ? d.slice(0, 20) + '…' : d, len: d.length });
  });
  if (ui.debug) {
    let curTimer = 0;
    term.onCursorMove(() => {
      window.clearTimeout(curTimer);
      curTimer = window.setTimeout(() => dlog('cursor', { pane: id, ...termState(term) }), 150);
    });
  }
  // send only the final size: a burst of resizes while dragging a panel garbles ConPTY's screen
  let rsTimer = 0;
  term.onResize(({ cols, rows }) => {
    dlog('xterm-resize', { pane: id, to: `${cols}x${rows}`, ...termState(term) });
    window.clearTimeout(rsTimer);
    rsTimer = window.setTimeout(() => { if (pane.spawned && cols >= 20 && rows >= 3) { dlog('pty-resize-sent', { pane: id, cols, rows }); void invoke('pty_resize', { id, cols, rows }); } }, 120);
  });

  // Ctrl+V with image-only clipboard -> Alt+V for Claude Code (image paste)
  el.addEventListener('paste', ev => {
    const cd = (ev as ClipboardEvent).clipboardData;
    if (!cd) return;
    const hasImage = Array.from(cd.items).some(i => i.kind === 'file' && i.type.startsWith('image/'));
    const hasText = cd.getData('text/plain').length > 0;
    if (hasImage && !hasText) {
      ev.preventDefault(); ev.stopPropagation();
      void invoke('pty_write', { id, data: '\x1bv' });
    }
  }, true);

  term.attachCustomKeyEventHandler(e => {
    if (isOwnKey(e)) return false;
    if (e.type !== 'keydown') return true;
    // let the browser fire a real paste event for these
    if (e.ctrlKey && !e.shiftKey && !e.altKey && e.code === 'KeyV') return false;
    if (e.shiftKey && e.code === 'Insert') return false;
    return true;
  });

  pane.unlisten.push(await listen<string>(`pty-data-${id}`, e => term.write(e.payload)));
  pane.unlisten.push(await listen(`pty-exit-${id}`, () => closePane(id, true)));
  return id;
}

async function spawnPane(pane: Pane) {
  if (pane.spawned) return;
  // wait until the pane has a real size, otherwise the shell draws its prompt in a tiny grid
  for (let i = 0; i < 60; i++) {
    if (pane.el.isConnected && pane.el.clientWidth > 150 && pane.el.clientHeight > 60) {
      try { pane.fit.fit(); } catch { /* ignore */ }
      if (pane.term.cols >= 20) break;
    }
    await new Promise(r => setTimeout(r, 50));
  }
  if (pane.spawned) return;
  pane.spawned = true;
  await invoke('pty_spawn', {
    id: pane.id, cwd: pane.cwd || null,
    cols: Math.max(pane.term.cols, 20), rows: Math.max(pane.term.rows, 5),
  });
}

function destroyPane(id: number) {
  const p = panes.get(id);
  if (!p) return;
  p.unlisten.forEach(u => u());
  void invoke('pty_kill', { id });
  p.term.dispose();
  p.el.remove();
  panes.delete(id);
}

// ---------- rendering ----------
function buildNode(n: Node, multi: boolean, activeId: number): HTMLElement {
  if (n.t === 'leaf') {
    const p = panes.get(n.id)!;
    p.el.classList.toggle('focus', n.id === activeId);
    p.el.classList.toggle('multi', multi);
    p.el.onmousedown = () => focusPane(n.id);
    const slot = document.createElement('div');
    slot.className = 'slot';
    slot.style.flex = '1 1 0';
    slot.appendChild(p.el);
    return slot;
  }
  const box = document.createElement('div');
  box.className = `split ${n.dir}`;
  const a = buildNode(n.a, multi, activeId);
  const b = buildNode(n.b, multi, activeId);
  a.style.flex = `${n.r} 1 0`;
  b.style.flex = `${1 - n.r} 1 0`;
  const div = document.createElement('div');
  div.className = 'divider';
  div.onmousedown = ev => {
    ev.preventDefault();
    const rect = box.getBoundingClientRect();
    const move = (m: MouseEvent) => {
      const r = n.dir === 'row' ? (m.clientX - rect.left) / rect.width : (m.clientY - rect.top) / rect.height;
      n.r = Math.min(0.9, Math.max(0.1, r));
      a.style.flex = `${n.r} 1 0`;
      b.style.flex = `${1 - n.r} 1 0`;
      fitAll();
    };
    const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); save(); };
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  };
  box.append(a, div, b);
  return box;
}

function render() {
  const tab = tabs[activeTab];
  $main.replaceChildren();
  if (!tab) return;
  const ls = leaves(tab.root);
  $main.appendChild(buildNode(tab.root, ls.length > 1, tab.active));
  renderTabs();
  requestAnimationFrame(() => {
    fitAll();
    for (const l of ls) {
      const p = panes.get(l.id)!;
      void spawnPane(p);
      p.term.refresh(0, p.term.rows - 1);
    }
    panes.get(tab.active)?.term.focus();
  });
  syncExplorer();
}

const branchCache = new Map<string, string>();
function refreshBranch(cwd: string) {
  if (!cwd) return;
  invoke<string | null>('git_branch', { cwd }).then(b => {
    const nv = b ?? '';
    if (branchCache.get(cwd) !== nv) { branchCache.set(cwd, nv); renderTabs(); }
  }).catch(() => { /* ignore */ });
}

function renderTabs() {
  $tabs.replaceChildren();
  const q = $tabq.value.trim().toLowerCase();
  tabs.forEach((t, i) => {
    const cwd = panes.get(t.active)?.cwd ?? '';
    const name = basename(cwd) || 'shell';
    if (q && !(name + ' ' + cwd).toLowerCase().includes(q)) return;
    if (cwd && !branchCache.has(cwd)) { branchCache.set(cwd, ''); refreshBranch(cwd); }
    const branch = branchCache.get(cwd);
    const el = document.createElement('div');
    el.className = 'tab fitrow' + (i === activeTab ? ' active' : '');
    el.dataset.label = name;
    const info = document.createElement('div');
    info.className = 'ti';
    const t1 = document.createElement('div'); t1.className = 't1'; t1.innerHTML = ic('terminal', 14);
    const t1s = document.createElement('span'); t1s.textContent = name; t1.append(t1s);
    const t2 = document.createElement('div'); t2.className = 't2';
    t2.textContent = branch ? branch : cwd;
    t2.title = cwd;
    info.append(t1, t2);
    const x = document.createElement('button');
    x.className = 'x'; x.title = 'Закрыть вкладку (Ctrl+W)'; x.innerHTML = ic('x', 12);
    x.onclick = ev => { ev.stopPropagation(); void askCloseTab(tabs[i]); };
    el.append(info, x);
    el.onclick = () => switchTab(i);
    el.onauxclick = ev => { if (ev.button === 1) void askCloseTab(tabs[i]); };
    $tabs.appendChild(el);
  });
}
function updateTabTitles() { renderTabs(); }
$tabq.addEventListener('input', renderTabs);

/**
 * xterm.js never reflows soft-wrapped lines that hold the cursor when the terminal gets WIDER or NARROWER (narrowing even cuts them off, see debug.log)
 * (it expects the program to redraw them, which PSReadLine does not do). ConPTY has already joined
 * them on its side, so we would be left with a broken prompt/typed line. Work around it: park the
 * cursor on another row for the moment of the resize, then put it back (ConPTY re-sends the real
 * cursor position right after the resize anyway).
 */
function fitPane(p: Pane) {
  const dims = p.fit.proposeDimensions();
  if (!dims || !Number.isFinite(dims.cols) || !Number.isFinite(dims.rows)) return;
  const t = p.term;
  const buf = t.buffer.active;
  dlog('fit', { pane: p.id, propose: `${dims.cols}x${dims.rows}`, ...termState(t) });
  if (dims.cols !== t.cols && buf.type === 'normal') {
    const absY = buf.baseY + buf.cursorY;
    let first = absY; while (first > 0 && buf.getLine(first)?.isWrapped) first--;
    let last = absY; while (buf.getLine(last + 1)?.isWrapped) last++;
    // wrapped line, or a single line that will not fit the new width (short lines are left alone: parking shifts them)
    const needCols = last > first ? 0 : Math.max(buf.getLine(absY)?.translateToString(true).length ?? 0, buf.cursorX + 1);
    if (last > first || needCols > dims.cols) {
      const top = buf.baseY, bottom = buf.baseY + t.rows - 1;
      // best: the row right under the line (nothing gets pushed into scrollback while the line grows)
      const park = last + 1 <= bottom ? last + 1 : top < first || top > last ? top : bottom < first || bottom > last ? bottom : -1;
      if (park >= 0) {
        const offset = (absY - first) * t.cols + buf.cursorX; // cursor offset inside the logical line
        const marker = t.registerMarker(first - absY); // follows the line start through the reflow
        t.write(`\x1b[${park - buf.baseY + 1};1H`, () => {
          try { p.fit.fit(); } catch { /* not laid out yet */ }
          const b = t.buffer.active;
          dlog('fit-parked-after', { pane: p.id, offset, markerLine: marker?.line, ...termState(t) });
          if (marker && !marker.isDisposed && marker.line >= 0) {
            const row = marker.line + Math.floor(offset / t.cols);
            t.write(`\x1b[${Math.max(1, Math.min(t.rows, row - b.baseY + 1))};${(offset % t.cols) + 1}H`);
          }
          marker?.dispose();
        });
        return;
      }
    }
  }
  try { p.fit.fit(); } catch { /* not laid out yet */ }
}

function fitAll() {
  const tab = tabs[activeTab];
  if (!tab) return;
  if ($main.offsetWidth < 80 || $main.offsetHeight < 40) return; // hidden (tools in wide mode)
  for (const l of leaves(tab.root)) {
    const p = panes.get(l.id);
    if (!p || !p.el.isConnected || p.el.clientWidth < 150 || p.el.clientHeight < 60) continue;
    fitPane(p);
    resyncPane(p);
  }
}
// After the layout settles, force xterm and the pty to agree on the size and repaint,
// otherwise the shell keeps wrapping at the old (narrow) width after a panel is closed.
const resyncTimers = new Map<number, number>();
function resyncPane(p: Pane) {
  window.clearTimeout(resyncTimers.get(p.id));
  resyncTimers.set(p.id, window.setTimeout(() => {
    if (!p.spawned || !p.el.isConnected || p.el.clientWidth < 150) return;
    fitPane(p);
    const { rows } = p.term;
    try { (p.term as unknown as { clearTextureAtlas?: () => void }).clearTextureAtlas?.(); } catch { /* ignore */ }
    p.term.refresh(0, rows - 1);
  }, 150));
}
new ResizeObserver(() => fitAll()).observe($main);

// ---------- actions ----------
function focusPane(id: number) {
  const tab = tabs[activeTab];
  if (!tab || tab.active === id) { panes.get(id)?.term.focus(); return; }
  tab.active = id;
  const ls = leaves(tab.root);
  for (const l of ls) panes.get(l.id)?.el.classList.toggle('focus', l.id === id);
  panes.get(id)?.term.focus();
  updateTabTitles(); save();
}

async function newTab(cwd?: string) {
  const id = await createPane(cwd ?? panes.get(tabs[activeTab]?.active ?? -1)?.cwd ?? '');
  tabs.push({ root: { t: 'leaf', id }, active: id });
  activeTab = tabs.length - 1;
  render(); save();
}

function switchTab(i: number) {
  if (i < 0 || i >= tabs.length || i === activeTab) return;
  activeTab = i; render(); save();
}

// ---------- confirm dialog ----------
let confirmOpen = false;
function confirmDialog(title: string, text: string, okLabel: string): Promise<boolean> {
  if (confirmOpen) return Promise.resolve(false);
  confirmOpen = true;
  return new Promise(resolve => {
    const prevFocus = document.activeElement as HTMLElement | null;
    const ov = document.createElement('div'); ov.className = 'cdlg-ov';
    const box = document.createElement('div'); box.className = 'cdlg';
    const h = document.createElement('div'); h.className = 'cdlg-t'; h.textContent = title;
    const p = document.createElement('div'); p.className = 'cdlg-p'; p.textContent = text;
    const row = document.createElement('div'); row.className = 'cdlg-b';
    const no = document.createElement('button'); no.className = 'btn'; no.textContent = 'Отмена';
    const yes = document.createElement('button'); yes.className = 'btn danger'; yes.textContent = okLabel;
    const foot = document.createElement('div'); foot.className = 'cdlg-f';
    const hint = document.createElement('span'); hint.className = 'cdlg-h'; hint.textContent = 'Esc — отмена';
    row.append(no, yes); foot.append(hint, row);
    const head = document.createElement('div'); head.append(h, p); box.append(head, foot); ov.append(box); document.body.append(ov);
    const done = (v: boolean) => {
      window.removeEventListener('keydown', onKey, true);
      ov.remove(); confirmOpen = false; prevFocus?.focus?.(); resolve(v);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(false); }
      else if (e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); (document.activeElement === no ? yes : no).focus(); }
      else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); (document.activeElement === yes ? yes : no).click(); }
      else e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    no.onclick = () => done(false); yes.onclick = () => done(true);
    ov.onmousedown = ev => { if (ev.target === ov) done(false); };
    no.focus();
  });
}
async function askCloseTab(t: Tab) {
  const n = leaves(t.root).length;
  const nm = basename(panes.get(t.active)?.cwd ?? '') || 'shell';
  const ok = await confirmDialog(`Закрыть вкладку «${nm}»?`, n > 1 ? `В ней ${n} панели, запущенные процессы будут оборваны.` : 'Запущенный в ней процесс (например агент) будет оборван.', 'Закрыть');
  if (!ok) return;
  const i = tabs.indexOf(t);
  if (i >= 0) closeTab(i);
}
async function askClosePane(id: number) {
  const tab = tabs.find(t => findLeaf(t.root, id));
  if (!tab) return;
  if (tab.root.t === 'leaf') { await askCloseTab(tab); return; }
  const ok = await confirmDialog('Закрыть панель?', 'Запущенный в ней процесс (например агент) будет оборван.', 'Закрыть');
  if (ok) closePane(id);
}

function closeTab(i: number) {
  const t = tabs[i];
  if (!t) return;
  for (const l of leaves(t.root)) destroyPane(l.id);
  tabs.splice(i, 1);
  if (!tabs.length) { void newTab(); return; }
  activeTab = Math.min(activeTab, tabs.length - 1);
  render(); save();
}

async function splitActive(dir: 'row' | 'col') {
  const tab = tabs[activeTab];
  if (!tab) return;
  const cur = findLeaf(tab.root, tab.active)!;
  const id = await createPane(panes.get(tab.active)?.cwd ?? '');
  const sp: Split = { t: 'split', dir, a: cur, b: { t: 'leaf', id }, r: 0.5 };
  tab.root = replaceNode(tab.root, cur, sp);
  tab.active = id;
  render(); save();
}

function closePane(id: number, fromExit = false) {
  const ti = tabs.findIndex(t => findLeaf(t.root, id));
  if (ti < 0) return;
  const tab = tabs[ti];
  const leaf = findLeaf(tab.root, id)!;
  if (tab.root === leaf) { closeTab(ti); return; }
  const parent = findParent(tab.root, leaf)!;
  const sibling = parent.a === leaf ? parent.b : parent.a;
  tab.root = replaceNode(tab.root, parent, sibling);
  if (tab.active === id) tab.active = leaves(sibling)[0].id;
  destroyPane(id);
  void fromExit;
  render(); save();
}

function moveFocus(delta: number) {
  const tab = tabs[activeTab];
  if (!tab) return;
  const ls = leaves(tab.root);
  const i = ls.findIndex(l => l.id === tab.active);
  focusPane(ls[(i + delta + ls.length) % ls.length].id);
}

// ---------- history search (Ctrl+R) ----------
const $hist = document.getElementById('hist')!;
const $histq = document.getElementById('histq') as HTMLInputElement;
const $histlist = document.getElementById('histlist')!;
interface HistItem { cmd: string; t: string | null; d: string | null }
let histAll: HistItem[] = [];
let histTab: 'hist' | 'fav' = 'hist';
let histShown: { cmd: string; fav?: Fav }[] = [];
let histSel = 0;
let favForm: { cmd: string; id?: string } | null = null;
let lastFolder = DEFAULT_FOLDER;
const $favform = document.getElementById('favform')!;

function fmtWhen(iso: string): string {
  const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d:\d\d)/.exec(iso);
  if (!m) return iso;
  return `${m[3]}.${m[2]}${m[1] === String(new Date().getFullYear()) ? '' : '.' + m[1]} ${m[4]}`;
}
function mkBtn(cls: string, icon: string, title: string, fn: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.className = cls; b.title = title; b.innerHTML = ic(icon, 14);
  b.onclick = ev => { ev.stopPropagation(); fn(); };
  return b;
}
function renderFavForm() {
  $favform.replaceChildren();
  $favform.hidden = !favForm;
  if (!favForm) return;
  const cur = favForm;
  const ex = (cur.id ? favs.list.find(f => f.id === cur.id) : undefined) ?? findFav(cur.cmd);
  const cmd = document.createElement('div'); cmd.className = 'fcmd'; cmd.textContent = cur.cmd;
  const title = document.createElement('input'); title.className = 'field'; title.placeholder = 'Короткая подпись: что делает команда'; title.value = ex?.title ?? ''; title.spellcheck = false;
  const folder = document.createElement('input'); folder.className = 'field'; folder.placeholder = 'Папка'; folder.value = ex?.folder ?? lastFolder; folder.spellcheck = false;
  folder.setAttribute('list', 'favfolders');
  const dl = document.createElement('datalist'); dl.id = 'favfolders';
  for (const n of folderNames()) { const o = document.createElement('option'); o.value = n; dl.append(o); }
  const save = async () => {
    const f: Fav = { id: ex?.id ?? `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, cmd: cur.cmd, title: title.value.trim(), folder: folder.value.trim() || DEFAULT_FOLDER };
    lastFolder = f.folder;
    upsertFav(f); await saveFavs();
    favForm = null; histRender(); $histq.focus();
  };
  const cancel = () => { favForm = null; histRender(); $histq.focus(); };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Enter') { e.preventDefault(); void save(); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancel(); }
  };
  title.addEventListener('keydown', key); folder.addEventListener('keydown', key);
  const row = document.createElement('div'); row.className = 'frow';
  const ok = document.createElement('button'); ok.className = 'btn primary'; ok.textContent = 'Сохранить'; ok.onclick = () => void save();
  const no = document.createElement('button'); no.className = 'btn'; no.textContent = 'Отмена'; no.onclick = cancel;
  row.append(title, folder, dl, ok, no);
  if (ex) {
    const del = document.createElement('button'); del.className = 'btn'; del.textContent = 'Удалить';
    del.onclick = async () => { removeFav(ex.id); await saveFavs(); favForm = null; histRender(); $histq.focus(); };
    row.append(del);
  }
  $favform.append(cmd, row);
  title.focus();
}
function histRender() {
  const words = $histq.value.toLowerCase().split(/\s+/).filter(Boolean);
  document.querySelectorAll<HTMLElement>('.htab').forEach(b => b.classList.toggle('on', b.dataset.v === histTab));
  document.getElementById('favn')!.textContent = favs.list.length ? String(favs.list.length) : '';
  renderFavForm();
  const nodes: HTMLElement[] = [];
  if (histTab === 'hist') {
    const items = histAll.filter(h => { const l = (h.cmd + ' ' + (h.d ?? '') + ' ' + (findFav(h.cmd)?.title ?? '')).toLowerCase(); return words.every(w => l.includes(w)); }).slice(0, 60);
    histShown = items.map(h => ({ cmd: h.cmd, fav: findFav(h.cmd) }));
    histSel = Math.min(histSel, Math.max(0, histShown.length - 1));
    items.forEach((h, i) => {
      const fav = histShown[i].fav;
      const d = document.createElement('div');
      d.className = 'hi' + (i === histSel ? ' sel' : '');
      const c = document.createElement('span'); c.className = 'hc'; c.textContent = h.cmd;
      if (fav?.title) { const tg = document.createElement('span'); tg.className = 'htag'; tg.textContent = fav.title; d.append(tg); }
      d.append(c);
      if (h.t || h.d) {
        const m = document.createElement('span'); m.className = 'hmeta';
        const folder = (h.d ?? '').replace(/[\\/]+$/, '').split(/[\\/]/).slice(-2).join('\\');
        m.textContent = [folder, h.t ? fmtWhen(h.t) : ''].filter(Boolean).join(' · ');
        m.title = [h.d, h.t?.replace('T', ' ')].filter(Boolean).join('  ·  ');
        d.append(m);
      }
      d.append(mkBtn('hstar' + (fav ? ' on' : ''), 'star', fav ? 'Изменить избранное' : 'В избранное', () => { favForm = { cmd: h.cmd, id: fav?.id }; renderFavForm(); }));
      d.onclick = () => histPick(i);
      nodes.push(d);
    });
    if (!nodes.length) { const e = document.createElement('div'); e.className = 'hempty'; e.textContent = 'Совпадений в истории не найдено'; nodes.push(e); }
    document.getElementById('histcount')!.textContent = `${histShown.length} команд`;
  } else {
    const items = favs.list
      .filter(f => { const l = (f.title + ' ' + f.cmd + ' ' + f.folder).toLowerCase(); return words.every(w => l.includes(w)); })
      .sort((a, b) => a.folder.localeCompare(b.folder, 'ru') || (a.title || a.cmd).localeCompare(b.title || b.cmd, 'ru'));
    histShown = items.map(f => ({ cmd: f.cmd, fav: f }));
    histSel = Math.min(histSel, Math.max(0, histShown.length - 1));
    let prev = '';
    items.forEach((f, i) => {
      if (f.folder !== prev) {
        prev = f.folder;
        const g = document.createElement('div'); g.className = 'hgrp';
        g.innerHTML = ic('folder-open', 14); const gn = document.createElement('span'); gn.textContent = `${f.folder} (${items.filter(x => x.folder === f.folder).length})`; g.append(gn);
        nodes.push(g);
      }
      const d = document.createElement('div');
      d.className = 'hi fav' + (i === histSel ? ' sel' : '');
      const col = document.createElement('div'); col.className = 'hcol';
      if (f.title) { const t = document.createElement('div'); t.className = 'hft'; t.textContent = f.title; col.append(t); }
      const c = document.createElement('div'); c.className = 'hfc'; c.textContent = f.cmd; col.append(c);
      const act = document.createElement('span'); act.className = 'hact';
      act.append(mkBtn('hstar', 'pencil', 'Изменить подпись и папку', () => { favForm = { cmd: f.cmd, id: f.id }; renderFavForm(); }),
        mkBtn('hstar', 'x', 'Убрать из избранного', async () => { removeFav(f.id); await saveFavs(); histRender(); }));
      d.append(col, act);
      d.onclick = () => histPick(i);
      nodes.push(d);
    });
    if (!items.length) { const e = document.createElement('div'); e.className = 'hempty'; e.textContent = favs.list.length ? 'Ничего не найдено' : 'Избранное пусто. Откройте «История» и нажмите звёздочку у команды.'; nodes.push(e); }
    document.getElementById('histcount')!.textContent = `${histShown.length} в избранном`;
  }
  $histlist.replaceChildren(...nodes);
  $histlist.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
}
function setHistTab(t: 'hist' | 'fav') { histTab = t; histSel = 0; favForm = null; histRender(); $histq.focus(); }
document.querySelectorAll<HTMLElement>('.htab').forEach(b => { b.onclick = () => setHistTab(b.dataset.v as 'hist' | 'fav'); });
$hist.addEventListener('mousedown', ev => { if (ev.target === $hist) histClose(); });
async function histOpen() {
  const [h] = await Promise.all([invoke<HistItem[]>('read_history'), loadFavs()]);
  histAll = h;
  $histq.value = ''; histSel = 0; favForm = null;
  $hist.hidden = false;
  histRender();
  $histq.focus();
}
function histClose() {
  $hist.hidden = true; favForm = null;
  const tab = tabs[activeTab];
  if (tab) panes.get(tab.active)?.term.focus();
}
function histPick(i: number) {
  const text = histShown[i]?.cmd;
  histClose();
  const tab = tabs[activeTab];
  if (text && tab) void invoke('pty_write', { id: tab.active, data: text });
}
$histq.addEventListener('input', () => { histSel = 0; histRender(); });
$histq.addEventListener('keydown', e => {
  if (e.key === 'Escape') { e.preventDefault(); if (favForm) { favForm = null; histRender(); } else histClose(); }
  else if (e.key === 'Tab') { e.preventDefault(); setHistTab(histTab === 'hist' ? 'fav' : 'hist'); }
  else if (e.key === 'ArrowDown') { e.preventDefault(); histSel = Math.min(histSel + 1, histShown.length - 1); histRender(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); histSel = Math.max(histSel - 1, 0); histRender(); }
  else if (e.key === 'Enter') { e.preventDefault(); histPick(histSel); }
  else if ((e.ctrlKey && e.key.toLowerCase() === 'd') && histShown[histSel]) { e.preventDefault(); const r = histShown[histSel]; favForm = { cmd: r.cmd, id: r.fav?.id }; renderFavForm(); }
});
// Esc works wherever the focus is inside the overlay (after a click on the list the input no longer has it)
window.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || $hist.hidden) return;
  e.preventDefault(); e.stopPropagation();
  if (favForm) { favForm = null; histRender(); $histq.focus(); } else histClose();
}, true);

// ---------- global shortcuts ----------
window.addEventListener('keydown', e => {
  if (!$hist.hidden) return; // overlay handles its own keys
  const c = e.ctrlKey, s = e.shiftKey, a = e.altKey;
  const stop = () => { e.preventDefault(); e.stopPropagation(); };
  const tab = tabs[activeTab];

  if (c && !s && !a && e.code === 'KeyC') {
    const sel = tab && panes.get(tab.active)?.term.getSelection();
    if (sel) { stop(); void navigator.clipboard.writeText(sel); panes.get(tab!.active)!.term.clearSelection(); }
    return; // no selection -> let ^C through
  }
  if (c && s && e.code === 'KeyC') {
    const sel = tab && panes.get(tab.active)?.term.getSelection();
    if (sel) { stop(); void navigator.clipboard.writeText(sel); }
    return;
  }
  if (c && !s && !a && e.code === 'KeyT') { stop(); void newTab(); }
  else if (c && !s && !a && e.code === 'KeyW') { stop(); if (tab) void askClosePane(tab.active); }
  else if (c && !a && e.code === 'Tab') { stop(); switchTab((activeTab + (s ? -1 : 1) + tabs.length) % tabs.length); }
  else if (c && !s && !a && /^Digit[1-9]$/.test(e.code)) { stop(); switchTab(Number(e.code.slice(5)) - 1); }
  else if (c && s && e.code === 'KeyD') { stop(); void splitActive('row'); }
  else if (c && s && e.code === 'KeyE') { stop(); void splitActive('col'); }
  else if (a && !c && (e.code === 'ArrowLeft' || e.code === 'ArrowUp')) { stop(); moveFocus(-1); }
  else if (a && !c && (e.code === 'ArrowRight' || e.code === 'ArrowDown')) { stop(); moveFocus(1); }
  else if (c && !s && !a && e.code === 'KeyR') { stop(); void histOpen(); }
  else if (c && !s && !a && (e.code === 'Equal' || e.code === 'Minus' || e.code === 'Digit0')) {
    stop();
    for (const p of panes.values()) {
      void p;
    }
    setFont(e.code === 'Digit0' ? 14 : ui.fontSize + (e.code === 'Equal' ? 1 : -1));
  }
  else if (c && !s && !a && e.code === 'KeyB') { stop(); toggleSide(); }
  else if (c && s && !a && e.code === 'KeyB') { stop(); toggleFiles(); }
  else if (c && s && !a && e.code === 'KeyJ') { stop(); toggleTools(); }
}, true);

document.getElementById('newbtn')!.onclick = () => void newTab();

// ---------- layout: sidebar, explorer, settings, window controls ----------
const MAIN_MIN = 440; // the terminal never gets narrower than this (~45 columns): ConPTY clips prompts when squeezed further
const TOOLS_MIN = 300;
let mainMin = MAIN_MIN;
/** Width the active terminal needs so that nothing already on screen (long path, typed text) gets re-wrapped. */
function measureMainMin(): number {
  const tab = tabs[activeTab];
  const p = tab && panes.get(tab.active);
  const screen = p?.el.querySelector<HTMLElement>('.xterm-screen');
  if (!p || !screen || !p.term.cols || $main.offsetWidth < 80) return mainMin;
  const buf = p.term.buffer.active;
  let longest = 0;
  for (let y = buf.viewportY; y < buf.viewportY + p.term.rows; y++) {
    const l = buf.getLine(y);
    if (l) longest = Math.max(longest, l.translateToString(true).length);
  }
  const cell = screen.clientWidth / p.term.cols;
  const need = Math.ceil((longest + 4) * cell) + 8 + 14; // pane padding + scrollbar
  const used = (ui.side ? $side.offsetWidth : 0) + (ui.files ? $files.offsetWidth : 0);
  const cap = Math.max(MAIN_MIN, window.innerWidth - used - TOOLS_MIN - 80); // always leave room for the tools panel
  return Math.min(Math.max(MAIN_MIN, need), cap);
}
function applyMainMin() { mainMin = measureMainMin(); $main.style.minWidth = mainMin + 'px'; }
const $side = document.getElementById('side')!;
const $files = document.getElementById('files')!;
const $settings = document.getElementById('settings')!;
const $btnSide = document.getElementById('btnSide')!;
const $btnFiles = document.getElementById('btnFiles')!;
const $fsVal = document.getElementById('fsVal')!;

function applyLayout() {
  applyMainMin();
  $side.hidden = !ui.side;
  $files.hidden = !ui.files;
  $tools.hidden = !ui.tools;
  const wide = ui.tools && ui.wide;
  $tools.classList.toggle('wide', wide);
  document.body.classList.toggle('toolswide', wide);
  $tools.style.width = ui.toolsW + 'px';
  $btnTools.classList.toggle('on', ui.tools);
  $btnSide.classList.toggle('on', ui.side);
  $btnFiles.classList.toggle('on', ui.files);
  $fsVal.textContent = String(ui.fontSize);
  saveUi();
  requestAnimationFrame(fitAll);
  window.setTimeout(fitAll, 250);
}
function toggleSide() { ui.side = !ui.side; applyLayout(); }
function toggleFiles() {
  ui.files = !ui.files; applyLayout();
  if (ui.files) { syncExplorer(true); void explRender(); }
}
function setTheme(id: ThemeId) {
  ui.theme = id;
  document.documentElement.dataset.theme = id;
  for (const p of panes.values()) {
    p.term.options.theme = xtermTheme(id);
    try { (p.term as unknown as { clearTextureAtlas?: () => void }).clearTextureAtlas?.(); } catch { /* ignore */ }
    p.term.refresh(0, p.term.rows - 1);
  }
  saveUi();
}
const $themeCards = document.getElementById('themeCards')!;
function drawThemeCards() {
  $themeCards.replaceChildren(...THEME_LIST.map(t => {
    const b = document.createElement('button');
    b.className = 'themecard' + (t.id === ui.theme ? ' on' : '');
    b.innerHTML = '<div class="tn"><i></i><span></span></div><div class="tb"></div>';
    (b.querySelector('i') as HTMLElement).style.background = String(xtermTheme(t.id).background);
    (b.querySelector('.tn span') as HTMLElement).textContent = t.name;
    (b.querySelector('.tb') as HTMLElement).textContent = t.badge;
    b.onclick = () => { setTheme(t.id); drawThemeCards(); };
    return b;
  }));
}
function setFont(n: number) {
  ui.fontSize = Math.min(32, Math.max(8, n));
  for (const p of panes.values()) p.term.options.fontSize = ui.fontSize;
  applyLayout(); fitAll();
}
$btnSide.onclick = toggleSide;
$btnFiles.onclick = toggleFiles;
document.getElementById('fClose')!.onclick = toggleFiles;
void Promise.all([document.fonts.load('13px "JetBrains Mono Variable"'), document.fonts.load('13px "IBM Plex Mono"'), document.fonts.load('13px "Manrope Variable"')])
  .then(() => { applyLook(); }).catch(() => { /* fonts are optional */ });
function openSettings(v: boolean) { $settings.hidden = !v; if (v) { drawThemeCards(); syncLookUi(); } }
document.getElementById('btnSet')!.onclick = () => openSettings($settings.hidden);
document.getElementById('setClose')!.onclick = () => openSettings(false);
$settings.addEventListener('mousedown', ev => { if (ev.target === $settings) openSettings(false); });
window.addEventListener('keydown', e => { if (e.key === 'Escape' && !$settings.hidden) { e.preventDefault(); e.stopPropagation(); openSettings(false); } }, true);
$settings.querySelectorAll<HTMLElement>('.mtab').forEach(tb => {
  tb.onclick = () => {
    $settings.querySelectorAll<HTMLElement>('.mtab').forEach(x => x.classList.toggle('on', x === tb));
    document.getElementById('tab-appearance')!.hidden = tb.dataset.tab !== 'appearance';
    document.getElementById('tab-system')!.hidden = tb.dataset.tab !== 'system';
  };
});
// terminal look: font, line height, cursor, density. Cell size changes -> re-fit (fitPane keeps the cursor line intact).
const $lhSel = document.getElementById('lhSel') as HTMLSelectElement;
const $blinkOn = document.getElementById('blinkOn') as HTMLInputElement;
function syncLookUi() {
  { const fs = document.getElementById('fontSel') as HTMLSelectElement | null; if (fs) fs.value = ui.fontFamily; }
  $lhSel.value = String(ui.lineHeight); $blinkOn.checked = ui.cursorBlink;
  document.querySelectorAll<HTMLElement>('#cursorSeg .segb').forEach(b => b.classList.toggle('on', b.dataset.v === ui.cursorStyle));
  document.querySelectorAll<HTMLElement>('#densSeg .segb').forEach(b => b.classList.toggle('on', b.dataset.v === ui.density));
  $fsVal.textContent = String(ui.fontSize);
}
function applyLook() {
  document.documentElement.dataset.density = ui.density;
  for (const p of panes.values()) {
    const o = p.term.options;
    o.fontFamily = ui.fontFamily; o.fontSize = ui.fontSize; o.lineHeight = ui.lineHeight; o.cursorStyle = ui.cursorStyle; o.cursorBlink = ui.cursorBlink;
    try { (p.term as unknown as { clearTextureAtlas?: () => void }).clearTextureAtlas?.(); } catch { /* ignore */ }
  }
  dlog('look', { font: ui.fontFamily, size: ui.fontSize, lh: ui.lineHeight, cursor: ui.cursorStyle, density: ui.density });
  syncLookUi(); saveUi();
  requestAnimationFrame(fitAll); window.setTimeout(fitAll, 250);
}
const FONTS = [
  { name: 'JetBrains Mono', fam: "'JetBrains Mono Variable', 'Cascadia Mono', Consolas, monospace" },
  { name: 'IBM Plex Mono', fam: "'IBM Plex Mono', 'Cascadia Mono', Consolas, monospace" },
  { name: 'Cascadia Mono', fam: "'Cascadia Mono', Consolas, monospace" },
  { name: 'Consolas', fam: 'Consolas, monospace' },
];
if (!FONTS.some(f => f.fam === ui.fontFamily)) ui.fontFamily = FONTS[0].fam;
async function setFontFamily(fam: string) {
  ui.fontFamily = fam;
  syncLookUi(); // highlight at once
  const first = fam.split(',')[0].trim();
  try { await Promise.all([document.fonts.load(`400 ${ui.fontSize}px ${first}`, 'Abc Абв 123'), document.fonts.load(`700 ${ui.fontSize}px ${first}`, 'Abc Абв 123')]); } catch { /* system font */ }
  applyLook();
}
const $fontSel = document.getElementById('fontSel') as HTMLSelectElement;
for (const f of FONTS) {
  const o = document.createElement('option');
  o.value = f.fam; o.textContent = f.name; o.style.fontFamily = f.fam;
  $fontSel.append(o);
}
$fontSel.value = ui.fontFamily;
$fontSel.onchange = () => { void setFontFamily($fontSel.value); };
$lhSel.onchange = () => { ui.lineHeight = Number($lhSel.value) || 1.2; applyLook(); };
$blinkOn.onchange = () => { ui.cursorBlink = $blinkOn.checked; applyLook(); };
document.querySelectorAll<HTMLElement>('#cursorSeg .segb').forEach(b => { b.onclick = () => { ui.cursorStyle = b.dataset.v as typeof ui.cursorStyle; applyLook(); }; });
document.querySelectorAll<HTMLElement>('#densSeg .segb').forEach(b => { b.onclick = () => { ui.density = b.dataset.v as typeof ui.density; applyLook(); }; });
document.getElementById('fsMinus')!.onclick = () => setFont(ui.fontSize - 1);
const $btnKey = document.getElementById('btnKey') as HTMLButtonElement;
const $hkOn = document.getElementById('hkOn') as HTMLInputElement;
const $hkKeys = document.getElementById('hkKeys') as HTMLInputElement;
const $hkMode = document.getElementById('hkMode') as HTMLSelectElement;
function refreshKeyBtn() {
  $btnKey.hidden = !ui.hotkeyOn;
  $btnKey.innerHTML = ic('mic', 14);
  const kl = document.createElement('span'); kl.className = 'k'; kl.textContent = ui.hotkey; $btnKey.append(kl);
  if (keyHeld) { const hs = document.createElement('span'); hs.style.fontSize = '10px'; hs.textContent = 'зажата'; $btnKey.append(hs); }
  $btnKey.classList.toggle('on', keyHeld);
  $btnKey.title = ui.hotkeyMode === 'tap' ? `Нажать ${ui.hotkey}` : keyHeld ? `${ui.hotkey} зажата — клик отпустит` : `Клик зажмёт ${ui.hotkey}, второй клик отпустит`;
}
async function pressKey(action: 'down' | 'up' | 'tap') {
  const keys = parseCombo(ui.hotkey);
  if (!keys) return;
  keySwallowUntil = Date.now() + 400;
  await invoke('send_key', { keys, action });
}
$btnKey.onmousedown = ev => ev.preventDefault(); // keep the focus in the terminal line
$btnKey.onclick = async () => {
  try {
    if (ui.hotkeyMode === 'tap') await pressKey('tap');
    else { await pressKey(keyHeld ? 'up' : 'down'); keyHeld = !keyHeld; }
  } catch (e) {
    $btnKey.classList.add('err'); $btnKey.title = String(e);
    window.setTimeout(() => $btnKey.classList.remove('err'), 2500);
  }
  refreshKeyBtn();
  const t = tabs[activeTab]; if (t) panes.get(t.active)?.term.focus();
};
async function releaseKey() { if (keyHeld) { keyHeld = false; try { await pressKey('up'); } catch { /* ignore */ } refreshKeyBtn(); } }
const $dbgOn = document.getElementById('dbgOn') as HTMLInputElement;
$dbgOn.checked = ui.debug; $dbgOn.onchange = () => { ui.debug = $dbgOn.checked; saveUi(); };
$hkOn.checked = ui.hotkeyOn; $hkKeys.value = ui.hotkey; $hkMode.value = ui.hotkeyMode;
$hkOn.onchange = () => { ui.hotkeyOn = $hkOn.checked; if (!ui.hotkeyOn) void releaseKey(); saveUi(); refreshKeyBtn(); };
$hkMode.onchange = () => { void releaseKey(); ui.hotkeyMode = $hkMode.value; saveUi(); refreshKeyBtn(); };
$hkKeys.oninput = () => {
  const ok = !!parseCombo($hkKeys.value);
  $hkKeys.classList.toggle('bad', !ok);
  if (ok) { void releaseKey(); ui.hotkey = $hkKeys.value.trim(); saveUi(); refreshKeyBtn(); }
};
refreshKeyBtn();

// build badge: dev / prod, version, build time
void invoke<{ version: string; channel: string; built: number }>('app_info').then(i => {
  const b = document.getElementById('verBadge')!;
  const d = i.built ? new Date(i.built * 1000) : null;
  const t = d ? ` · ${d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })} ${d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}` : '';
  b.textContent = `${i.channel.toUpperCase()} v${i.version}${t}`;
  b.classList.add(i.channel);
  b.title = i.channel === 'dev' ? 'Сборка для разработки (отдельные данные)' : 'Рабочая сборка';
  document.title = `MiniTerm ${i.channel === 'dev' ? '[DEV] ' : ''}v${i.version}`;
  appChannel = i.channel;
  if (i.channel === 'prod') window.setTimeout(() => void checkUpdate(false), 4000);
}).catch(() => { /* not in tauri */ });

// ---------- self-update from GitHub ----------
type UpdInfo = { current: string; latest: string; newer: boolean; notes: string; asset_url: string; page: string };
let appChannel = '';
const $updBtn = document.getElementById('btnUpd') as HTMLButtonElement;
const $updStatus = document.getElementById('updStatus')!;
let pendingUpd: UpdInfo | null = null;
async function offerUpdate(u: UpdInfo) {
  if (!u.asset_url) { $updStatus.textContent = `v${u.latest}: в релизе нет exe-файла`; return; }
  const notes = u.notes.trim().slice(0, 500);
  const ok = await confirmDialog(`Обновить до ${u.latest}?`,
    `Сейчас v${u.current}. Приложение закроется, скачает обновление с GitHub и запустится само.${notes ? '\n\n' + notes : ''}`, 'Обновить и перезапустить');
  if (!ok) return;
  $updStatus.textContent = 'Скачиваю…';
  try {
    await invoke('apply_update', { assetUrl: u.asset_url });
    await releaseKey(); saveNow();
    await win.destroy();
  } catch (e) { $updStatus.textContent = '✗ ' + String(e); }
}
async function checkUpdate(manual: boolean) {
  if (manual) $updStatus.textContent = 'Проверяю…';
  try {
    const u = await invoke<UpdInfo>('check_update');
    if (u.newer) {
      pendingUpd = u;
      $updBtn.hidden = false; $updBtn.textContent = `⬆ ${u.latest}`; $updBtn.title = `Доступно обновление: ${u.latest}`;
      $updStatus.textContent = `Доступна ${u.latest}`;
      if (manual) await offerUpdate(u);
    } else if (manual) $updStatus.textContent = `Установлена последняя версия (v${u.current})`;
  } catch (e) { if (manual) $updStatus.textContent = '✗ ' + String(e); }
}
$updBtn.onclick = () => { if (pendingUpd) void offerUpdate(pendingUpd); };
document.getElementById('updCheck')!.onclick = () => void checkUpdate(true);

document.getElementById('fsPlus')!.onclick = () => setFont(ui.fontSize + 1);
document.getElementById('resetLayout')!.onclick = () => {
  try { localStorage.removeItem(STORE_KEY); } catch { /* ignore */ }
  window.removeEventListener('beforeunload', saveNow);
  location.reload();
};
document.getElementById('btnHist')!.onclick = () => void histOpen();
const win = getCurrentWindow();
document.getElementById('wMin')!.onclick = () => void win.minimize();
document.getElementById('wMax')!.onclick = () => void win.toggleMaximize();
document.getElementById('wClose')!.onclick = () => void win.close();
void win.onCloseRequested(async ev => {
  ev.preventDefault();
  const ok = await confirmDialog('Закрыть MiniTerm?', 'Все вкладки закроются, запущенные процессы (в том числе агенты) будут оборваны.', 'Закрыть приложение');
  if (ok) { await releaseKey(); saveNow(); await win.destroy(); }
});

// ---------- tools panel (plugins) ----------
const $tools = document.getElementById('tools')!;
const $ttabs = document.getElementById('ttabs')!;
const $tbody = document.getElementById('tbody')!;
const $btnTools = document.getElementById('btnTools')!;
const $sideplug = document.getElementById('sideplug')!;
const sideLayout = initSideLayout({
  side: document.getElementById('side')!, head: document.querySelector('#side .shead')!,
  tablist: document.getElementById('tablist')!, split: document.getElementById('sidesplit')!, plug: $sideplug,
  getSplit: () => ui.sideSplit, setSplit: v => { ui.sideSplit = v; saveUi(); },
});
const sideSections = new Map<string, HTMLElement>();
function updateSideSections() {
  let any = false;
  for (const [id, el] of sideSections) { const on = ui.tools && ui.tool === id; el.hidden = !on; any ||= on; }
  $sideplug.hidden = !any;
  if (any) sideLayout.setArea('req');
  sideLayout.schedule();
  requestAnimationFrame(fitAll);
}
const apiFor = (id: string): PluginApi => ({
  ...pluginApi,
  sidebar: () => {
    let el = sideSections.get(id);
    if (!el) { el = document.createElement('div'); el.className = 'sideplug-sec'; sideSections.set(id, el); $sideplug.appendChild(el); updateSideSections(); }
    return el;
  },
});
const pluginApi: PluginApi = {
  getSelection: () => { const t = tabs[activeTab]; return (t && panes.get(t.active)?.term.getSelection()) || ''; },
  copy: text => { void navigator.clipboard.writeText(text); },
  invoke: <T,>(cmd: string, args?: Record<string, unknown>) => invoke<T>(cmd, args),
};
const mounted = new Map<string, { pane: HTMLElement; handle: PluginHandle | void }>();

function selectTool(id: string) {
  const pl = plugins.find(p => p.id === id) ?? plugins[0];
  ui.tool = pl.id;
  if (!mounted.has(pl.id)) {
    const pane = document.createElement('div');
    pane.className = 'tpane';
    $tbody.appendChild(pane);
    mounted.set(pl.id, { pane, handle: pl.mount(pane, apiFor(pl.id)) });
  }
  for (const [pid, m] of mounted) m.pane.hidden = pid !== pl.id;
  $ttabs.querySelectorAll('.ttab').forEach(b => b.classList.toggle('on', (b as HTMLElement).dataset.id === pl.id));
  updateSideSections();
  saveUi();
}
for (const pl of plugins) {
  const b = document.createElement('button');
  b.className = 'ttab'; b.dataset.id = pl.id; b.innerHTML = ic(pl.icon, 14);
  const bl = document.createElement('span'); bl.textContent = pl.title; b.append(bl);
  b.onclick = () => selectTool(pl.id);
  $ttabs.appendChild(b);
}
function toggleTools(force?: boolean) {
  ui.tools = force ?? !ui.tools;
  applyLayout();
  if (ui.tools) selectTool(ui.tool);
  updateSideSections();
}
function openInTool(path: string): boolean {
  const ext = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
  const pl = plugins.find(p => p.exts?.includes(ext));
  if (!pl) return false;
  toggleTools(true);
  selectTool(pl.id);
  mounted.get(pl.id)?.handle?.open?.(path);
  return true;
}
$btnTools.onclick = () => toggleTools();
document.getElementById('tClose')!.onclick = () => toggleTools(false);
document.getElementById('tWide')!.onclick = () => { ui.wide = !ui.wide; applyLayout(); };
document.getElementById('tgrip')!.onmousedown = ev => {
  ev.preventDefault();
  applyMainMin();
  if (ui.wide) { ui.wide = false; applyLayout(); }
  const move = (m: MouseEvent) => {
    const used = (ui.side ? $side.offsetWidth : 0) + (ui.files ? $files.offsetWidth : 0);
    ui.toolsW = Math.min(window.innerWidth - used - mainMin, Math.max(TOOLS_MIN, window.innerWidth - m.clientX));
    $tools.style.width = ui.toolsW + 'px';
    fitAll();
  };
  const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); saveUi(); };
  window.addEventListener('mousemove', move);
  window.addEventListener('mouseup', up);
};

// ---------- mini explorer ----------
type Ent = { name: string; dir: boolean };
type Found = { path: string; dir: boolean };
const $ftree = document.getElementById('ftree')!;
const $fq = document.getElementById('fq') as HTMLInputElement;
const $fpath = document.getElementById('fpath')!;
let explRoot = '';
let lastSync = '';
let explToken = 0;
const expanded = new Set<string>();
const dirCache = new Map<string, Ent[]>();
let fqTimer: number | undefined;

const joinPath = (a: string, b: string) => a.replace(/[\\/]+$/, '') + '\\' + b;
const parentPath = (p: string) => {
  const s = p.replace(/[\\/]+$/, '');
  const i = Math.max(s.lastIndexOf('\\'), s.lastIndexOf('/'));
  return i <= 2 ? s.slice(0, 3) : s.slice(0, i);
};
const psQuote = (p: string) => `'${p.replace(/'/g, "''")}'`;

function sendToActive(text: string) {
  const tab = tabs[activeTab];
  if (tab) { void invoke('pty_write', { id: tab.active, data: text }); panes.get(tab.active)?.term.focus(); }
}
function cdTo(path: string) { sendToActive(`cd ${psQuote(path)}\r`); }

function syncExplorer(force = false) {
  const cwd = panes.get(tabs[activeTab]?.active ?? -1)?.cwd ?? '';
  if (cwd && (cwd !== lastSync || force)) {
    lastSync = cwd; explRoot = cwd;
    if (ui.files) void explRender();
  }
}

function fileRow(kind: 'file' | 'dir' | 'dir-open', name: string, dir: boolean, indent: number, sub?: string): HTMLElement {
  const r = document.createElement('div');
  r.className = 'fr' + (dir ? ' dir' : '');
  r.style.paddingLeft = `${8 + indent * 14}px`;
  const icn = document.createElement('span'); icn.className = 'ic';
  icn.innerHTML = kind === 'file' ? '<span style="width:12px"></span>' + ic('file', 14) : ic(kind === 'dir-open' ? 'chevron-down' : 'chevron-right', 12) + ic('folder', 14);
  const nm = document.createElement('span'); nm.textContent = name;
  r.append(icn, nm);
  if (sub) { const s = document.createElement('span'); s.className = 'sub'; s.textContent = sub; r.append(s); }
  return r;
}

async function loadDir(p: string): Promise<Ent[]> {
  const hit = dirCache.get(p);
  if (hit) return hit;
  try { const r = await invoke<Ent[]>('list_dir', { path: p }); dirCache.set(p, r); return r; } catch { return []; }
}

async function addDir(frag: DocumentFragment, p: string, depth: number, token: number) {
  const ents = await loadDir(p);
  for (const e of ents) {
    if (token !== explToken) return;
    const full = joinPath(p, e.name);
    const open = e.dir && expanded.has(full);
    const row = fileRow(e.dir ? (open ? 'dir-open' : 'dir') : 'file', e.name, e.dir, depth);
    row.onclick = () => {
      if (!e.dir) return;
      if (open) expanded.delete(full); else expanded.add(full);
      void explRender();
    };
    row.ondblclick = () => { if (e.dir) cdTo(full); else if (!openInTool(full)) sendToActive(psQuote(full) + ' '); };
    frag.appendChild(row);
    if (open) await addDir(frag, full, depth + 1, token);
  }
}

async function explRender() {
  const token = ++explToken;
  $fpath.textContent = explRoot;
  $fpath.title = explRoot;
  if (!explRoot) { $ftree.replaceChildren(); return; }
  const frag = document.createDocumentFragment();
  const q = $fq.value.trim();
  if (q.length >= 2) {
    const res = await invoke<Found[]>('search_paths', { root: explRoot, query: q }).catch(() => [] as Found[]);
    if (token !== explToken) return;
    for (const f of res) {
      const rel = f.path.startsWith(explRoot) ? f.path.slice(explRoot.length).replace(/^[\\/]/, '') : f.path;
      const row = fileRow(f.dir ? 'dir' : 'file', basename(f.path), f.dir, 0, parentPath(rel) === rel ? '' : rel);
      row.title = f.path;
      row.onclick = () => { if (f.dir) { explRoot = f.path; $fq.value = ''; void explRender(); } };
      row.ondblclick = () => { if (f.dir) cdTo(f.path); else if (!openInTool(f.path)) sendToActive(psQuote(f.path) + ' '); };
      frag.appendChild(row);
    }
  } else {
    await addDir(frag, explRoot, 0, token);
  }
  if (token !== explToken) return;
  $ftree.replaceChildren(frag);
}

document.getElementById('fUp')!.onclick = () => { if (explRoot) { explRoot = parentPath(explRoot); void explRender(); } };
document.getElementById('fRef')!.onclick = () => { dirCache.clear(); void explRender(); };
$fq.addEventListener('input', () => { clearTimeout(fqTimer); fqTimer = window.setTimeout(() => void explRender(), 250); });

// ---------- boot ----------
async function restoreNode(s: SNode, ids: number[]): Promise<Node> {
  if (s.t === 'leaf') {
    const id = await createPane(s.cwd);
    ids.push(id);
    return { t: 'leaf', id };
  }
  const a = await restoreNode(s.a, ids);
  const b = await restoreNode(s.b, ids);
  return { t: 'split', dir: s.dir, a, b, r: s.r };
}

applyLayout();
if (ui.tools) selectTool(ui.tool);
(async () => {
  const st = loadState();
  if (st) {
    for (const t of st.tabs) {
      const ids: number[] = [];
      const root = await restoreNode(t.root, ids);
      tabs.push({ root, active: ids[Math.min(t.active, ids.length - 1)] ?? ids[0] });
    }
    activeTab = Math.min(st.activeTab, tabs.length - 1);
    render();
  } else {
    await newTab('');
  }
})();
