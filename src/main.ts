import { exportSettings, importSettings } from './settings-io'; // first: applies imported settings before anything reads them
import { initKeyNav } from './keynav';
import './style.css';
import { t, tErr, translateDom, lang, setLang, LANGS, type Lang } from './i18n';
import '@fontsource-variable/manrope';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/cyrillic-400.css';
import '@fontsource/ibm-plex-mono/latin-700.css';
// more terminal fonts (see fonts.ts); the browser loads a file only when its font is used
import '@fontsource/fira-code/latin-400.css';
import '@fontsource/fira-code/cyrillic-400.css';
import '@fontsource/fira-code/latin-700.css';
import '@fontsource/fira-code/cyrillic-700.css';
import '@fontsource/source-code-pro/latin-400.css';
import '@fontsource/source-code-pro/cyrillic-400.css';
import '@fontsource/source-code-pro/latin-700.css';
import '@fontsource/source-code-pro/cyrillic-700.css';
import '@fontsource/victor-mono/latin-400.css';
import '@fontsource/victor-mono/cyrillic-400.css';
import '@fontsource/victor-mono/latin-700.css';
import '@fontsource/victor-mono/cyrillic-700.css';
import '@fontsource/inconsolata/latin-400.css';
import '@fontsource/inconsolata/latin-700.css';
import '@fontsource/space-mono/latin-400.css';
import '@fontsource/space-mono/latin-700.css';
import '@fontsource/vt323/latin-400.css';
import '@fontsource/silkscreen/latin-400.css';
import '@fontsource/silkscreen/latin-700.css';
import '@fontsource/courier-prime/latin-400.css';
import '@fontsource/courier-prime/latin-700.css';
import '@fontsource/share-tech-mono/latin-400.css';
import '@fontsource/syne-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/cyrillic-700.css';
import './fonts-ui.css'; // Inter, Source Sans 3, Open Sans, Noto Sans, Rubik, Golos Text, Onest, Nunito Sans (latin + cyrillic only)
import '@fontsource/roboto/latin-400.css';
import '@fontsource/roboto/cyrillic-400.css';
import '@fontsource/roboto/latin-500.css';
import '@fontsource/roboto/cyrillic-500.css';
import '@fontsource/roboto/latin-600.css';
import '@fontsource/roboto/cyrillic-600.css';
import '@fontsource/roboto/latin-700.css';
import '@fontsource/roboto/cyrillic-700.css';
import '@fontsource/pt-sans/latin-400.css';
import '@fontsource/pt-sans/cyrillic-400.css';
import '@fontsource/pt-sans/latin-700.css';
import '@fontsource/pt-sans/cyrillic-700.css';
import '@fontsource/fira-sans/latin-400.css';
import '@fontsource/fira-sans/cyrillic-400.css';
import '@fontsource/fira-sans/latin-500.css';
import '@fontsource/fira-sans/cyrillic-500.css';
import '@fontsource/fira-sans/latin-600.css';
import '@fontsource/fira-sans/cyrillic-600.css';
import '@fontsource/fira-sans/latin-700.css';
import '@fontsource/fira-sans/cyrillic-700.css';
import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/cyrillic-400.css';
import '@fontsource/ibm-plex-sans/latin-500.css';
import '@fontsource/ibm-plex-sans/cyrillic-500.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import '@fontsource/ibm-plex-sans/cyrillic-600.css';
import '@fontsource/ibm-plex-sans/latin-700.css';
import '@fontsource/ibm-plex-sans/cyrillic-700.css';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebglAddon } from '@xterm/addon-webgl';
import { Unicode11Addon } from '@xterm/addon-unicode11';
import { SearchAddon } from '@xterm/addon-search';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { getCurrentWindow, availableMonitors, UserAttentionType } from '@tauri-apps/api/window';
import * as aw from './agentwatch';
import { PhysicalPosition, PhysicalSize } from '@tauri-apps/api/dpi';
import { initSideLayout } from './sidelayout';
import { initHelp } from './help';
import { closePhrases, initPhrases, phraseEditor, togglePhrases } from './phrases';
import { THEME_LIST, THEME_CATS, isThemeId, xtermTheme, themeMainColor, themeAccent, psReadLineScript, type ThemeId } from './themes';
import { FONTS, FONT_CATS, UI_FONTS } from './fonts';
import { ic, fileIcon, hydrateIcons } from './icons';
import { createPanel } from './xplorer';
import { createQuickBar, pushRecent } from './quick';
import { favs, loadFavs, saveFavs, findFav, folderNames, upsertFav, removeFav, DEFAULT_FOLDER, type Fav } from './favorites';
import { plugins, type PluginApi, type PluginHandle } from './plugins';
import { loadExternalPlugins } from './plugins/external';
import { decorSettings } from './decor';
import { h as domH, btn as domBtn } from './plugins/dom';
import { initStt, mountSttSettings } from './stt';
import { convert, lastWordAt, runAt, retype, track, type Cyr } from './layoutfix';

// ---------- UI settings ----------
const UI_KEY = 'miniterm.ui.v1';
const ui = { side: true, sideMin: false, copyOnSelect: true, files: false, xpMode: false, xpW: 560, xpDual: false, xpPct: 50, tools: false, wide: false, toolsW: 440, tool: 'json', fontSize: 14, sideSplit: null as number | null, debug: false, theme: 'dark' as ThemeId, bgColor: '', gamma: 0, gammaAll: true,
  uiFont: 'manrope', fontFamily: "'JetBrains Mono Variable', 'Cascadia Mono', Consolas, monospace", lineHeight: 1.2, cursorStyle: 'block' as 'block' | 'bar' | 'underline', cursorBlink: true, webgl: true, glSleep: false, scrollback: 10000, debugAt: 0, resumeMode: 'ask' as 'ask' | 'auto' | 'off', density: 'compact' as 'compact' | 'comfortable', tabsDrag: true, tabSort: 'manual' as 'manual' | 'type' | 'alpha', layoutKey: 'shift2' as 'shift2' | 'ctrl2' | 'pause' | 'off', layoutCyr: 'auto' as 'auto' | Cyr };
try { Object.assign(ui, JSON.parse(localStorage.getItem(UI_KEY) || '{}')); } catch { /* ignore */ }
if (!isThemeId(ui.theme)) ui.theme = 'dark';
// the debug log writes on every cursor move: it is switched off by itself after a day so it does not stay on for months
if (ui.debug && (!ui.debugAt || Date.now() - ui.debugAt > 24 * 3600_000)) { ui.debug = false; ui.debugAt = 0; try { localStorage.setItem(UI_KEY, JSON.stringify(ui)); } catch { /* ignore */ } }
if (!/^#[0-9a-f]{6}$/i.test(ui.bgColor)) ui.bgColor = '';
ui.gamma = Math.max(-50, Math.min(50, Number(ui.gamma) || 0));
ui.fontFamily = ui.fontFamily.replace(/'JetBrains Mono'(?! Variable)/, "'JetBrains Mono Variable'");
// terminal background: theme colour by default, or a chosen colour; "gamma" lightens (+) or darkens (-) it
function shadeHex(hex: string, g: number): string {
  const k = Math.abs(g) / 100, to = g > 0 ? 255 : 0;
  const ch = [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + to * k).toString(16).padStart(2, '0'));
  return '#' + ch.join('');
}
function termBg(id: ThemeId): string {
  const base = ui.bgColor || String(xtermTheme(id).background);
  return ui.gamma ? shadeHex(base, ui.gamma) : base;
}
function effTheme(id: ThemeId) { const bg = termBg(id); return { ...xtermTheme(id), background: bg, cursorAccent: bg }; }
function applyTermBg() { document.documentElement.style.setProperty('--bg-terminal', termBg(ui.theme)); }
// gamma for the whole interface: the surface and border colours of the theme are shaded the same way (when ui.gammaAll is on)
const GAMMA_VARS = ['--bg-app', '--bg-surface', '--bg-elevated', '--bg-hover', '--bg-active', '--border-subtle', '--border-default'];
function applyUiGamma() {
  const root = document.documentElement;
  for (const v of GAMMA_VARS) root.style.removeProperty(v); // back to the theme's own values
  if (!ui.gamma || !ui.gammaAll) return;
  const cs = getComputedStyle(root);
  for (const v of GAMMA_VARS) { const c = cs.getPropertyValue(v).trim(); if (/^#[0-9a-f]{6}$/i.test(c)) root.style.setProperty(v, shadeHex(c, ui.gamma)); }
}
document.documentElement.dataset.theme = ui.theme;
applyTermBg(); applyUiGamma();
window.addEventListener('load', applyUiGamma);
if (ui.density !== 'compact' && ui.density !== 'comfortable') ui.density = 'compact';
if (!UI_FONTS.some(f => f.id === ui.uiFont)) ui.uiFont = UI_FONTS[0].id;
function applyUiFont() { document.documentElement.style.setProperty('--font-ui', (UI_FONTS.find(f => f.id === ui.uiFont) ?? UI_FONTS[0]).fam); }
applyUiFont();
document.documentElement.dataset.density = ui.density;
hydrateIcons();
translateDom(document.body);
function saveUi() { try { localStorage.setItem(UI_KEY, JSON.stringify(ui)); } catch { /* ignore */ } }

// ---------- model ----------
type Leaf = { t: 'leaf'; id: number };
type Split = { t: 'split'; dir: 'row' | 'col'; a: Node; b: Node; r: number };
type Node = Leaf | Split;
type Tab = { root: Node; active: number; name?: string };
type Pane = {
  id: number; term: Terminal; fit: FitAddon; search: SearchAddon; el: HTMLElement; cwd: string;
  unlisten: UnlistenFn[]; spawned: boolean; gl?: WebglAddon;
  sid: string; agent?: AgentRec; pendingResume?: string; hold?: boolean; idleCnt?: number; restore?: string; resumedAt?: number; agentAt?: number; sentAt?: number; typedAt?: number; sawWork?: boolean; toEnd?: () => void; chatAtEnd?: () => void; clocks?: string; clockAt?: number; rsAt?: number; lastData: number;
  boot?: { since: number; kind: 'shell' | 'agent'; label: string; typed: number; bytes: number; calm: number; warned?: boolean; dismissed?: boolean; badge?: HTMLElement };
  /** What is known to be before the cursor (see layoutfix.track), and the last layout fix, to go further or back. */
  tail?: string; fix?: { orig: string; now: string; step: 1 | 2 };
  exitTyped?: boolean; respawnedAt?: number; lastAgent?: { rec: AgentRec; at: number };
  /** Provider keys given to this pane's shell, and the label shown in the pane when the agent was started from the provider pool. */
  envKeys?: EnvKey[]; pool?: string; poolTag?: string; relaunchUntil?: number;
  /** The shell could not be started: the pane says why and Enter tries again. */
  spawnErr?: boolean;
  /** Put to sleep from the tab menu: no process runs; the screen, the folder and the agent record wait for "Wake". */
  asleep?: boolean; sleepEl?: HTMLElement;
  /** A shell other than PowerShell ('cmd', 'gitbash', 'wsl:<name>'): a plain terminal - no agent memory, no restart when it ends. */
  shell?: string; spawnedAt?: number;
  /** Agent status shown on the tab: output flowing / silent / asking a question; wq = the question line, wAt = when it began, wRemind = last alert. */
  /** Screen text cached for saveScreens: a pane whose output has not changed is not read again (scrData = lastData at that read). */
  scrData?: number; scrText?: string; qSince?: number;
  wst?: 'busy' | 'quiet' | 'ask'; wSig?: string; wSigAt?: number; wq?: string; wAt?: number; wRemind?: number;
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
/** Keys handed to a shell as environment variables: only names and ids, never the secret (it is read in Rust). */
type EnvKey = { var: string; key_id: string; value?: string };
type AgentRec = { key: string; cmd: string; cwd: string; env?: EnvKey[]; pool?: string; tag?: string };
type SNode = { t: 'leaf'; cwd: string; sid?: string; agent?: AgentRec; shell?: string; asleep?: boolean } | { t: 'split'; dir: 'row' | 'col'; a: SNode; b: SNode; r: number };
type SState = { tabs: { root: SNode; active: number; name?: string }[]; activeTab: number };

function ser(n: Node, activeId: number, out: { idx: number }): SNode {
  if (n.t === 'leaf') {
    if (n.id === activeId) out.idx = leafOrder;
    leafOrder++;
    const p = panes.get(n.id);
    const agent = p?.agent; // cleared only by the watcher (agentWatch), never at save/close time
    return { t: 'leaf', cwd: p?.cwd ?? '', sid: p?.sid, agent, shell: p?.shell, asleep: p?.asleep || undefined };
  }
  return { t: 'split', dir: n.dir, a: ser(n.a, activeId, out), b: ser(n.b, activeId, out), r: n.r };
}
let leafOrder = 0;

let saveTimer: number | undefined;
function save() {
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(saveNow, 400);
}
const cleanName = (n: unknown) => (typeof n === 'string' && n.trim() ? n.trim().slice(0, 60) : undefined);
function snapshot(): SState {
  return {
    activeTab,
    tabs: tabs.map(t => {
      leafOrder = 0;
      const out = { idx: 0 };
      const root = ser(t.root, t.active, out);
      return { root, active: out.idx, name: t.name || undefined };
    }),
  };
}
function saveNow() {
  if (!tabs.length) return; // never overwrite the saved layout with an empty one (e.g. when startup failed half-way)
  try { localStorage.setItem(STORE_KEY, JSON.stringify(snapshot())); } catch { /* ignore */ }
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

// ---------- diagnostics: page heartbeat + long tasks + errors (the watchdog in Rust writes hang.log) ----------
window.setInterval(() => { void invoke('js_beat', { note: null }).catch(() => {}); }, 1000);
try {
  new PerformanceObserver(list => {
    for (const e of list.getEntries()) if (e.duration > 150) void invoke('js_beat', { note: `long task ${Math.round(e.duration)} ms` }).catch(() => {});
  }).observe({ entryTypes: ['longtask'] });
} catch { /* not supported */ }
// long animation frames name the script that held the page (a plain long task does not): the evidence for tuning
try {
  new PerformanceObserver(list => {
    for (const e of list.getEntries() as unknown as { duration: number; blockingDuration?: number; scripts?: { sourceFunctionName?: string; invoker?: string; sourceURL?: string; duration?: number }[] }[]) {
      if (e.duration < 200) continue;
      const sc = [...(e.scripts ?? [])].sort((a, b) => (b.duration ?? 0) - (a.duration ?? 0))[0];
      void invoke('js_beat', { note: `slow frame ${Math.round(e.duration)} ms (blocking ${Math.round(e.blockingDuration ?? 0)})` + (sc ? ` script ${sc.invoker ?? ''} ${sc.sourceFunctionName ?? ''} ${(sc.sourceURL ?? '').split('/').pop()} ${Math.round(sc.duration ?? 0)} ms` : '') }).catch(() => {});
    }
  }).observe({ type: 'long-animation-frame', buffered: true } as PerformanceObserverInit);
} catch { /* not supported */ }
// start-up marks (ms since the page began loading), written once a few seconds after the start
const bootMarks: string[] = [];
const mark = (n: string) => { bootMarks.push(`${n}=${Math.round(performance.now())}`); };
window.setTimeout(() => { void invoke('js_beat', { note: 'boot (ms from page start): ' + bootMarks.join(' ') }).catch(() => {}); }, 6000);
let ptyEv = 0, ptyBytes = 0;   // terminal output events and characters since the last mem line
window.addEventListener('error', e => { void invoke('js_beat', { note: `error: ${e.message}` }).catch(() => {}); });
window.addEventListener('unhandledrejection', e => { void invoke('js_beat', { note: `rejection: ${String(e.reason).slice(0, 200)}` }).catch(() => {}); });

interface CtxItem { label: string; hint?: string; off?: boolean; run: () => void }
let ctxMenu: HTMLElement | null = null;
function closeCtxMenu() { ctxMenu?.remove(); ctxMenu = null; }
function showCtxMenu(x: number, y: number, items: CtxItem[]) {
  closeCtxMenu();
  const m = document.createElement('div'); m.className = 'fitpop ctxm';
  for (const it of items) {
    const r = document.createElement('div'); r.className = 'fitpop-i ctxi' + (it.off ? ' off' : '');
    const l = document.createElement('span'); l.textContent = it.label; r.append(l);
    if (it.hint) { const k = document.createElement('span'); k.className = 'ctxk'; k.textContent = it.hint; r.append(k); }
    r.onclick = () => { closeCtxMenu(); if (!it.off) it.run(); };
    m.append(r);
  }
  document.body.append(m); ctxMenu = m;
  m.style.left = Math.max(4, Math.min(x, window.innerWidth - m.offsetWidth - 4)) + 'px';
  m.style.top = Math.max(4, Math.min(y, window.innerHeight - m.offsetHeight - 4)) + 'px';
}
window.addEventListener('mousedown', e => { if (ctxMenu && !ctxMenu.contains(e.target as HTMLElement)) closeCtxMenu(); }, true);
window.addEventListener('keydown', e => { if (e.key === 'Escape') closeCtxMenu(); }, true);
window.addEventListener('blur', closeCtxMenu);

/** Clipboard write through Windows itself: the web clipboard refuses when the window has lost focus, which on a loaded
 *  machine happens before a late copy runs (the clipboard then keeps the previous value). Web paths are the fallback.
 *  Writes are chained so that the last copy wins. */
let copyChain: Promise<unknown> = Promise.resolve();
function copyText(text: string): Promise<boolean> {
  const done = copyChain.then(() => writeClipboard(text));
  copyChain = done;
  return done;
}
async function writeClipboard(text: string): Promise<boolean> {
  try { await invoke('clip_write', { text }); return true; }
  catch (e) { dlog('copy-native', { err: String(e) }); }
  try { await navigator.clipboard.writeText(text); return true; }
  catch (e) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      document.body.append(ta); ta.select();
      const ok = document.execCommand('copy'); ta.remove();
      dlog('copy-fallback', { ok, err: String(e) });
      return ok;
    } catch { dlog('copy-failed', { err: String(e) }); return false; }
  }
}

// ---------- agents: remember what runs in a pane so it can be resumed after a restart ----------
const newSid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const PROMPT_RE = /^PS [^>]*>/;
function cursorLine(term: Terminal): string {
  const b = term.buffer.active;
  return b.getLine(b.baseY + b.cursorY)?.translateToString(true) ?? '';
}
/** Idle shell prompt: the cursor sits on an EMPTY prompt and nothing is drawn below it. A full-screen agent that parks its
 *  cursor on an old `PS ...> agent` line (qodercli picker) is not an idle shell. */
function atShellPrompt(term: Terminal): boolean {
  const b = term.buffer.active;
  const row = b.baseY + b.cursorY;
  const m = PROMPT_RE.exec(b.getLine(row)?.translateToString(true) ?? '');
  if (!m || (b.getLine(row)?.translateToString(true) ?? '').slice(m[0].length).trim()) return false;
  for (let i = row + 1; i < b.length; i++) if (b.getLine(i)?.translateToString(true).trim()) return false;
  return true;
}
const hasRe = (cmd: string, re: RegExp) => re.test(' ' + cmd + ' ');
const claudeLike = (bin: string) => ({
  key: bin, bins: [bin],
  resume: (cmd: string, picker: boolean) => {
    if (hasRe(cmd, /\s(--resume|-r)(\s|=)/)) return cmd;
    if (hasRe(cmd, /\s(--continue|-c)(\s)/)) return picker ? (' ' + cmd + ' ').replace(/\s(--continue|-c)\s/, ' --resume ').trim() : cmd;
    return cmd + (picker ? ' --resume' : ' --continue');
  },
});
const AGENTS: { key: string; bins: string[]; resume: (cmd: string, picker: boolean) => string }[] = [
  claudeLike('claude'), claudeLike('mlai'), claudeLike('codebuddy'), claudeLike('qodercli'),
  { key: 'codex', bins: ['codex'], resume: (cmd, picker) => hasRe(cmd, /\sresume\s/) ? cmd : picker ? 'codex resume' : 'codex resume --last' },
  { key: 'gemini', bins: ['gemini'], resume: cmd => hasRe(cmd, /\s(--resume|-r)(\s|=)/) ? cmd : cmd + ' --resume' },
  // `opencode run ... | ...` is a one-shot command (it may even hang at its free limit): appending a flag after a pipe breaks the line,
  // so such a record is resumed as the plain interactive `opencode --continue`
  { key: 'opencode', bins: ['opencode'], resume: cmd => hasRe(cmd, /\s(--continue|-c|--session|-s)(\s|=)/) ? cmd : /\s(run|serve|web|export|import)\s|[|<>;&]/.test(' ' + cmd + ' ') ? 'opencode --continue' : cmd + ' --continue' },
  { key: 'free-pi', bins: ['free-pi-cli'], resume: cmd => hasRe(cmd, /\s--continue\s/) ? cmd : cmd + ' --continue' },
];
/** Built-in agents plus the ones added in Settings -> Agents (a program name and, optionally, the flag that brings its conversation back). */
function agentDefs(): typeof AGENTS {
  return [...AGENTS, ...aw.cfg.custom.filter(c => !AGENTS.some(a => a.key === c.key)).map(c => ({
    key: c.key, bins: [c.bin],
    resume: (cmd: string) => (c.flag && !(' ' + cmd + ' ').includes(' ' + c.flag + ' ') ? cmd + ' ' + c.flag : cmd),
  }))];
}
const exeName = (t: string) => t.replace(/^["']|["']$/g, '').split(/[\\/]/).pop()!.toLowerCase().replace(/(\.exe|\.cmd|\.ps1|@latest)$/, '');
/** Called on Enter: read the command line from the screen (works for typed, pasted and recalled commands). */
function noteCommand(p: Pane) {
  if (p.shell) return; // agents are remembered and resumed in PowerShell tabs only
  const line = cursorLine(p.term);
  const m = PROMPT_RE.exec(line);
  if (!m) return; // Enter inside a running program, not at the shell prompt
  const cmd = line.slice(m[0].length).trim();
  if (!cmd) return;
  if (/^exit(\s|$)/i.test(cmd)) p.exitTyped = true; // the user ends the shell himself: the pane closes
  const cwd = m[0].slice(3, -1).trim();
  const toks = cmd.replace(/^&\s*/, '').split(/\s+/);
  // only the program being started counts (not `echo claude`); behind npx/pnpx any argument may be the package
  const cands = ['npx', 'pnpx'].includes(exeName(toks[0])) ? toks : [toks[0]];
  const def = agentDefs().find(a => cands.some(t => a.bins.includes(exeName(t))));
  if (!def) return;
  p.agent = { key: def.key, cmd: cmd.replace(/^&\s*/, ''), cwd };
  p.agentAt = Date.now();
  startBoot(p, 'agent');
}
const AGENT_GLYPH: Record<string, string> = { claude: '✻', mlai: 'M', codebuddy: 'CB', qodercli: 'Q', codex: 'Cx', gemini: '✦', opencode: 'OC', 'free-pi': 'π' };
const resumeStarting = (p: Pane) => !!p.pendingResume || !!p.hold || (p.resumedAt !== undefined && Date.now() - p.resumedAt < 45_000);
/** Agent recorded for the pane (for the tab badge), or ''. */
const tabAgent = (p?: Pane): string => p?.agent?.key ?? '';
let tabSig = '';
/** An agent counts as ended only after an idle shell prompt was seen on 3 consecutive checks (6 s): a prompt flash
 *  while it starts, redraws or is being closed must not erase the record that makes the resume work. */
window.setInterval(() => {
  for (const p of panes.values()) {
    if (!p.agent) { p.idleCnt = 0; continue; }
    if (resumeStarting(p) || !p.spawned || !atShellPrompt(p.term)) { p.idleCnt = 0; continue; }
    p.idleCnt = (p.idleCnt ?? 0) + 1;
    if (p.idleCnt >= 3) {
      void invoke('js_beat', { note: `agent ${p.agent.key} ended (pane ${p.id}): idle prompt 6 s` }).catch(() => {});
      p.lastAgent = { rec: p.agent, at: Date.now() };
      p.agent = undefined; p.idleCnt = 0; save();
    }
  }
  const sig = tabs.map(t => tabAgent(panes.get(t.active))).join(',');
  if (sig !== tabSig) { tabSig = sig; renderTabs(); }
  drawLater();
}, 2000);

// ---------- agent status: busy / silent / waiting for an answer (tab dot, taskbar flash, title counter) ----------
const WIN_TITLE = 'MiniTerm';
/** Lines at the bottom of the visible screen that are not empty (where a question to the user sits). */
function screenTail(p: Pane, n = 8): string[] {
  const b = p.term.buffer.active;
  const out: string[] = [];
  for (let y = b.baseY + p.term.rows - 1; y >= b.baseY && out.length < n; y--) {
    const l = b.getLine(y)?.translateToString(true).trim();
    if (l) out.unshift(l);
  }
  return out;
}
/** How long the screen text has not really changed. A TUI (OpenCode) repaints the cursor, a clock or a spinner all the time, so "bytes arrived" does not mean "work is going on":
 *  digits and spinner/box glyphs are ignored, only a change of the words counts as activity. */
function quietMs(p: Pane, now: number): number {
  if (!p.lastData) return 0;
  // whitespace is dropped completely: re-wrapping lines (a side panel opened, the window resized) moves spaces and line breaks around
  const sig = screenTail(p, 12).join('\n').replace(/[\d\u2800-\u28ff\u2500-\u25ff\u2580-\u259f·•…]+/g, '').replace(/\s+/g, '');
  // the redraw that follows a resize (the agent's own, or ours) is not activity: take it as the new baseline
  // an idle agent also redraws to echo the user's own typing, a click or a scroll: not its work
  const echo = p.wst === 'quiet' && now - (p.typedAt ?? 0) < 1500;
  if (sig !== p.wSig) { p.wSig = sig; if (!echo && (!p.rsAt || now - p.rsAt > 4000)) p.wSigAt = now; }
  return now - Math.max(p.wSigAt ?? 0, 0);
}
/** Worst status among the panes of a tab. */
function tabWait(tb: Tab): { st: 'busy' | 'quiet' | 'ask'; q: string } | null {
  let best: { st: 'busy' | 'quiet' | 'ask'; q: string } | null = null;
  const rank = { busy: 1, quiet: 2, ask: 3 };
  for (const l of leaves(tb.root)) {
    const p = panes.get(l.id);
    if (p?.wst && (!best || rank[p.wst] > rank[best.st])) best = { st: p.wst, q: p.wq ?? '' };
  }
  return best;
}
let waitSig = '', shownCount = -1;
function alertWaiting(p: Pane) {
  p.wRemind = Date.now();
  if (aw.cfg.flash) void getCurrentWindow().requestUserAttention(UserAttentionType.Critical).catch(() => {});
  if (aw.cfg.sound) aw.beep(p.wst === 'quiet' ? 'quiet' : 'ask');
}
let watchWasOn = true;
window.setInterval(() => {
  if (!aw.cfg.enabled) {
    // switched off: clear what was shown once, then do nothing at all (no screen reads, no regexes)
    if (watchWasOn) {
      watchWasOn = false;
      for (const p of panes.values()) { p.wst = undefined; p.wq = ''; p.qSince = undefined; }
      waitSig = ''; renderTabs(); shownCount = 0; aw.ticker('');
      void getCurrentWindow().setTitle(WIN_TITLE).catch(() => {});
    }
    return;
  }
  watchWasOn = true;
  const now = Date.now();
  const cur = tabs[activeTab];
  let waiting = 0;
  const ticks: string[] = []; let freshTick = false;
  for (const p of panes.values()) {
    let st: Pane['wst'];
    let q = '';
    let untouched = false;
    const key = p.agent?.key;
    if (key && p.spawned && !p.boot && !p.hold && (!resumeStarting(p) || (!p.pendingResume && (p.sentAt ?? 0) > (p.resumedAt ?? 0))) && !atShellPrompt(p.term)) {
      const quiet = quietMs(p, now);
      // a visible question counts even while the screen keeps repainting (a "Working 9m 58s" timer ticks every second): it must stay on screen for 2 s
      q = aw.findQuestion(key, screenTail(p));
      if (q) { p.qSince ??= now; } else p.qSince = undefined;
      // an agent that was just started or resumed only draws its screen until something is sent to it: not work (yellow, no alert)
      const since = Math.max(p.agentAt ?? 0, p.resumedAt ?? 0);
      untouched = since > 0 && (p.sentAt ?? 0) <= since;
      // the agent says itself that it works ("esc to interrupt"); once that line has been seen, its disappearance means "done" within seconds
      const working = aw.showsWorking(screenTail(p));
      if (working) p.sawWork = true;
      // background agents: only their timers move. A finished one keeps a still timer; a redraw after a resize is not a tick
      const clocks = aw.runningClocks(screenTail(p, 20));
      if (p.clocks !== undefined && clocks && clocks !== p.clocks && (!p.rsAt || now - p.rsAt > 4000)) p.clockAt = now;
      p.clocks = clocks;
      if (q && now - p.qSince! >= 2000) st = 'ask';
      else if (working || now - (p.clockAt ?? 0) < 3000) st = 'busy';
      else if (untouched) st = 'quiet';
      else st = quiet >= (p.sawWork ? 3000 : aw.silenceMs(key)) ? 'quiet' : 'busy';
      if (st !== 'ask') q = '';
    }
    // somebody is looking at this very pane: nothing to announce
    const watched = !!cur && cur.active === p.id && document.hasFocus();
    const wants = !!key && aw.watchOn(key) && (st === 'ask' || (st === 'quiet' && aw.cfg.quiet && !untouched));
    if (st !== p.wst || (st === 'ask' && q !== p.wq)) {
      const was = p.wst;
      p.wst = st; p.wq = q; p.wAt = now;
      if (wants && !watched && was !== st) {
        freshTick = true;
        alertWaiting(p);
        aw.journalAdd(key!, st!, screenTail(p, 15), j => { void invoke('store_write', { name: 'waits.json', text: j }).catch(() => {}); });
      }
    } else if (wants && !watched && aw.cfg.remindMin > 0 && now - (p.wRemind ?? p.wAt ?? now) >= aw.cfg.remindMin * 60_000) {
      alertWaiting(p);
    }
    if (wants && !watched) {
      waiting++;
      if ((st === 'ask' && aw.cfg.tickAsk) || (st === 'quiet' && aw.cfg.tickQuiet)) {
        const tb = tabs.find(x => leaves(x.root).some(l => l.id === p.id));
        const nm = tb?.name || basename(p.cwd) || 'shell';
        ticks.push(st === 'ask' ? `${nm} · ${key}: ${t('ждёт ответа')}${p.wq ? ' — ' + p.wq : ''}` : `${nm} · ${key}: ${t('молчит')}`);
      }
    }
    if (watched) p.wRemind = now;
  }
  const tk = ticks.join('   ●   ');
  aw.ticker(tk, freshTick);
  const sig = tabs.map(tb => { const w = tabWait(tb); return w ? w.st[0] : '-'; }).join('');
  if (sig !== waitSig) { waitSig = sig; renderTabs(); }
  if (waiting !== shownCount) {
    shownCount = waiting;
    void getCurrentWindow().setTitle(aw.cfg.title && waiting ? `(${waiting}) ${WIN_TITLE}` : WIN_TITLE).catch(() => {});
  }
}, 1000);
// ---------- boot indicator: shows that a shell / agent is still starting, and warns when it takes too long ----------
const BOOT_WARN_MS = 20_000, BOOT_CAP_MS = 120_000, BOOT_AGENT_BYTES = 400;
function startBoot(p: Pane, kind: 'shell' | 'agent') {
  if (p.boot && !(kind === 'agent' && p.boot.kind === 'shell')) return;
  p.boot?.badge?.remove();
  p.boot = { since: Date.now(), kind, label: kind === 'agent' ? (p.agent?.key ?? '') : '', typed: 0, bytes: 0, calm: 0 };
  drawBoot(p);
}
function endBoot(p: Pane) { p.boot?.badge?.remove(); p.boot = undefined; }
function drawBoot(p: Pane) {
  const b = p.boot;
  if (!b) return;
  if (b.dismissed) { b.badge?.remove(); b.badge = undefined; return; }
  if (!b.badge) {
    const el = document.createElement('div'); el.className = 'bootbadge';
    el.append(document.createElement('span'));
    p.el.appendChild(el); b.badge = el;
  }
  const s = Math.floor((Date.now() - b.since) / 1000);
  const warn = !!b.warned;
  b.badge.classList.toggle('warn', warn);
  const txt = b.badge.firstChild as HTMLElement;
  const what = b.kind === 'agent' ? t('Запуск агента') + (b.label ? ' ' + b.label : '') : t('Запуск оболочки');
  txt.textContent = warn
    ? '⚠ ' + t('{what} затянулся ({s} с): нет ответа. Вставленный текст может не отобразиться', { what, s })
    : what + '… ' + s + ' ' + t('с') + (b.typed ? ' · ' + t('ввод ждёт загрузки: {n} симв.', { n: b.typed }) : '');
  if (warn && b.badge.childElementCount < 3) {
    const mk = (label: string, run: () => void) => { const x = document.createElement('button'); x.textContent = label; x.onclick = ev => { ev.stopPropagation(); run(); }; b.badge!.append(x); };
    mk(t('Ждать'), () => { b.dismissed = true; drawBoot(p); });
    mk(t('Перезапустить'), () => {
      endBoot(p); p.exitTyped = false; p.respawnedAt = undefined;
      if (p.shell) void invoke('pty_kill', { id: p.id }).then(() => { p.spawned = false; p.lastData = 0; return spawnPane(p); });
      else void onShellExit(p);
    });
  }
}
window.setInterval(() => {
  const now = Date.now();
  for (const p of panes.values()) {
    const b = p.boot;
    if (!b) continue;
    const quiet = p.lastData > b.since ? now - p.lastData : 0;
    if (b.kind === 'shell') { if (p.lastData > b.since && quiet > 600) { endBoot(p); continue; } }
    else {
      if (b.bytes >= BOOT_AGENT_BYTES && quiet > 2500) { endBoot(p); continue; } // the agent drew its screen and settled
      // a short command (claude --version) ended: back at the shell prompt for 3 checks in a row
      b.calm = now - b.since > 1500 && atShellPrompt(p.term) ? b.calm + 1 : 0;
      if (b.calm >= 3) { endBoot(p); continue; }
    }
    if (now - b.since > BOOT_CAP_MS) { endBoot(p); continue; }
    if (!b.warned && b.bytes < (b.kind === 'agent' ? BOOT_AGENT_BYTES : 1) && now - b.since > BOOT_WARN_MS) b.warned = true;
    drawBoot(p);
  }
}, 500);
function resumeCommand(a: AgentRec, picker: boolean): string {
  const def = agentDefs().find(x => x.key === a.key);
  return def ? def.resume(a.cmd, picker) : a.cmd;
}
/** Something other than the resume command itself was sent to the pane (dictation, snippets, palette): from now on activity is the agent's. */
function noteInput(id: number, text: string) { const p = panes.get(id); if (!p) return; p.tail = ''; if (text.endsWith('\r')) noteSent(p); else p.typedAt = Date.now(); }
/** Something was sent to the agent: from now on screen activity is its work, and the "working" line is looked for anew. */
function noteSent(p: Pane) { p.sentAt = Date.now(); p.typedAt = 0; p.sawWork = false; }
async function runResume(p: Pane) {
  const cmd = p.pendingResume;
  if (!cmd) return;
  p.pendingResume = undefined;
  // wait for the shell prompt: first output seen and then ~0.6 s of silence
  for (let i = 0; i < 80; i++) {
    if (p.lastData > 0 && Date.now() - p.lastData > 600) break;
    await new Promise(r => setTimeout(r, 100));
  }
  void invoke('js_beat', { note: `resume pane ${p.id}: ${cmd}` }).catch(() => {});
  p.resumedAt = Date.now();
  startBoot(p, 'agent');
  await invoke('pty_write', { id: p.id, data: cmd + '\r' });
}

// ---------- screens: the visible text of every pane is kept so a restart does not start from a blank screen ----------
/** Plain text of the normal screen buffer (last 1500 lines). Own code instead of the serialize addon: that one
 *  spun the page at 100% CPU on the content of running agents (hang exactly when the 60 s timer fired). */
function plainScreen(term: Terminal): string {
  const buf = term.buffer.normal;
  const first = Math.max(0, buf.length - 1500);
  const out: string[] = [];
  for (let i = first; i < buf.length; i++) {
    const line = buf.getLine(i);
    if (!line) continue;
    const txt = line.translateToString(true);
    if (line.isWrapped && out.length) out[out.length - 1] += txt; else out.push(txt);
  }
  while (out.length && !out[out.length - 1].trim()) out.pop();
  return out.join('\r\n');
}

let lastScreensJson = '';
async function saveScreens() {
  const t0 = performance.now();
  try {
    const out: Record<string, string> = {};
    for (const p of panes.values()) {
      if (!p.spawned) { if (savedScreens[p.sid]) out[p.sid] = savedScreens[p.sid]; continue; } // not opened yet: keep what we had
      // no terminal modes (mouse/focus reporting would stay on in the new session) and no alternate screen
      let t: string;
      if (p.scrText !== undefined && p.scrData === p.lastData) t = p.scrText;   // nothing was printed since the last read
      else {
        t = plainScreen(p.term);
        if (t.length > 400_000) t = t.slice(t.length - 400_000);
        p.scrText = t; p.scrData = p.lastData;
      }
      if (t.trim()) out[p.sid] = t;
      await new Promise<void>(r => window.setTimeout(r, 0));   // let the UI breathe between panes: no single long task
    }
    const json = JSON.stringify(out);
    if (json === lastScreensJson) return;   // identical to what is on disk: no write at all
    lastScreensJson = json;
    await invoke('store_write', { name: 'screens.json', text: json });
    void invoke('js_beat', { note: `saveScreens ${Object.keys(out).length} panes ${Math.round(json.length / 1024)} KB in ${Math.round(performance.now() - t0)} ms` }).catch(() => {});
  } catch { /* ignore */ }
}
window.setInterval(() => { saveNow(); void saveScreens(); }, 60_000);

const glNoted = new Set<number>();
function setWebgl(p: Pane, on: boolean) {
  if (!on) { p.gl?.dispose(); p.gl = undefined; return; }
  if (p.gl) return;
  // a note before and after: if the page ever hangs inside the WebGL setup, the last line of hang.log names the pane
  const noted = glNoted.has(p.id); glNoted.add(p.id);
  if (!noted) void invoke('js_beat', { note: `webgl: creating for pane ${p.id}` }).catch(() => {});
  try {
    const gl = new WebglAddon();
    gl.onContextLoss(() => { gl.dispose(); if (p.gl === gl) p.gl = undefined; });
    p.term.loadAddon(gl);
    p.gl = gl;
  } catch { /* DOM renderer fallback */ }
  if (!noted) void invoke('js_beat', { note: `webgl: created for pane ${p.id}` }).catch(() => {});
}

/** Frees the pane's GPU context and its canvases; xterm falls back to the DOM renderer until setWebgl() is called again. */
function releaseWebgl(p: Pane) {
  const canvases = Array.from(p.el.querySelectorAll('canvas'));
  setWebgl(p, false);
  for (const c of canvases) c.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext(); // do not wait for the garbage collector
}
const GL_SLEEP_MS = 5000;
let glSleepTimer = 0;
/** Option "free graphics of hidden tabs": 5 s after the last tab change the panes that are not shown give up WebGL. */
function sleepHiddenGl() {
  window.clearTimeout(glSleepTimer);
  if (!ui.glSleep || !ui.webgl) return;
  glSleepTimer = window.setTimeout(() => {
    const tab = tabs[activeTab], shown = new Set(tab ? leaves(tab.root).map(l => l.id) : []);
    let n = 0;
    for (const p of panes.values()) if (p.gl && !shown.has(p.id)) { releaseWebgl(p); n++; }
    if (n) void invoke('js_beat', { note: `webgl: released ${n} hidden panes` }).catch(() => {});
  }, GL_SLEEP_MS);
}

async function createPane(cwd: string, opts: { sid?: string; screen?: string; agent?: AgentRec; shell?: string; asleep?: boolean } = {}): Promise<number> {
  const id = nextId++;
  const el = document.createElement('div');
  el.className = 'pane';
  const term = new Terminal({
    fontFamily: ui.fontFamily,
    fontSize: ui.fontSize,
    lineHeight: ui.lineHeight,
    cursorStyle: ui.cursorStyle,
    cursorBlink: ui.cursorBlink,
    scrollback: ui.scrollback,
    allowProposedApi: true,
    // the shell sits behind ConPTY, which repaints/reflows on its own: tell xterm so it does not fight it
    windowsPty: { backend: 'conpty', buildNumber: 22631 },
    theme: effTheme(ui.theme),
  });
  const fit = new FitAddon();
  term.loadAddon(fit);
  // default (Unicode 6) widths count emoji such as the star as 1 cell while the TUI counts 2: the rest of the line shifts and doubles letters
  term.loadAddon(new Unicode11Addon());
  term.unicode.activeVersion = '11';
  const search = new SearchAddon();
  term.loadAddon(search);
  // Ctrl+click opens a link (a plain click is for selecting text); only web addresses
  term.loadAddon(new WebLinksAddon((ev, uri) => { if ((ev.ctrlKey || ev.metaKey) && /^https?:\/\//i.test(uri)) void invoke('open_default', { path: uri }).catch(() => {}); }));
  const pane: Pane = { id, term, fit, search, el, cwd, unlisten: [], spawned: false, sid: opts.sid ?? newSid(), agent: opts.agent, hold: !!opts.agent, lastData: 0, shell: opts.shell };
  if (opts.agent?.pool) { pane.envKeys = opts.agent.env; pane.pool = opts.agent.pool; pane.poolTag = opts.agent.tag; showPoolBadge(pane); }
  panes.set(id, pane);

  term.open(el);
  // selection -> clipboard right away (xterm drops its selection on resize/redraw; the native menu's "Copy" is always grey
  // because xterm's selection is not a DOM selection); right click: copy the selection, or paste when nothing is selected
  // the text is taken at once: on a loaded machine output redraws and drops the selection before the timer runs
  let selT = 0;
  term.onSelectionChange(() => {
    const picked = ui.copyOnSelect && term.hasSelection() ? term.getSelection() : '';
    if (!picked.trim()) return;
    window.clearTimeout(selT);
    selT = window.setTimeout(() => void copyText(picked), 200);
  });
  // OSC 52: a program that captures the mouse (Claude Code) copies by itself. Besides this sequence it starts a
  // PowerShell to set the clipboard, which is slow or fails when memory is short. Write only: reading is never answered.
  term.parser.registerOscHandler(52, data => {
    const b64 = data.slice(data.indexOf(';') + 1);
    if (!b64 || b64 === '?') return true;
    try {
      const text = new TextDecoder().decode(Uint8Array.from(atob(b64), c => c.charCodeAt(0)));
      if (text) void copyText(text);
    } catch { /* not base64 */ }
    return true;
  });
  el.addEventListener('contextmenu', ev => {
    ev.preventDefault();
    const sel = term.hasSelection() ? term.getSelection() : '';
    showCtxMenu(ev.clientX, ev.clientY, [
      { label: t('Копировать'), hint: 'Ctrl+Shift+C', off: !sel, run: () => { void copyText(sel); term.clearSelection(); } },
      { label: t('Вставить'), hint: 'Ctrl+V', run: () => { void navigator.clipboard.readText().then(t => { if (t) term.paste(t); term.focus(); }).catch(() => { /* no clipboard access */ }); } },
      { label: t('Выделить всё'), run: () => term.selectAll() },
      { label: t('Очистить экран'), run: () => { term.clear(); } },
    ]);
  });
  if (opts.screen) {
    // the previous session goes into the scrollback (ConPTY clears only the visible screen when the shell starts)
    // older saves may contain mode switches (alt screen, mouse, focus reporting): drop them
    const clean = opts.screen.replace(/\x1b\[\?[0-9;]*[hl]/g, '');
    if (clean.trim()) pane.restore = clean; // written in spawnPane, after the first fit (the row count is final only then)
  }
  // WebGL is created with the pane (as before 0.7.36). A lazy creation on the first tab switch (0.7.36-0.7.42) was suspected of a never-ending page freeze, see hang.log 2026-12-23 09:12
  setWebgl(pane, ui.webgl);

  // "jump to the end" button: shown only while the view is scrolled up from the bottom (Ctrl+Shift+End does the same)
  const toBottom = document.createElement('button');
  toBottom.className = 'tobottom'; toBottom.hidden = true; toBottom.title = t('В конец (Ctrl+Shift+End)');
  toBottom.innerHTML = ic('chevron-down', 16);
  toBottom.onmousedown = ev => ev.preventDefault();
  el.appendChild(toBottom);
  // A full-screen chat (Claude Code) scrolls by itself and xterm has no history there: it counts as scrolled up once
  // the wheel moved its text up, and as back at the end when the wheel down no longer changes anything.
  let altUp = false, upFrom: string | null = null, checks: number[] = [];
  // Free Pi and OpenCode scroll their full-screen chat themselves and read SGR mouse input. When the terminal has lost its request for
  // the mouse, xterm would turn the wheel into ↑/↓, which walk through the earlier messages in the input line instead.
  const mouseLost = () => (pane.agent?.key === 'free-pi' || pane.agent?.key === 'opencode') && term.buffer.active.type === 'alternate' && term.modes.mouseTrackingMode === 'none';
  const chatScroll = () => !!pane.agent && term.buffer.active.type === 'alternate' && (term.modes.mouseTrackingMode !== 'none' || mouseLost());
  let wheelRest = 0;
  term.attachCustomWheelEventHandler(ev => {
    if (!ev.deltaY || ev.ctrlKey || ev.shiftKey || !mouseLost()) return true;
    ev.preventDefault();
    wheelRest += ev.deltaMode === WheelEvent.DOM_DELTA_LINE ? ev.deltaY * 33 : ev.deltaY;
    const steps = Math.trunc(wheelRest / 50);
    if (steps) {
      wheelRest -= steps * 50;
      const r = (term.element?.querySelector('.xterm-screen') ?? el).getBoundingClientRect();
      const cell = (px: number, size: number, n: number) => Math.max(1, Math.min(n, Math.floor(px / (size / n)) + 1));
      const at = `${steps < 0 ? 64 : 65};${cell(ev.clientX - r.left, r.width, term.cols)};${cell(ev.clientY - r.top, r.height, term.rows)}`;
      void invoke('pty_write', { id, data: `\x1b[<${at}M`.repeat(Math.min(10, Math.abs(steps))) });
    }
    return false;
  });
  const topRows = () => { const b = term.buffer.active; let s = ''; for (let i = 0; i < term.rows >> 1; i++) s += (b.getLine(b.baseY + i)?.translateToString(true) ?? '') + '\n'; return s; };
  const syncToBottom = () => { const b = term.buffer.active; toBottom.hidden = b.type === 'alternate' ? !altUp : b.viewportY >= b.baseY; };
  const chatAtEnd = () => { checks.forEach(c => window.clearTimeout(c)); checks = []; altUp = false; upFrom = null; syncToBottom(); };
  const chatMoved = (up: boolean) => {
    checks.forEach(c => window.clearTimeout(c));
    const was = up ? (upFrom ??= topRows()) : topRows();
    if (!up) upFrom = null;
    const check = (last: boolean) => () => {
      if (up && topRows() !== was) altUp = true;
      else if (!up && topRows() === was) altUp = false;
      if (last) upFrom = null;
      syncToBottom();
    };
    // a loaded machine redraws late: look twice
    checks = up ? [window.setTimeout(check(false), 400), window.setTimeout(check(true), 1500)] : [window.setTimeout(check(true), 1200)];
  };
  el.addEventListener('wheel', ev => { if (ev.deltaY && !ev.ctrlKey && !ev.shiftKey && chatScroll()) chatMoved(ev.deltaY < 0); }, { capture: true, passive: true });
  // The chat's own way to its end. Its "Jump to ... ↓" line, when on screen, is clicked (every program binds its own keys:
  // OpenCode ignores Ctrl+End); without it the key is sent: Ctrl+Alt+G for OpenCode, Ctrl+End for the rest.
  const jumpInput = () => {
    const b = term.buffer.active;
    for (let y = term.rows - 1; y >= 0; y--) {
      const m = /Jump to (?:latest|bottom)\b.*↓/.exec(b.getLine(b.baseY + y)?.translateToString(true) ?? '');
      if (m) { const at = `0;${m.index + 3};${y + 1}`; return `\x1b[<${at}M\x1b[<${at}m`; }
    }
    return pane.agent?.key === 'opencode' ? '\x1b\x07' : '\x1b[1;5F';
  };
  pane.toEnd = () => {
    if (chatScroll()) { void invoke('pty_write', { id, data: jumpInput() }); chatAtEnd(); }
    else term.scrollToBottom();
    term.focus();
  };
  pane.chatAtEnd = chatAtEnd;
  toBottom.onclick = () => pane.toEnd!();
  // term.onScroll is silent when the user scrolls back with the wheel or the scrollbar: listen to the viewport too
  term.element?.querySelector('.xterm-viewport')?.addEventListener('scroll', () => syncToBottom(), { passive: true });
  term.buffer.onBufferChange(chatAtEnd);
  term.onScroll(syncToBottom); term.onWriteParsed(syncToBottom); term.onResize(syncToBottom);

  term.parser.registerOscHandler(7, data => {
    const p = parseOsc7(data);
    if (p) { pane.cwd = p; updateTabTitles(); syncExplorer(); save(); }
    return true;
  });
  // OSC 10/11 colour queries ("what is the terminal fg/bg?"): xterm.js does not answer them, so TUIs such as Claude Code
  // cannot tell a light theme from a dark one and paint dark bars on a light background
  for (const [code, key] of [[10, 'foreground'], [11, 'background']] as const) {
    term.parser.registerOscHandler(code, data => {
      if (data !== '?') return false;
      const hex = String(term.options.theme?.[key] ?? '').replace('#', '');
      if (!/^[0-9a-f]{6}$/i.test(hex)) return true;
      const c = [0, 2, 4].map(i => hex.slice(i, i + 2)).map(x => x + x).join('/');
      void invoke('pty_write', { id, data: `\x1b]${code};rgb:${c}\x1b\\` });
      return true;
    });
  }
  if (opts.asleep) {
    pane.asleep = true; pane.hold = false;
    if (pane.restore) { term.write('\x1b[2m' + pane.restore + '\x1b[0m'); pane.restore = undefined; } // shown at once: nothing will be started
    releaseWebgl(pane); showSleepCover(pane);
  }
  term.onData(d => {
    if (pane.asleep) { if (d === '\r') void wakePanes([pane]); return; }
    if (pane.spawnErr) { if (d === '\r') { pane.spawnErr = false; void spawnPane(pane); } return; }
    // Enter: something was sent (before noteCommand, so starting an agent does not count). A multi-line paste is still typing; the terminal's own replies are neither
    if (d.includes('\r') && !d.startsWith('\x1b[200~')) noteSent(pane);
    else if (!/^\x1b\[[?>]?[\d;]*[Rc]$/.test(d)) pane.typedAt = Date.now();
    if (d === '\r') noteCommand(pane);
    if (d === '\r' || d === '\x1b[1;5F') pane.chatAtEnd?.();
    if (pane.boot && !/^\x1b\[(?:[IO]|<)/.test(d)) { pane.boot.typed += d.length; drawBoot(pane); } // typed / pasted while it is still starting
    pane.tail = track(pane.tail ?? '', d);
    void invoke('pty_write', { id, data: d });
    if (ui.debug && !/^\x1b\[<\d+;\d+;\d+[Mm]$/.test(d)) dlog('input', { pane: id, data: /^[\x20-\x7e\u00a0-\uffff]+$/.test(d) ? '<text>' : d.slice(0, 20), len: d.length });   // typed text is never written to the log: only control sequences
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
    pane.rsAt = Date.now(); // the agent redraws its screen after a resize: not work (see quietMs)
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
      pane.tail = '';
      void invoke('pty_write', { id, data: '\x1bv' });
    }
  }, true);

  term.attachCustomKeyEventHandler(e => {
    // Shift+Enter = newline in chat TUIs (Claude Code expects ESC+CR); plain xterm would send a bare CR (= submit)
    if (e.key === 'Enter' && e.shiftKey && !e.ctrlKey && !e.altKey) {
      if (e.type === 'keydown') { e.preventDefault(); pane.tail = ''; void invoke('pty_write', { id, data: '\x1b\r' }); }
      return false;
    }
    if (e.type !== 'keydown') return true;
    // let the browser fire a real paste event for these
    if (e.ctrlKey && !e.shiftKey && !e.altKey && e.code === 'KeyV') return false;
    if (e.shiftKey && e.code === 'Insert') return false;
    return true;
  });

  const lData = listen<string>(`pty-data-${id}`, e => { pane.lastData = Date.now(); ptyEv++; ptyBytes += e.payload.length; if (pane.boot) pane.boot.bytes += e.payload.length; term.write(e.payload); });
  const lExit = listen(`pty-exit-${id}`, () => { void onShellExit(pane); });
  pane.unlisten.push(...(await Promise.all([lData, lExit])));   // both registered at once
  return id;
}

async function spawnPane(pane: Pane) {
  if (pane.spawned || pane.asleep) return;
  // wait until the pane has a real size, otherwise the shell draws its prompt in a tiny grid
  const shown = () => pane.el.isConnected && pane.el.clientWidth > 150 && pane.el.clientHeight > 60;
  // a pane in a hidden tab (resumed agent) takes the size of the visible area: an agent started at 80x24 and resized later redraws as garbage
  if (!shown() && lastDims) pane.term.resize(lastDims.cols, lastDims.rows);
  for (let i = 0; i < 60 && !(!shown() && lastDims); i++) {
    if (pane.el.isConnected && pane.el.clientWidth > 150 && pane.el.clientHeight > 60) {
      try { pane.fit.fit(); } catch { /* ignore */ }
      if (pane.term.cols >= 20) break;
    }
    await new Promise(r => setTimeout(r, 50));
  }
  if (pane.spawned || pane.asleep) return;
  pane.spawned = true;
  if (pane.restore) {
    // previous session -> scrollback; the cursor goes home so the new prompt starts at the top of the clean screen
    // (written at the FINAL size: with a smaller grid the later growth pulled the padding down and the prompt sat mid-screen)
    pane.term.write('\x1b[2m' + pane.restore + '\x1b[0m\r\n\x1b[2m── ' + t('предыдущая сессия') + ' ──\x1b[0m' + '\r\n'.repeat(pane.term.rows + 1) + '\x1b[H');
    pane.restore = undefined;
  }
  startBoot(pane, 'shell');
  pane.tail = '';
  try {
    await invoke('pty_spawn', {
      id: pane.id, cwd: pane.cwd || null,
      cols: Math.max(pane.term.cols, 20), rows: Math.max(pane.term.rows, 5), envKeys: pane.envKeys, shell: pane.shell,
    });
    pane.spawnedAt = Date.now();
  } catch (e) {
    // an empty dead pane told nothing: show the reason (no pwsh, a key missing from the store, ...) and let Enter try again
    endBoot(pane);
    pane.spawned = false; pane.spawnErr = true;
    pane.term.write('\r\n\x1b[31m' + t('Не удалось запустить оболочку') + ': ' + tErr(e) + '\x1b[0m\r\n\x1b[2m' + t('Enter — повторить попытку') + '\x1b[0m\r\n');
    return;
  }
  if (pane.pendingResume) void runResume(pane);
}

/** The shell ended. Typed `exit` -> close the pane. Anything else (killed from outside, e.g. the Store updating PowerShell)
 *  -> start a fresh shell in the same pane and folder and bring the agent that was running back to its conversation. */
async function onShellExit(p: Pane) {
  if (!panes.has(p.id) || p.asleep) return;
  if (p.relaunchUntil !== undefined && Date.now() < p.relaunchUntil) return;   // the exit caused by relaunchPooled itself
  if (p.shell) {
    // `exit` cannot be seen at these prompts, so an ended shell closes its pane. One that ends right at the start stays, to show why
    if (Date.now() - (p.spawnedAt ?? 0) >= 3000) { closePane(p.id, true); return; }
    endBoot(p); p.spawned = false; p.spawnErr = true;
    await invoke('pty_kill', { id: p.id });
    p.term.write('\r\n\x1b[31m' + t('Оболочка сразу завершилась') + '\x1b[0m\r\n\x1b[2m' + t('Enter — повторить попытку') + '\x1b[0m\r\n');
    return;
  }
  if (p.exitTyped || (p.respawnedAt !== undefined && Date.now() - p.respawnedAt < 15_000)) { closePane(p.id, true); return; }
  p.respawnedAt = Date.now();
  const ag = p.agent ?? (p.lastAgent && Date.now() - p.lastAgent.at < 120_000 ? p.lastAgent.rec : undefined);
  void invoke('js_beat', { note: `pane ${p.id}: shell was ended from outside, restarting${ag ? ' with ' + ag.key : ''}` }).catch(() => {});
  p.term.write('\r\n\x1b[33m── ' + t('оболочка была завершена извне, запускаю заново') + ' ──\x1b[0m\r\n');
  p.agent = undefined; p.lastAgent = undefined; p.idleCnt = 0; p.pendingResume = undefined; p.tail = '';
  await invoke('pty_kill', { id: p.id });
  if (!panes.has(p.id)) return;
  p.lastData = 0;
  try {
    await invoke('pty_spawn', { id: p.id, cwd: ag?.cwd || p.cwd || null, cols: Math.max(p.term.cols, 20), rows: Math.max(p.term.rows, 5), envKeys: p.envKeys });
  } catch { closePane(p.id, true); return; }
  if (ag) {
    const picker = [...panes.values()].some(o => o !== p && o.agent && o.agent.key === ag.key && o.agent.cwd.toLowerCase() === ag.cwd.toLowerCase());
    p.agent = ag;
    p.pendingResume = resumeCommand(ag, picker);
    void runResume(p);
  }
  save();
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

// ---------- sleep: unload a chat from memory and bring it back later ----------
function showSleepCover(p: Pane) {
  p.sleepEl?.remove();
  const el = document.createElement('div'); el.className = 'sleepcover';
  const text = document.createElement('span');
  text.textContent = p.agent ? t('Вкладка усыплена: разговор {a} можно продолжить', { a: p.agent.key }) : t('Вкладка усыплена: процессы остановлены');
  const b = document.createElement('button'); b.className = 'btn primary'; b.textContent = t('Разбудить'); b.onclick = () => void wakePanes([p]);
  el.append(text, b);
  p.el.appendChild(el); p.sleepEl = el;
}
const tabPanes = (tb: Tab) => leaves(tb.root).map(l => panes.get(l.id)).filter((p): p is Pane => !!p);
const tabAsleep = (tb: Tab) => tabPanes(tb).every(p => p.asleep);
async function sleepPane(p: Pane) {
  if (p.asleep) return;
  p.asleep = true;
  p.relaunchUntil = Date.now() + 8000; // the exit of the shell we are about to stop is expected
  const screen = plainScreen(p.term);
  if (screen.trim()) savedScreens[p.sid] = screen; // an asleep pane is not read again: this is what a restart shows
  if (p.agent?.cwd) p.cwd = p.agent.cwd;
  endBoot(p);
  p.spawned = false; p.spawnErr = false; p.hold = false; p.pendingResume = undefined; p.resumedAt = undefined; p.lastAgent = undefined;
  p.idleCnt = 0; p.lastData = 0; p.scrText = undefined; p.wst = undefined; p.wq = ''; p.qSince = undefined;
  await invoke('pty_kill', { id: p.id });
  // the stopped program could not restore the terminal: leave its full screen, mouse and paste modes
  p.term.write('\x1b[?1049l\x1b[?1000l\x1b[?1002l\x1b[?1003l\x1b[?1006l\x1b[?1004l\x1b[?2004l\x1b[?25h\x1b[0m\r\n\x1b[2m── ' + t('вкладка усыплена') + ' ──\x1b[0m\r\n');
  releaseWebgl(p);
  showSleepCover(p);
}
async function sleepTab(tb: Tab) {
  const running = tabPanes(tb).some(p => p.spawned && (p.wst === 'busy' || (!p.agent && !atShellPrompt(p.term))));
  if (running && !await confirmDialog(t('Усыпить вкладку «{name}»?', { name: tabName(tb) }), t('В ней что-то выполняется: это будет прервано.'), t('Усыпить'))) return;
  for (const p of tabPanes(tb)) await sleepPane(p);
  renderTabs(); save(); void saveScreens();
}
/** A new shell in the same folder; the agent that was there continues its conversation. */
async function wakePanes(list: Pane[]) {
  for (const p of list) {
    if (!p.asleep || !panes.has(p.id)) continue;
    p.asleep = false; p.sleepEl?.remove(); p.sleepEl = undefined;
    p.exitTyped = false; p.respawnedAt = undefined; p.relaunchUntil = undefined;
    if (p.agent) {
      const a = p.agent;
      const picker = [...panes.values()].some(o => o !== p && o.agent && o.agent.key === a.key && o.agent.cwd.toLowerCase() === a.cwd.toLowerCase());
      p.pendingResume = resumeCommand(a, picker);
    }
    // what was on the screen goes into the scrollback: the new shell clears the visible part
    p.term.write('\r\n'.repeat(p.term.rows) + '\x1b[H');
    setWebgl(p, ui.webgl);
    await spawnPane(p);
    p.term.focus();
  }
  renderTabs(); save();
}
function tabMenu(ev: MouseEvent, tb: Tab) {
  ev.preventDefault();
  const i = tabs.indexOf(tb);
  showCtxMenu(ev.clientX, ev.clientY, [
    tabAsleep(tb)
      ? { label: t('Разбудить'), run: () => { switchTab(tabs.indexOf(tb)); void wakePanes(tabPanes(tb)); } }
      : { label: t('Усыпить'), run: () => void sleepTab(tb) },
    { label: t('Переименовать'), run: () => startRename(i) },
    { label: t('Закрыть'), hint: 'Ctrl+W', run: () => void askCloseTab(tb) },
  ]);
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

// Each tab keeps its own DOM subtree alive (hidden with display:none) so switching tabs does not
// tear down and re-create the terminal canvases - that re-creation was the "smeared text" flash.
const tabWraps = new Map<Tab, HTMLElement>();
function render(reuse = false) {
  const t0 = performance.now();
  const tab = tabs[activeTab];
  void invoke('js_beat', { note: `render tab ${activeTab} reuse=${reuse}` }).catch(() => {});
  if (!tab) { $main.replaceChildren(); tabWraps.clear(); return; }
  const ls = leaves(tab.root);
  let w = reuse ? tabWraps.get(tab) : undefined;
  const fresh = !w;
  if (!w) { w = buildNode(tab.root, ls.length > 1, tab.active); tabWraps.set(tab, w); }
  // drop wrappers of closed tabs and the stale wrapper this tab had before a structural change
  const keep = new Set<HTMLElement>(); for (const t of tabs) { const e = tabWraps.get(t); if (e) keep.add(e); }
  for (const t of Array.from(tabWraps.keys())) if (!tabs.includes(t)) tabWraps.delete(t);
  for (const c of Array.from($main.children) as HTMLElement[]) if (!keep.has(c)) c.remove();
  for (const c of Array.from($main.children) as HTMLElement[]) if (c !== w) c.style.display = 'none';
  w.style.display = '';
  if (w.parentElement !== $main) $main.appendChild(w);
  // keep the new content invisible until it is fitted and repainted (2 frames), so no half-drawn state shows
  w.style.visibility = 'hidden';
  renderTabs();
  sleepHiddenGl();
  // breadcrumbs for hang.log: after a hang the last one tells which step never returned
  const step = (s: string) => { if (fresh) void invoke('js_beat', { note: `render tab ${activeTab}: ${s}` }).catch(() => {}); };
  requestAnimationFrame(() => {
    step('fit');
    fitAll();
    step('panes');
    for (const l of ls) {
      const p = panes.get(l.id)!;
      if (ui.glSleep) setWebgl(p, ui.webgl); // before the tab becomes visible: no switch of renderers on screen
      void spawnPane(p);
      // re-attaching the DOM desyncs xterm's scroll viewport (wheel stops working): resync it
      if (fresh) p.term.scrollToLine(p.term.buffer.active.viewportY);
      p.term.refresh(0, p.term.rows - 1);
    }
    step('painted');
    // WebGL repaints after a resize on the NEXT frame: reveal one frame later so a stretched/stale canvas is never shown
    requestAnimationFrame(() => requestAnimationFrame(() => {
      w!.style.visibility = '';
      const ms = Math.round(performance.now() - t0);
      if (ms > 120) void invoke('js_beat', { note: `tab switch took ${ms} ms (reuse=${reuse})` }).catch(() => {});
    }));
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

let renameIdx = -1;
let lastTabClick = { i: -1, at: 0 };
function startRename(i: number) { if (!tabs[i]) return; renameIdx = i; renderTabs(); }
function renderTabs() {
  if (renameIdx >= 0 && $tabs.querySelector('input.trename')) return; // do not tear the input down while it is being typed in
  const scrolled = $tabs.scrollTop;
  $tabs.replaceChildren();
  const q = $tabq.value.trim().toLowerCase();
  let group = '';
  shownOrder().forEach(i => {
    const tb = tabs[i];
    const cwd = panes.get(tb.active)?.cwd ?? '';
    const name = tabName(tb);
    if (q && !(name + ' ' + cwd).toLowerCase().includes(q)) return;
    if (ui.tabSort === 'type' && tabType(tb) !== group) {
      group = tabType(tb);
      const g = document.createElement('div'); g.className = 'tgrp'; g.textContent = group; $tabs.appendChild(g);
    }
    if (cwd && !branchCache.has(cwd)) { branchCache.set(cwd, ''); refreshBranch(cwd); }
    const branch = branchCache.get(cwd);
    const el = document.createElement('div');
    const asleep = tabAsleep(tb);
    el.className = 'tab fitrow' + (i === activeTab ? ' active' : '') + (asleep ? ' asleep' : '');
    el.dataset.label = name;
    const info = document.createElement('div');
    info.className = 'ti';
    const ag = tabAgent(panes.get(tb.active));
    el.title = (ag ? ag + ' · ' : '') + name + (asleep ? ' · ' + t('усыплена') : '');
    const t1 = document.createElement('div'); t1.className = 't1';
    if (ag) { const b = document.createElement('span'); b.className = 'abadge'; b.dataset.a = ag; b.textContent = AGENT_GLYPH[ag] ?? ag[0].toUpperCase(); b.title = ag; t1.append(b); } else { const b = document.createElement('span'); b.className = 'tbadge'; b.innerHTML = ic('terminal', 12); t1.append(b); }
    const ws = tabWait(tb);
    if (ws) { const d = document.createElement('span'); d.className = 'wdot ' + ws.st; d.title = ws.st === 'ask' ? t('Ждёт ответа') + (ws.q ? ': ' + ws.q : '') : ws.st === 'quiet' ? t('Молчит, возможно ждёт') : t('Идёт вывод'); t1.append(d); }
    if (i === renameIdx) {
      const inp = document.createElement('input'); inp.className = 'trename field'; inp.value = tb.name ?? name; inp.maxLength = 60; inp.spellcheck = false;
      inp.placeholder = basename(cwd) || 'shell';
      let done = false;
      const fin = (ok: boolean) => { if (done) return; done = true; renameIdx = -1; if (ok) { tb.name = cleanName(inp.value); save(); } renderTabs(); };
      inp.onkeydown = ev => { ev.stopPropagation(); if (ev.key === 'Enter') fin(true); else if (ev.key === 'Escape') fin(false); };
      inp.onblur = () => fin(true);
      inp.onclick = ev => ev.stopPropagation(); inp.onmousedown = ev => ev.stopPropagation();
      t1.append(inp);
      window.setTimeout(() => { inp.focus(); inp.select(); }, 0);
    } else { const t1s = document.createElement('span'); t1s.textContent = name; t1.append(t1s); }
    if (asleep) { const z = document.createElement('span'); z.className = 'zzz'; z.textContent = 'zZ'; t1.append(z); }
    const t2 = document.createElement('div'); t2.className = 't2';
    t2.textContent = branch ? branch : cwd;
    t2.title = cwd;
    info.append(t1, t2);
    const x = document.createElement('button');
    x.className = 'x'; x.title = t('Закрыть вкладку (Ctrl+W)'); x.innerHTML = ic('x', 12);
    x.onclick = ev => { ev.stopPropagation(); void askCloseTab(tabs[i]); };
    el.append(info, x);
    el.onclick = () => {
      if (Date.now() < tabDragEnd) return;
      // two clicks on the same tab within 400 ms = rename (the row is rebuilt on the first click, so a native dblclick never arrives)
      if (lastTabClick.i === i && Date.now() - lastTabClick.at < 400) { lastTabClick = { i: -1, at: 0 }; startRename(i); return; }
      lastTabClick = { i, at: Date.now() };
      switchTab(i);
    };
    el.oncontextmenu = ev => tabMenu(ev, tb);
    el.onauxclick = ev => { if (ev.button === 1) void askCloseTab(tabs[i]); };
    el.onmousedown = ev => { if (ev.button === 0 && !(ev.target as HTMLElement).closest('.x')) startTabDrag(ev, el, i); };
    $tabs.appendChild(el);
  });
  $tabs.scrollTop = scrolled;
}

// ---------- reorder / group tabs ----------
let tabDragEnd = 0; // swallows the click that follows a drag
function moveTab(from: number, to: number) { // `to` = index in the array as it is before removal (0..length)
  if (from === to || from + 1 === to) return;
  const cur = tabs[activeTab];
  const [tb] = tabs.splice(from, 1);
  tabs.splice(to > from ? to - 1 : to, 0, tb);
  activeTab = tabs.indexOf(cur);
  renderTabs(); save();
}
function startTabDrag(ev: MouseEvent, row: HTMLElement, from: number) {
  if (!ui.tabsDrag || ui.tabSort !== 'manual' || $tabq.value.trim()) return; // locked, sorted or filtered list (indexes would not match)
  const x0 = ev.clientX, y0 = ev.clientY;
  const rows = () => Array.from($tabs.children) as HTMLElement[];
  let dragging = false, to = from;
  let y = y0, edge = 0; // dragging near the top/bottom edge scrolls the list
  const clear = () => rows().forEach(r => r.classList.remove('dropbefore', 'dropafter', 'dragging'));
  const move = (m: MouseEvent) => {
    if (!dragging) {
      if (Math.abs(m.clientX - x0) + Math.abs(m.clientY - y0) < 6) return;
      dragging = true; row.classList.add('dragging'); document.body.classList.add('tabdrag');
      edge = window.setInterval(() => {
        const b = $tabs.getBoundingClientRect(), before = $tabs.scrollTop;
        if (y < b.top + 34) $tabs.scrollTop -= 8; else if (y > b.bottom - 34) $tabs.scrollTop += 8;
        if ($tabs.scrollTop !== before) mark();
      }, 30);
    }
    y = m.clientY;
    mark();
  };
  const mark = () => {
    const rs = rows();
    to = rs.length;
    for (let k = 0; k < rs.length; k++) { const b = rs[k].getBoundingClientRect(); if (y < b.top + b.height / 2) { to = k; break; } }
    rs.forEach((r, k) => { r.classList.toggle('dropbefore', k === to); r.classList.toggle('dropafter', to === rs.length && k === rs.length - 1); });
  };
  const up = () => {
    window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up);
    document.body.classList.remove('tabdrag');
    window.clearInterval(edge);
    clear();
    if (dragging) { tabDragEnd = Date.now() + 300; moveTab(from, to); }
  };
  window.addEventListener('mousemove', move);
  window.addEventListener('mouseup', up);
}
function groupTabs() {
  const key = (tb: Tab) => (panes.get(tb.active)?.cwd ?? '').toLowerCase().replace(/[\\/]+$/, '');
  const order: string[] = [];
  for (const tb of tabs) { const k = key(tb); if (!order.includes(k)) order.push(k); }
  const cur = tabs[activeTab];
  tabs = order.flatMap(k => tabs.filter(tb => key(tb) === k));
  activeTab = tabs.indexOf(cur);
  renderTabs(); save();
}
// ---------- how the list is shown: by hand, by the type of the chat, or by name ----------
function tabName(tb: Tab) { return tb.name || basename(panes.get(tb.active)?.cwd ?? '') || 'shell'; }
const TYPE_NAMES: Record<string, string> = { claude: 'Claude Code', opencode: 'OpenCode', mlai: 'MLAI', codex: 'Codex', gemini: 'Gemini', codebuddy: 'CodeBuddy', qodercli: 'Qoder', 'free-pi': 'Pi' };
function tabType(tb: Tab) { const a = tabAgent(panes.get(tb.active)); return a ? TYPE_NAMES[a] ?? a : t('Терминалы'); }
/** Indexes into `tabs` in the order the list shows them; Ctrl+Tab and Ctrl+1..9 follow the same order. */
function shownOrder(): number[] {
  const order = tabs.map((_, i) => i);
  if (ui.tabSort === 'alpha') order.sort((a, b) => tabName(tabs[a]).localeCompare(tabName(tabs[b])));
  if (ui.tabSort === 'type') {
    const rank = (i: number) => { const n = tabType(tabs[i]); return n === t('Терминалы') ? '￿' : n; };
    order.sort((a, b) => (rank(a) < rank(b) ? -1 : rank(a) > rank(b) ? 1 : 0));
  }
  return order;
}
function setTabSort(v: typeof ui.tabSort) { ui.tabSort = v; saveUi(); syncTabOpts(); renderTabs(); }
function syncTabOpts() {
  $groupBtn.classList.toggle('on', ui.tabSort !== 'manual');
  $tdOn.checked = ui.tabsDrag;
}
const $groupBtn = document.getElementById('groupbtn') as HTMLButtonElement;
const $tdOn = document.getElementById('tdOn') as HTMLInputElement;
$groupBtn.onclick = () => {
  const r = $groupBtn.getBoundingClientRect();
  const mode = (v: typeof ui.tabSort, label: string) => ({ label, hint: ui.tabSort === v ? '✓' : '', run: () => setTabSort(v) });
  showCtxMenu(r.left, r.bottom + 4, [
    mode('manual', t('По порядку (вручную)')), mode('type', t('Сгруппировать по типу')), mode('alpha', t('Сортировать А–Я')),
    { label: t('Сгруппировать по проектам'), run: () => { setTabSort('manual'); groupTabs(); } },
  ]);
};
document.getElementById('groupNow')!.onclick = () => { setTabSort('manual'); groupTabs(); };
$tdOn.onchange = () => { ui.tabsDrag = $tdOn.checked; saveUi(); };
syncTabOpts();
function updateTabTitles() { renderTabs(); }
$tabq.addEventListener('input', renderTabs);

/**
 * xterm.js never reflows soft-wrapped lines that hold the cursor when the terminal gets WIDER or NARROWER (narrowing even cuts them off, see debug.log)
 * (it expects the program to redraw them, which PSReadLine does not do). ConPTY has already joined
 * them on its side, so we would be left with a broken prompt/typed line. Work around it: park the
 * cursor on another row for the moment of the resize, then put it back (ConPTY re-sends the real
 * cursor position right after the resize anyway).
 */
let lastDims: { cols: number; rows: number } | null = null; // last real grid size: hidden panes spawn with it, not 80x24
function fitPane(p: Pane) {
  const dims = p.fit.proposeDimensions();
  if (!dims || !Number.isFinite(dims.cols) || !Number.isFinite(dims.rows)) return;
  if (dims.cols >= 20 && dims.rows >= 5) lastDims = { cols: dims.cols, rows: dims.rows };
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
    setWebgl(p, ui.webgl);
    // no atlas reset here: terminals share one glyph atlas, clearing it on a switch repainted the whole screen
    // 150 ms after the tab was shown (smear) and could leave other panes with garbled glyphs
    p.term.refresh(0, p.term.rows - 1);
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

/** Permanent mark in a pane whose agent was started from the provider pool (not plain `claude`/`codex`): which profile, provider and key. */
function showPoolBadge(p: Pane) {
  p.el.querySelector('.poolbadge')?.remove();
  if (!p.pool) return;
  const b = document.createElement('div'); b.className = 'poolbadge';
  b.textContent = '🔑 ' + t('Пул провайдеров') + ': ' + p.pool;
  b.title = t('Агент запущен из плагина «Провайдеры» с ключом из хранилища. Сам ключ в терминал и историю не попадает.');
  p.el.appendChild(b);
  requestAnimationFrame(() => { try { fitPane(p); } catch { /* pane not shown yet: fitAll runs on show */ } });
}
/** Opens a new tab whose shell gets the given keys as environment variables, then types the agent command into it. */
async function launchPooled(o: { cwd?: string; command: string; env: EnvKey[]; label: string; tag?: string }): Promise<void> {
  const cmd = o.command.trim();
  if (!cmd) throw new Error(t('Пустая команда запуска'));
  const cwd = o.cwd || panes.get(tabs[activeTab]?.active ?? -1)?.cwd || '';
  const id = await createPane(cwd);
  const p = panes.get(id)!;
  p.envKeys = o.env; p.pool = o.label; p.poolTag = o.tag; showPoolBadge(p);
  const toks = cmd.replace(/^&\s*/, '').split(/\s+/);
  const def = agentDefs().find(a => ['npx', 'pnpx'].includes(exeName(toks[0])) ? toks.some(x => a.bins.includes(exeName(x))) : a.bins.includes(exeName(toks[0])));
  if (def) p.agent = { key: def.key, cmd, cwd, env: o.env, pool: o.label, tag: o.tag };
  p.pendingResume = cmd; // typed once the shell prompt is up
  tabs.push({ root: { t: 'leaf', id }, active: id });
  activeTab = tabs.length - 1;
  render(); save();
}

/** "Switch key": the tab of a pooled agent gets a fresh shell with the new key in its environment and the agent is typed again (with --continue, so the conversation goes on). */
async function relaunchPooled(o: { cwd?: string; command: string; env: EnvKey[]; label: string; tag: string }): Promise<boolean> {
  const p = [...panes.values()].find(x => x.poolTag === o.tag && x.spawned);
  if (!p) return false;
  const cmd = o.command.trim();
  if (!cmd) throw new Error(t('Пустая команда запуска'));
  p.relaunchUntil = Date.now() + 8000;
  p.term.write('\r\n\x1b[33m── ' + t('меняю ключ: агент перезапускается и продолжает беседу') + ' ──\x1b[0m\r\n');
  p.envKeys = o.env; p.pool = o.label; showPoolBadge(p);
  p.agent = undefined; p.lastAgent = undefined; p.idleCnt = 0; p.pendingResume = undefined; p.tail = '';
  await invoke('pty_kill', { id: p.id });
  if (!panes.has(p.id)) return true;
  p.lastData = 0;
  await invoke('pty_spawn', { id: p.id, cwd: o.cwd || p.cwd || null, cols: Math.max(p.term.cols, 20), rows: Math.max(p.term.rows, 5), envKeys: p.envKeys });
  const toks = cmd.replace(/^&\s*/, '').split(/\s+/);
  const def = agentDefs().find(a => ['npx', 'pnpx'].includes(exeName(toks[0])) ? toks.some(x => a.bins.includes(exeName(x))) : a.bins.includes(exeName(toks[0])));
  if (def) p.agent = { key: def.key, cmd, cwd: o.cwd || p.cwd || '', env: o.env, pool: o.label, tag: o.tag };
  p.pendingResume = cmd;
  void runResume(p);
  save();
  return true;
}

async function newTab(cwd?: string, shell?: string) {
  const id = await createPane(cwd ?? panes.get(tabs[activeTab]?.active ?? -1)?.cwd ?? '', { shell });
  tabs.push({ root: { t: 'leaf', id }, active: id });
  activeTab = tabs.length - 1;
  render(); save();
}

/** A tab whose shell is elevated through Windows `sudo` (see src-tauri/src/admin.rs). The tab itself is an ordinary one. */
async function newAdminTab() {
  let cmd: string;
  try { cmd = await invoke<string>('admin_tab_prepare', { agents: agentDefs().flatMap(a => a.bins), lang }); }
  catch (e) { void confirmDialog(t('Вкладка от администратора'), tErr(e), 'OK'); return; }
  if (!cmd) return; // the Windows prompt was declined
  await newTab();
  const p = panes.get(tabs[activeTab].active)!;
  // wait for the shell prompt: first output and then ~0.6 s of silence
  for (let i = 0; i < 150 && !(p.lastData > 0 && Date.now() - p.lastData > 600); i++) await new Promise(r => setTimeout(r, 100));
  if (panes.get(p.id) === p) await invoke('pty_write', { id: p.id, data: cmd + '\r' });
}

/** The arrow next to "new tab": a tab with another shell or as administrator. Ctrl+T and the plus button stay PowerShell. */
async function shellMenu(btn: HTMLElement) {
  const list = await invoke<{ id: string; name: string }[]>('shells_list').catch(() => []);
  const r = btn.getBoundingClientRect();
  showCtxMenu(r.left, r.bottom + 4, [
    { label: 'PowerShell', hint: 'Ctrl+T', run: () => void newTab() },
    ...list.map(s => ({ label: s.name, run: () => void newTab(undefined, s.id) })),
    { label: t('PowerShell от администратора'), run: () => void newAdminTab() },
  ]);
}

function switchTab(i: number) {
  if (i < 0 || i >= tabs.length || i === activeTab) return;
  const t0 = performance.now();
  activeTab = i; render(true); save();
  // measuring: how long the switch takes until the next painted frame (memory pressure shows up here)
  requestAnimationFrame(() => requestAnimationFrame(() => { const ms = Math.round(performance.now() - t0); if (ms > 120) void invoke('js_beat', { note: `tab switch took ${ms} ms` }).catch(() => {}); }));
}
// measuring (temporary): what the page itself holds, every 30 s - JS heap, panes, WebGL contexts, scrollback lines
window.setInterval(() => {
  const m = (performance as unknown as { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } }).memory;
  let gl = 0, lines = 0, spawned = 0;
  for (const p of panes.values()) { if (p.gl) gl++; if (p.spawned) spawned++; lines += p.term.buffer.normal.length; }
  void invoke('js_beat', { note: `mem: js heap ${m ? Math.round(m.usedJSHeapSize / 1048576) : '?'} MB, panes ${panes.size} (running ${spawned}), webgl ${gl}, scrollback lines ${lines}, pty events ${ptyEv} (${Math.round(ptyBytes / 1024)} KB) in 30 s` }).catch(() => {});
  ptyEv = 0; ptyBytes = 0;
}, 30_000);

// ---------- confirm dialog ----------
let confirmOpen = false;
/** `sticky`: a click beside the dialog does nothing, the OK button is preselected and Cancel reads "Later". */
function confirmDialog(title: string, text: string, okLabel: string, sticky = false, single = false): Promise<boolean> {
  if (confirmOpen) return Promise.resolve(false);
  confirmOpen = true;
  return new Promise(resolve => {
    const prevFocus = document.activeElement as HTMLElement | null;
    const ov = document.createElement('div'); ov.className = 'cdlg-ov';
    const box = document.createElement('div'); box.className = 'cdlg';
    const h = document.createElement('div'); h.className = 'cdlg-t'; h.textContent = title;
    const p = document.createElement('div'); p.className = 'cdlg-p'; p.textContent = text;
    const row = document.createElement('div'); row.className = 'cdlg-b';
    const no = document.createElement('button'); no.className = 'btn'; no.textContent = sticky ? t('Позже') : t('Отмена');
    const yes = document.createElement('button'); yes.className = 'btn danger'; yes.textContent = okLabel;
    const foot = document.createElement('div'); foot.className = 'cdlg-f';
    const hint = document.createElement('span'); hint.className = 'cdlg-h'; hint.textContent = t('←/→ — выбор, Enter — нажать, Esc — отмена');
    if (single) row.append(yes); else row.append(no, yes); // a notice has one button
    foot.append(...(single ? [row] : [hint, row]));
    const head = document.createElement('div'); head.append(h, p); box.append(head, foot); ov.append(box); document.body.append(ov);
    const done = (v: boolean) => {
      window.removeEventListener('keydown', onKey, true);
      ov.remove(); confirmOpen = false; prevFocus?.focus?.(); resolve(v);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(false); }
      else if (e.key === 'Tab' || e.key.startsWith('Arrow')) { e.preventDefault(); e.stopPropagation(); (document.activeElement === no ? yes : no).focus(); } // ← → ↑ ↓ and Tab move between the two buttons
      else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); (document.activeElement === yes ? yes : no).click(); }
      else e.stopPropagation();
    };
    window.addEventListener('keydown', onKey, true);
    no.onclick = () => done(false); yes.onclick = () => done(true);
    ov.onmousedown = ev => { if (ev.target !== ov) return; if (sticky) ev.preventDefault(); else done(false); };
    (sticky || single ? yes : no).focus();
  });
}
async function askCloseTab(tb: Tab) {
  const n = leaves(tb.root).length;
  const nm = basename(panes.get(tb.active)?.cwd ?? '') || 'shell';
  const ok = await confirmDialog(t('Закрыть вкладку «{name}»?', { name: nm }), n > 1 ? t('В ней {n} панели, запущенные процессы будут оборваны.', { n }) : t('Запущенный в ней процесс (например агент) будет оборван.'), t('Закрыть'));
  if (!ok) return;
  const i = tabs.indexOf(tb);
  if (i >= 0) closeTab(i);
}
async function askClosePane(id: number) {
  const tab = tabs.find(t => findLeaf(t.root, id));
  if (!tab) return;
  if (tab.root.t === 'leaf') { await askCloseTab(tab); return; }
  const ok = await confirmDialog(t('Закрыть панель?'), t('Запущенный в ней процесс (например агент) будет оборван.'), t('Закрыть'));
  if (ok) closePane(id);
}

function closeTab(i: number) {
  const t = tabs[i];
  if (!t) return;
  for (const l of leaves(t.root)) destroyPane(l.id);
  tabs.splice(i, 1);
  if (!tabs.length) { void newTab(); return; }
  activeTab = Math.min(activeTab, tabs.length - 1);
  // the other tabs did not change: show the next one as on a tab switch, do not rebuild it (the page hung right
  // after such a rebuild of an agent's tab, hang.log 2026-12-29)
  render(true); save();
}

async function splitActive(dir: 'row' | 'col') {
  const tab = tabs[activeTab];
  if (!tab) return;
  const cur = findLeaf(tab.root, tab.active)!;
  const id = await createPane(panes.get(tab.active)?.cwd ?? '', { shell: panes.get(tab.active)?.shell });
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
  tabWraps.delete(tab);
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
  const title = document.createElement('input'); title.className = 'field'; title.placeholder = t('Короткая подпись: что делает команда'); title.value = ex?.title ?? ''; title.spellcheck = false;
  const folder = document.createElement('input'); folder.className = 'field'; folder.placeholder = t('Папка'); folder.value = ex?.folder ?? lastFolder; folder.spellcheck = false;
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
  const ok = document.createElement('button'); ok.className = 'btn primary'; ok.textContent = t('Сохранить'); ok.onclick = () => void save();
  const no = document.createElement('button'); no.className = 'btn'; no.textContent = t('Отмена'); no.onclick = cancel;
  row.append(title, folder, dl, ok, no);
  if (ex) {
    const del = document.createElement('button'); del.className = 'btn'; del.textContent = t('Удалить');
    del.onclick = async () => { removeFav(ex.id); await saveFavs(); favForm = null; histRender(); $histq.focus(); };
    row.append(del);
  }
  $favform.append(cmd, row);
  title.focus();
}
/** Puts the text into `el` with every occurrence of the searched words wrapped in <mark>. */
function markWords(el: HTMLElement, text: string, words: string[]) {
  const low = text.toLowerCase();
  const hit: boolean[] = [];
  for (const w of words) for (let at = low.indexOf(w); at >= 0; at = low.indexOf(w, at + w.length)) hit.fill(true, at, at + w.length);
  for (let i = 0; i < text.length;) {
    let j = i + 1;
    while (j < text.length && !!hit[j] === !!hit[i]) j++;
    const part = text.slice(i, j);
    if (hit[i]) { const m = document.createElement('mark'); m.textContent = part; el.append(m); } else el.append(part);
    i = j;
  }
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
      const c = document.createElement('span'); c.className = 'hc'; markWords(c, h.cmd, words);
      if (fav?.title) { const tg = document.createElement('span'); tg.className = 'htag'; tg.textContent = fav.title; d.append(tg); }
      d.append(c);
      if (h.t || h.d) {
        const m = document.createElement('span'); m.className = 'hmeta';
        const folder = (h.d ?? '').replace(/[\\/]+$/, '').split(/[\\/]/).slice(-2).join('\\');
        m.textContent = [folder, h.t ? fmtWhen(h.t) : ''].filter(Boolean).join(' · ');
        m.title = [h.d, h.t?.replace('T', ' ')].filter(Boolean).join('  ·  ');
        d.append(m);
      }
      d.append(mkBtn('hstar' + (fav ? ' on' : ''), 'star', fav ? t('Изменить избранное') : t('В избранное'), () => { favForm = { cmd: h.cmd, id: fav?.id }; renderFavForm(); }));
      d.onclick = () => histPick(i);
      nodes.push(d);
    });
    if (!nodes.length) { const e = document.createElement('div'); e.className = 'hempty'; e.textContent = t('Совпадений в истории не найдено'); nodes.push(e); }
    document.getElementById('histcount')!.textContent = t('{n} команд', { n: histShown.length });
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
      act.append(mkBtn('hstar', 'pencil', t('Изменить подпись и папку'), () => { favForm = { cmd: f.cmd, id: f.id }; renderFavForm(); }),
        mkBtn('hstar', 'x', t('Убрать из избранного'), async () => { removeFav(f.id); await saveFavs(); histRender(); }));
      d.append(col, act);
      d.onclick = () => histPick(i);
      nodes.push(d);
    });
    if (!items.length) { const e = document.createElement('div'); e.className = 'hempty'; e.textContent = favs.list.length ? t('Ничего не найдено') : t('Избранное пусто. Откройте «История» и нажмите звёздочку у команды.'); nodes.push(e); }
    document.getElementById('histcount')!.textContent = t('{n} в избранном', { n: histShown.length });
  }
  $histlist.replaceChildren(...nodes);
  $histlist.querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
}
function setHistTab(t: 'hist' | 'fav') { histTab = t; histSel = 0; favForm = null; histRender(); $histq.focus(); }
document.querySelectorAll<HTMLElement>('.htab').forEach(b => { b.onclick = () => setHistTab(b.dataset.v as 'hist' | 'fav'); });
$hist.addEventListener('mousedown', ev => { if (ev.target === $hist) histClose(); });
document.getElementById('histX')!.onclick = () => histClose();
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
  if (text && tab) { void invoke('pty_write', { id: tab.active, data: text }); noteInput(tab.active, text); }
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

// ---------- search in the output of a pane (Ctrl+Shift+F) ----------
function openPaneSearch(id: number) {
  const p = panes.get(id);
  if (!p) return;
  const have = p.el.querySelector<HTMLElement>('.psearch');
  if (have) { const i = have.querySelector('input')!; i.focus(); i.select(); return; }
  const bar = document.createElement('div'); bar.className = 'psearch';
  const inp = document.createElement('input'); inp.className = 'field'; inp.placeholder = t('Найти в выводе…'); inp.spellcheck = false;
  const cnt = document.createElement('span'); cnt.className = 'cnt';
  const mk = (txt: string, title: string, run: () => void) => { const b = document.createElement('button'); b.textContent = txt; b.title = title; b.onmousedown = ev => ev.preventDefault(); b.onclick = run; return b; };
  const dec = { decorations: { matchBackground: '#5a4a00', matchOverviewRuler: '#d29922', activeMatchBackground: '#a37800', activeMatchColorOverviewRuler: '#f0b429' } };
  const next = () => { if (inp.value) p.search.findNext(inp.value, dec); };
  const prev = () => { if (inp.value) p.search.findPrevious(inp.value, dec); };
  const close = () => { p.search.clearDecorations(); sub.dispose(); bar.remove(); p.term.focus(); };
  const sub = p.search.onDidChangeResults(r => { cnt.textContent = !inp.value ? '' : r.resultCount ? `${r.resultIndex + 1}/${r.resultCount}` : t('нет'); });
  inp.oninput = () => { if (inp.value) p.search.findNext(inp.value, { ...dec, incremental: true }); else { p.search.clearDecorations(); cnt.textContent = ''; } };
  inp.onkeydown = ev => {
    ev.stopPropagation();
    if (ev.key === 'Enter') { ev.preventDefault(); if (ev.shiftKey) prev(); else next(); }
    else if (ev.key === 'Escape') { ev.preventDefault(); close(); }
  };
  bar.onmousedown = ev => ev.stopPropagation();
  bar.append(inp, cnt, mk('↑', t('Предыдущее (Shift+Enter)'), prev), mk('↓', t('Следующее (Enter)'), next), mk('×', t('Закрыть (Esc)'), close));
  p.el.appendChild(bar);
  const sel = p.term.getSelection();
  if (sel && !sel.includes('\n') && sel.length < 80) inp.value = sel;
  inp.focus(); inp.select();
  if (inp.value) next();
}

// ---------- global shortcuts ----------
window.addEventListener('keydown', e => {
  if (!$hist.hidden) return; // overlay handles its own keys
  const c = e.ctrlKey, s = e.shiftKey, a = e.altKey;
  const stop = () => { e.preventDefault(); e.stopPropagation(); };
  const tab = tabs[activeTab];

  if (c && !s && !a && e.code === 'KeyC') {
    const sel = tab && panes.get(tab.active)?.term.getSelection();
    if (sel) { stop(); void copyText(sel); panes.get(tab!.active)!.term.clearSelection(); }
    return; // no selection -> let ^C through
  }
  if (c && s && e.code === 'KeyC') {
    const sel = tab && panes.get(tab.active)?.term.getSelection();
    if (sel) { stop(); void copyText(sel); }
    return;
  }
  if (c && !s && !a && e.code === 'KeyT') { stop(); void newTab(); }
  else if (c && !s && !a && e.code === 'KeyW') { stop(); if (tab) void askClosePane(tab.active); }
  else if (c && !a && e.code === 'Tab') { stop(); const o = shownOrder(); switchTab(o[(o.indexOf(activeTab) + (s ? -1 : 1) + o.length) % o.length]); }
  else if (c && !s && !a && /^Digit[1-9]$/.test(e.code)) { stop(); switchTab(shownOrder()[Number(e.code.slice(5)) - 1] ?? -1); }
  else if (c && s && !a && e.code === 'End') { stop(); if (tab) { panes.get(tab.active)?.toEnd?.(); } }
  else if (c && s && !a && e.code === 'KeyF') { stop(); if (tab) openPaneSearch(tab.active); }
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
  else if (c && s && !a && e.code === 'Space') { stop(); if ($settings.hidden && $keys.hidden) togglePhrases(); }
  else if (c && !s && !a && e.code === 'Comma') { stop(); openSettings($settings.hidden); }
}, true);

// ---------- text typed in the wrong keyboard layout (like Punto Switcher, on demand) ----------
let layouts: string[] = [];
void invoke<string[]>('layout_list').then(l => { layouts = l ?? []; }).catch(() => {});
/** The Cyrillic layout to convert to: the chosen one, else the only installed one, else by the interface language. */
function cyrLayout(): Cyr {
  if (ui.layoutCyr !== 'auto') return ui.layoutCyr;
  const ru = layouts.includes('ru'), uk = layouts.includes('uk');
  return ru !== uk ? (ru ? 'ru' : 'uk') : lang === 'uk' ? 'uk' : 'ru';
}
function layoutHint(p: Pane, text: string) {
  p.el.querySelector('.layhint')?.remove();
  const el = document.createElement('div'); el.className = 'layhint'; el.textContent = text;
  p.el.appendChild(el);
  window.setTimeout(() => el.remove(), 3500);
}
let fixing = false;
/** First press: the last word; again: the whole run typed in that layout; once more: back. A selection is converted and typed in. */
async function fixLayout(p: Pane) {
  if (fixing || p.asleep || !p.spawned) return;
  const cyr = cyrLayout();
  const tail = p.tail ?? '';
  let next: string, fix: Pane['fix'];
  const sel = p.term.getSelection().replace(/\s*[\r\n]+\s*/g, ' ').trim();
  if (sel) {
    p.term.clearSelection();
    next = tail + convert(sel, cyr);
  } else if (!tail.trim()) {
    layoutHint(p, t('Не знаю, что в строке ввода. Выделите текст мышью и нажмите ещё раз.'));
    return;
  } else if (p.fix && p.fix.now === tail) {
    const { orig, step } = p.fix;
    const from = runAt(orig);
    if (step === 1 && from < lastWordAt(orig)) {
      next = orig.slice(0, from) + convert(orig.slice(from), cyr);
      fix = { orig, now: next, step: 2 };
    } else next = orig;
  } else {
    const at = lastWordAt(tail);
    next = tail.slice(0, at) + convert(tail.slice(at), cyr);
    fix = { orig: tail, now: next, step: 1 };
  }
  const { back, text } = retype(tail, next);
  if (!back && !text) return;
  fixing = true;
  try {
    p.tail = next; p.fix = fix; p.typedAt = Date.now();
    if (back) await invoke('pty_write', { id: p.id, data: '\x7f'.repeat(back) });
    if (text) await invoke('pty_write', { id: p.id, data: text });
    const last = /[a-zа-яёіїєґ](?=[^a-zа-яёіїєґ]*$)/i.exec(next)?.[0];
    if (last) void invoke('layout_set', { lang: /[a-z]/i.test(last) ? 'en' : cyr }).catch(() => {});
  } finally { fixing = false; }
}
{
  // a double tap of a lone modifier: pressed and released quickly twice, with no other key or click between
  let downAt = 0, tapAt = 0;
  const wanted = () => ui.layoutKey === 'shift2' ? 'Shift' : ui.layoutKey === 'ctrl2' ? 'Control' : '';
  const inTerminal = () => { const p = activePane(); return p && p.term.textarea === document.activeElement ? p : undefined; };
  window.addEventListener('keydown', e => {
    if (ui.layoutKey === 'pause' && e.code === 'Pause') { const p = inTerminal(); if (p) { e.preventDefault(); e.stopPropagation(); void fixLayout(p); } return; }
    const others = [e.shiftKey && e.key !== 'Shift', e.ctrlKey && e.key !== 'Control', e.altKey, e.metaKey].some(Boolean);
    if (e.key === wanted() && !others) { if (!e.repeat) downAt = performance.now(); }
    else downAt = tapAt = 0;
  }, true);
  window.addEventListener('keyup', e => {
    if (e.key !== wanted() || !downAt) return;
    const now = performance.now(), quick = now - downAt < 300;
    downAt = 0;
    if (!quick) { tapAt = 0; return; }
    if (tapAt && now - tapAt < 450) { tapAt = 0; const p = inTerminal(); if (p) void fixLayout(p); }
    else tapAt = now;
  }, true);
  window.addEventListener('mousedown', () => { downAt = tapAt = 0; }, true);
}
/** Several double taps of Shift would open the Windows Sticky Keys question: its shortcut is off while the app has the keyboard. */
function guardSticky(focused = document.hasFocus()) { void invoke('sticky_guard', { on: focused && ui.layoutKey === 'shift2' }).catch(() => {}); }
window.addEventListener('focus', () => guardSticky(true));
window.addEventListener('blur', () => guardSticky(false));
guardSticky();

// ---------- quick phrases ----------
const activePane = () => { const tab = tabs[activeTab]; return tab ? panes.get(tab.active) : undefined; };
initPhrases({
  pane: () => activePane()?.el,
  focus: () => activePane()?.term.focus(),
  edit: () => { openSettings(true); showSetTab('term'); },
  insert: ph => {
    const p = activePane(); if (!p) return;
    p.term.paste(ph.text); p.term.focus();
    // Enter goes a moment later, as its own key press: a chat must not take it as part of the pasted text
    if (ph.send) window.setTimeout(() => { if (panes.has(p.id)) p.term.input('\r'); }, 150);
  },
});
document.getElementById('btnPhrases')!.onclick = () => togglePhrases();

document.getElementById('newbtn')!.onclick = () => void newTab();
document.getElementById('shellbtn')!.onclick = e => void shellMenu(e.currentTarget as HTMLElement);
document.getElementById('shieldbtn')!.onclick = e => {
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
  showCtxMenu(r.left, r.bottom + 4, [
    ...(plugins.some(p => p.id === 'providers') ? [{ label: t('Ключи и провайдеры'), run: () => { toggleTools(true); selectTool('providers'); } }] : []),
    { label: t('PowerShell от администратора'), run: () => void newAdminTab() },
  ]);
};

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
const $sideMin = document.getElementById('sidemin')!;
const $btnFiles = document.getElementById('btnFiles')!;
const $fsVal = document.getElementById('fsVal')!;

/** Table mode: the panel is resizable, but the terminal always keeps its minimum width. */
function fitFilesWidth() {
  if (!ui.xpMode || ui.xpDual) { $files.style.width = ''; return; } // two panels: the explorer takes the whole work area
  const other = (ui.side ? $side.offsetWidth : 0) + (ui.tools && !ui.wide ? $tools.offsetWidth : 0);
  const max = Math.max(300, window.innerWidth - other - mainMin);
  $files.style.width = Math.max(300, Math.min(ui.xpW, max)) + 'px';
}
window.addEventListener('resize', fitFilesWidth);
/** In a narrow window an open side panel folds the tab list to icons, or the three would not fit; the choice is not saved. */
const sideFolded = () => ui.sideMin || (window.innerWidth < 960 && (ui.files || (ui.tools && !ui.wide)));
function syncSideMin() {
  const min = sideFolded();
  $side.classList.toggle('min', min);
  $sideMin.textContent = min ? '›' : '‹';
  $sideMin.title = min ? t('Развернуть панель вкладок') : t('Свернуть панель вкладок');
}
window.addEventListener('resize', syncSideMin);
function applyLayout() {
  syncSideMin();
  applyMainMin();
  $side.hidden = !ui.side;
  $files.hidden = !ui.files;
  $files.classList.toggle('xp', ui.xpMode);
  $files.classList.toggle('dual', ui.xpMode && ui.files && ui.xpDual);
  document.body.classList.toggle('xpdual', ui.xpMode && ui.files && ui.xpDual);
  $xpA.style.flexBasis = ui.xpPct + '%';
  fitFilesWidth();
  xpA.layout(); xpB.layout();
  $tools.hidden = !ui.tools;
  const wide = ui.tools && ui.wide;
  const $tw = document.getElementById('tWide')!;
  $tw.innerHTML = ic(wide ? 'minimize' : 'maximize', 14);
  $tw.title = wide ? t('Вернуть обычную ширину') : t('На всю рабочую область');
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
$sideMin.onclick = () => { ui.sideMin = !ui.sideMin; applyLayout(); };
// collapsed: the search icon expands the panel and focuses the search; typing in the search always expands it
/** Tab search is hidden until the magnifier is pressed; closing it drops the filter, so no tab stays hidden unnoticed. */
const $searchBtn = document.getElementById('searchbtn')!;
const $searchBox = $tabq.parentElement as HTMLElement;
function setTabSearch(open: boolean) {
  if (open && ui.sideMin) { ui.sideMin = false; applyLayout(); }
  if (open) $side.classList.remove('min'); // folded only because the window is narrow: unfold for the search
  $searchBox.hidden = !open;
  $searchBtn.setAttribute('aria-expanded', String(open));
  if (open) $tabq.focus();
  else {
    if ($tabq.value) { $tabq.value = ''; renderTabs(); }
    panes.get(tabs[activeTab]?.active ?? -1)?.term.focus();
  }
}
$searchBtn.onclick = () => setTabSearch($searchBox.hidden || $side.classList.contains('min'));
$tabq.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); setTabSearch(false); } });
function toggleSide() { ui.side = !ui.side; applyLayout(); }
function toggleFiles() {
  ui.files = !ui.files; applyLayout();
  if (ui.files) { syncExplorer(true); void explRender(); }
}
// PSReadLine colours of the theme: written to a file that every PowerShell tab re-reads at its next prompt
let psColT = 0;
// delayed: a colour slider fires dozens of events a second and each one used to write the file on the UI thread's request
function syncPsColors() { window.clearTimeout(psColT); psColT = window.setTimeout(() => { void invoke('ps_colors_write', { text: psReadLineScript(ui.theme, termBg(ui.theme)) }).catch(() => { /* best effort */ }); }, 300); }
syncPsColors();
// Claude Code reads light/dark only when it starts: a running one keeps its colours until restarted
let isLightNow = psReadLineScript(ui.theme, termBg(ui.theme)).includes("'0;15'");
let modeFlipped = false;
let bgMoreOpen = false; // the opposite-lightness background suggestions are folded until the user opens them
/** Slider / colour picker: at most one full repaint per frame. */
let themePend = 0;
function applyThemeSoon() { if (themePend) return; themePend = requestAnimationFrame(() => { themePend = 0; applyThemeAll(); }); }
function applyThemeAll() {
  applyUiGamma(); applyTermBg(); syncPsColors();
  const lightNow = psReadLineScript(ui.theme, termBg(ui.theme)).includes("'0;15'");
  if (lightNow !== isLightNow) { isLightNow = lightNow; modeFlipped = true; }
  for (const p of panes.values()) {
    p.term.options.theme = effTheme(ui.theme);
    try { (p.term as unknown as { clearTextureAtlas?: () => void }).clearTextureAtlas?.(); } catch { /* ignore */ }
    p.term.refresh(0, p.term.rows - 1);
  }
  saveUi();
}
function setTheme(id: ThemeId) {
  ui.theme = id; ui.bgColor = ''; ui.gamma = 0; syncPsColors();
  document.documentElement.dataset.theme = id;
  applyThemeAll();
}
const $themeCards = document.getElementById('themeCards')!;
function drawThemeCards() {
  const out: HTMLElement[] = [];
  for (const c of THEME_CATS) {
    const h = document.createElement('div'); h.className = 'themecat'; h.textContent = c.label; out.push(h);
    const grid = document.createElement('div'); grid.className = 'grid3';
    for (const th of THEME_LIST.filter(x => x.cat === c.id)) {
      const b = document.createElement('button');
      b.className = 'themecard' + (th.id === ui.theme ? ' on' : '');
      b.innerHTML = '<div class="tn"><i></i><span></span></div><div class="tb"></div>';
      (b.querySelector('i') as HTMLElement).style.background = themeMainColor(th.id);
      (b.querySelector('.tn span') as HTMLElement).textContent = th.name;
      (b.querySelector('.tb') as HTMLElement).textContent = th.badge;
      b.onclick = () => { setTheme(th.id); drawThemeCards(); };
      grid.append(b);
    }
    out.push(grid);
  }
  // terminal background: palette of the chosen theme as quick choices, own colour, gamma slider
  const bh = document.createElement('div'); bh.className = 'themecat'; bh.textContent = t('Фон терминала'); out.push(bh);
  const row = document.createElement('div'); row.className = 'bgrow';
  const tx = xtermTheme(ui.theme);
  // suggestions: shades of the theme's own accent and background. The ones of the theme's lightness are shown, the opposite ones sit behind "more"
  const lumOf = (c: string) => [1, 3, 5].reduce((a, i, k) => a + (parseInt(c.slice(i, i + 2), 16) || 0) * [0.299, 0.587, 0.114][k], 0);
  const themeLight = lumOf(String(tx.background)) > 140;
  const acc = themeAccent(ui.theme), bg0 = String(tx.background);
  const mixTo = (c: string, to: number, k: number) => '#' + [1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * (1 - k) + to * k).toString(16).padStart(2, '0')).join('');
  const seen = new Set<string>([bg0.toLowerCase()]);
  const mk = (c: string, title?: string) => { const v = c.toLowerCase(); if (seen.has(v)) return null; seen.add(v); return { c: v, title: title ?? v }; };
  const list = (xs: (string | null | { c: string; title: string })[]) => xs.map(x => (typeof x === 'string' ? mk(x) : x)).filter((x): x is { c: string; title: string } => !!x);
  const lightSet = list([mk('#ffffff', t('Белый')), ...[0.95, 0.9, 0.84, 0.76, 0.66].map(k => mixTo(acc, 255, k)), shadeHex(bg0, 6), shadeHex(bg0, -4), shadeHex(bg0, -9)]);
  const darkSet = list([mk('#000000', t('Чёрный')), ...[0.9, 0.84, 0.76, 0.66, 0.56].map(k => mixTo(acc, 0, k)), shadeHex(bg0, -4), shadeHex(bg0, 5), shadeHex(bg0, 10)]);
  const own = { c: '', title: t('Как в теме') };
  const near = [own, ...(themeLight ? lightSet : darkSet)], far = themeLight ? darkSet : lightSet;
  const opts = [...near, ...far];
  const swBtn = (o: { c: string; title: string }) => {
    const sw = document.createElement('button'); sw.className = 'bgsw' + (o.c === ui.bgColor ? ' on' : ''); sw.title = o.title;
    sw.style.background = o.c || String(tx.background);
    if (!o.c) sw.textContent = '●';
    sw.onclick = () => { ui.bgColor = o.c; applyThemeAll(); drawThemeCards(); };
    return sw;
  };
  const showFar = bgMoreOpen || far.some(o => o.c === ui.bgColor); // a chosen colour is never hidden
  for (const o of near) row.append(swBtn(o));
  if (far.length) {
    const more = document.createElement('button'); more.className = 'bgsw bgmore'; more.textContent = showFar ? '‹' : '…'; more.title = t(themeLight ? 'Тёмные цвета' : 'Светлые цвета');
    more.onclick = () => { bgMoreOpen = !showFar; drawThemeCards(); };
    row.append(more);
    if (showFar) for (const o of far) row.append(swBtn(o));
  }
  const pick = document.createElement('input'); pick.type = 'color'; pick.className = 'bgpick'; pick.title = t('Свой цвет');
  pick.value = ui.bgColor || String(tx.background);
  pick.oninput = () => { ui.bgColor = pick.value; applyThemeSoon(); };
  pick.onchange = () => drawThemeCards();
  row.append(pick); out.push(row);
  const note = document.createElement('div'); note.className = 'dimtxt';
  note.textContent = (modeFlipped ? '⚠ ' : '') + t('Светлый / тёмный режим подхватывает только Claude Code, запущенный после смены темы: перезапустите его во вкладке (/exit и снова claude).');
  if (modeFlipped) note.style.color = 'var(--warn, #e5a23a)';
  out.push(note);
  const gr = document.createElement('label'); gr.className = 'gamrow';
  const gl = document.createElement('span'); gl.textContent = t('Гамма фона') + ': ' + ui.gamma;
  const gs = document.createElement('input'); gs.type = 'range'; gs.min = '-50'; gs.max = '50'; gs.step = '1'; gs.value = String(ui.gamma);
  gs.oninput = () => { ui.gamma = Number(gs.value); gl.textContent = t('Гамма фона') + ': ' + ui.gamma; applyThemeSoon(); };
  const gz = document.createElement('button'); gz.className = 'field'; gz.textContent = '0'; gz.title = t('Сбросить');
  gz.onclick = () => { ui.gamma = 0; applyThemeAll(); drawThemeCards(); };
  gr.append(gl, gs, gz); out.push(gr);
  const ga = document.createElement('label'); ga.className = 'gamrow';
  const gc = document.createElement('input'); gc.type = 'checkbox'; gc.checked = ui.gammaAll;
  gc.onchange = () => { ui.gammaAll = gc.checked; applyThemeAll(); };
  const gt = document.createElement('span'); gt.textContent = t('Гамма для всего интерфейса (иначе только терминал)'); gt.style.minWidth = '0';
  ga.append(gc, gt); out.push(ga);
  $themeCards.replaceChildren(...out);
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
// ---------- hotkey cheat sheet (F1 / keyboard button) ----------
const KEYS: { sec: string; rows: [string, string][] }[] = [
  { sec: t('Вкладки и панели'), rows: [
    [t('Новая вкладка'), 'Ctrl+T'], [t('Закрыть панель / вкладку'), 'Ctrl+W'],
    [t('Следующая / предыдущая вкладка'), 'Ctrl+Tab | Ctrl+Shift+Tab'], [t('Переименовать вкладку'), t('два клика по вкладке')], [t('Вкладка по номеру'), 'Ctrl+1 … 9'],
    [t('Разделить вправо / вниз'), 'Ctrl+Shift+D | Ctrl+Shift+E'], [t('Перейти между панелями'), 'Alt+← → ↑ ↓'] ] },
  { sec: t('Терминал и чат'), rows: [
    [t('Перенос строки в чате (не отправлять)'), 'Shift+Enter'], [t('Прыжок в конец чата'), 'Ctrl+Shift+End'], [t('Быстрые фразы'), 'Ctrl+Shift+Space'], [t('Поиск в выводе панели'), 'Ctrl+Shift+F'], [t('Открыть ссылку в выводе'), 'Ctrl + клик'],
    [t('Копировать (при выделении)'), 'Ctrl+C'], [t('Копировать всегда'), 'Ctrl+Shift+C'], [t('Вставить'), 'Ctrl+V | Shift+Insert'],
    [t('Размер шрифта: больше / меньше / сброс'), 'Ctrl+= | Ctrl+- | Ctrl+0'] ] },
  { sec: t('Панели и поиск'), rows: [
    [t('Поиск по истории команд и избранное'), 'Ctrl+R'], [t('Боковая панель'), 'Ctrl+B'], [t('Проводник'), 'Ctrl+Shift+B'],
    [t('Инструменты'), 'Ctrl+Shift+J'], [t('Следующий / предыдущий блок (терминал, вкладки, проводник, инструменты)'), 'Ctrl+F6 | Ctrl+Shift+F6'], [t('Настройки'), 'Ctrl+,'], [t('Это окно'), 'F1'] ] },
];
const $keys = document.getElementById('keys')!;
(() => {
  const body = document.getElementById('keysBody')!;
  for (const g of KEYS) {
    const sec = document.createElement('div');
    const h = document.createElement('div'); h.className = 'ksec'; h.textContent = g.sec; sec.append(h);
    for (const [label, combo] of g.rows) {
      const row = document.createElement('div'); row.className = 'krow';
      const l = document.createElement('span'); l.textContent = label;
      const kk = document.createElement('span'); kk.className = 'kk';
      combo.split(' | ').forEach((alt, i) => {
        if (i) { const o = document.createElement('span'); o.className = 'dimtxt'; o.textContent = '/'; kk.append(o); }
        for (const k of alt.split('+')) { const kb = document.createElement('kbd'); kb.textContent = k; kk.append(kb); }
      });
      row.append(l, kk); sec.append(row);
    }
    body.append(sec);
  }
})();
function openKeys(v: boolean) { $keys.hidden = !v; if (!v) { const tab = tabs[activeTab]; if (tab) panes.get(tab.active)?.term.focus(); } }
document.getElementById('btnKeys')!.onclick = () => openKeys($keys.hidden);
document.getElementById('keysClose')!.onclick = () => openKeys(false);
$keys.addEventListener('mousedown', ev => { if (ev.target === $keys) openKeys(false); });
window.addEventListener('keydown', e => {
  if (e.key === 'F1') { e.preventDefault(); e.stopPropagation(); openKeys($keys.hidden); }
  else if (e.key === 'Escape' && !$keys.hidden) { e.preventDefault(); e.stopPropagation(); openKeys(false); }
}, true);

const $decorBox = document.getElementById('decorBox')!;
function fillDecorBox() { if (!$decorBox.childElementCount) $decorBox.replaceChildren(decorSettings()); }
function openSettings(v: boolean) { $settings.hidden = !v; if (v) { closePhrases(); void syncProvPlugin(); phraseEditor(document.getElementById('phraseBox')!); drawThemeCards(); syncLookUi(); $decorBox.replaceChildren(); if ($setQ.value) { $setQ.value = ''; applySetSearch(); } else if (setTab === 'decor') fillDecorBox(); } }
document.getElementById('btnSet')!.onclick = () => openSettings($settings.hidden);
document.getElementById('setClose')!.onclick = () => openSettings(false);
$settings.addEventListener('mousedown', ev => { if (ev.target === $settings) openSettings(false); });
window.addEventListener('keydown', e => { if (e.key === 'Escape' && !$settings.hidden && document.activeElement === $setQ && $setQ.value) { e.preventDefault(); e.stopPropagation(); $setQ.value = ''; applySetSearch(); return; } if (e.key === 'Escape' && !$settings.hidden) { e.preventDefault(); e.stopPropagation(); openSettings(false); } }, true);
const PANE_IDS = ['appearance', 'decor', 'term', 'tabs', 'agents', 'stt', 'system'];
const $setQ = document.getElementById('setQ') as HTMLInputElement;
let setTab = 'appearance';
const paneOf = (id: string) => document.getElementById('pane-' + id)!;
const paneItems = (pane: HTMLElement) => Array.from(((pane.querySelector('[data-items]') as HTMLElement | null) ?? pane).children).filter(c => !c.classList.contains('sechd')) as HTMLElement[];
// TEMPORARY diagnostics (2026-12-22): what the agent watcher sees per pane and why it does or does not alert. Remove with aw.mountDiag.
/* switched off 2026-12-29; to bring it back: uncomment and pass diagRows to mountAgentSettings below
function diagRows(): aw.DiagRow[] {
  const now = Date.now();
  const out: aw.DiagRow[] = [];
  tabs.forEach((tb, ti) => {
    const nm = tb.name || basename(panes.get(tb.active)?.cwd ?? '') || 'shell';
    for (const l of leaves(tb.root)) {
      const p = panes.get(l.id); if (!p) continue;
      const key = p.agent?.key ?? '';
      const tail = screenTail(p, 10);
      const matched = key ? aw.findQuestion(key, tail) : '';
      const quiet = Math.round(quietMs(p, now) / 1000);
      const watched = !!tabs[activeTab] && tabs[activeTab].active === p.id && document.hasFocus();
      let reason: string;
      if (!key) reason = t('Не агент: вкладка запущена не через список агентов, слежения нет');
      else if (!p.spawned) reason = t('Панель ещё не запущена');
      else if (p.boot) reason = t('Агент запускается');
      else if (p.hold || resumeStarting(p)) reason = t('Ждёт возобновления разговора');
      else if (atShellPrompt(p.term)) reason = t('На экране приглашение оболочки: агент не работает');
      else if (!aw.watchOn(key)) reason = t('Агент не включён в наблюдение (галка в списке выше)');
      else if (!matched) reason = t('Вопрос не найден: ни один шаблон не подошёл к последним строкам');
      else if (watched) reason = t('Вопрос найден, но вы смотрите на эту панель: оповещение не нужно');
      else if (!p.qSince || now - p.qSince < 2000) reason = t('Вопрос найден, ждём 2 секунды, что он не исчезнет');
      else reason = t('Вопрос найден: оповещение отправлено');
      out.push({ label: `${ti + 1}. ${nm}`, key, watched, reason, matched, wst: p.wst ?? '', quietSec: quiet, tail });
    }
  });
  return out;
}
*/
function mountAgents() { aw.mountAgentSettings(document.getElementById('tab-agents')!, AGENTS.map(a => a.key), () => renderTabs()); }
function sttMounted() { const h = document.getElementById('tab-stt')!; if (!h.childElementCount) mountSttSettings(h); }
function showSetTab(id: string) {
  setTab = id;
  $settings.querySelectorAll<HTMLElement>('.mtab').forEach(x => x.classList.toggle('on', x.dataset.tab === id));
  for (const p of PANE_IDS) paneOf(p).hidden = p !== id;
  if (id === 'stt') mountSttSettings(document.getElementById('tab-stt')!);
  if (id === 'agents') mountAgents();
  if (id === 'decor') fillDecorBox();
}
/** The search box: filters the items of every section by their text; without a query it is the normal tabbed view again. */
function applySetSearch() {
  const q = $setQ.value.trim().toLowerCase();
  $settings.classList.toggle('searching', !!q);
  for (const p of PANE_IDS) for (const it of paneItems(paneOf(p))) it.style.display = '';
  document.getElementById('setNone')!.hidden = true;
  if (!q) { showSetTab(setTab); return; }
  sttMounted(); fillDecorBox(); mountAgents();
  let any = false;
  for (const p of PANE_IDS) {
    const pane = paneOf(p); let hit = false;
    for (const it of paneItems(pane)) {
      const hay = (it.textContent + ' ' + Array.from(it.querySelectorAll('[title]')).map(e => e.getAttribute('title')).join(' ') + ' ' + (it.getAttribute('title') ?? '')).toLowerCase();
      const m = hay.includes(q); it.style.display = m ? '' : 'none'; if (m) hit = true;
    }
    pane.hidden = !hit; if (hit) any = true;
  }
  document.getElementById('setNone')!.hidden = any;
}
$setQ.oninput = applySetSearch;
$settings.querySelectorAll<HTMLElement>('.mtab').forEach(tb => { tb.onclick = () => { $setQ.value = ''; $settings.classList.remove('searching'); applySetSearch(); showSetTab(tb.dataset.tab!); }; });
// terminal look: font, line height, cursor, density. Cell size changes -> re-fit (fitPane keeps the cursor line intact).
const $lhSel = document.getElementById('lhSel') as HTMLSelectElement;
const $blinkOn = document.getElementById('blinkOn') as HTMLInputElement;
const $glOn = document.getElementById('glOn') as HTMLInputElement;
const $scrollSel = document.getElementById('scrollSel') as HTMLSelectElement;
const $csOn = document.getElementById('csOn') as HTMLInputElement;
const $resumeSel = document.getElementById('resumeSel') as HTMLSelectElement;
const $langSel = document.getElementById('langSel') as HTMLSelectElement;
for (const l of LANGS) { const o = document.createElement('option'); o.value = l.id; o.textContent = l.name; $langSel.append(o); }
$langSel.value = lang;
$langSel.onchange = () => {
  setLang($langSel.value as Lang); // saved; texts are built at start-up, so it takes effect on the next launch (no reload: it would cut running agents)
  document.getElementById('langNote')!.hidden = false;
};
function syncLookUi() {
  { const fs = document.getElementById('fontSel') as HTMLSelectElement | null; if (fs) fs.value = ui.fontFamily; }
  $lhSel.value = String(ui.lineHeight); $blinkOn.checked = ui.cursorBlink; $glOn.checked = ui.webgl; $glSleep.checked = ui.glSleep; $scrollSel.value = String(ui.scrollback); $csOn.checked = ui.copyOnSelect; $resumeSel.value = ui.resumeMode;
  document.querySelectorAll<HTMLElement>('#cursorSeg .segb').forEach(b => b.classList.toggle('on', b.dataset.v === ui.cursorStyle));
  document.querySelectorAll<HTMLElement>('#densSeg .segb').forEach(b => b.classList.toggle('on', b.dataset.v === ui.density));
  $fsVal.textContent = String(ui.fontSize);
}
/** The terminal font also sets paths, explorer names, the SQL editor and results, command search (--font-term); everything else uses the interface font or the fixed code font. */
function applyMonoFont() { document.documentElement.style.setProperty('--font-term', ui.fontFamily); }
applyMonoFont();
function applyLook() {
  document.documentElement.dataset.density = ui.density;
  applyMonoFont();
  for (const p of panes.values()) {
    const o = p.term.options;
    o.fontFamily = ui.fontFamily; o.fontSize = ui.fontSize; o.lineHeight = ui.lineHeight; o.cursorStyle = ui.cursorStyle; o.cursorBlink = ui.cursorBlink;
    try { (p.term as unknown as { clearTextureAtlas?: () => void }).clearTextureAtlas?.(); } catch { /* ignore */ }
  }
  dlog('look', { font: ui.fontFamily, size: ui.fontSize, lh: ui.lineHeight, cursor: ui.cursorStyle, density: ui.density });
  syncLookUi(); saveUi();
  requestAnimationFrame(fitAll); window.setTimeout(fitAll, 250);
}
if (!FONTS.some(f => f.fam === ui.fontFamily)) ui.fontFamily = FONTS[0].fam;
async function setFontFamily(fam: string) {
  ui.fontFamily = fam;
  syncLookUi(); // highlight at once
  const first = fam.split(',')[0].trim();
  try { await Promise.all([document.fonts.load(`400 ${ui.fontSize}px ${first}`, 'Abc Абв 123'), document.fonts.load(`700 ${ui.fontSize}px ${first}`, 'Abc Абв 123')]); } catch { /* system font */ }
  applyLook();
}
const $fontSel = document.getElementById('fontSel') as HTMLSelectElement;
for (const c of FONT_CATS) {
  const g = document.createElement('optgroup'); g.label = c.label;
  for (const f of FONTS.filter(x => x.cat === c.id)) {
    const o = document.createElement('option');
    o.value = f.fam; o.textContent = f.name + ' · ' + f.tag + (f.cyr ? '' : ' *'); o.style.fontFamily = f.fam;
    g.append(o);
  }
  $fontSel.append(g);
}
$fontSel.value = ui.fontFamily;
const $fontNote = document.getElementById('fontNote')!;
function updFontNote() { const f = FONTS.find(x => x.fam === ui.fontFamily); $fontNote.textContent = f && !f.cyr ? '* ' + t('без кириллицы — буквы берутся из JetBrains Mono') : ''; }
$fontSel.onchange = () => { void setFontFamily($fontSel.value).then(updFontNote); };
updFontNote();
const $uiFontSel = document.getElementById('uiFontSel') as HTMLSelectElement;
for (const f of UI_FONTS) { const o = document.createElement('option'); o.value = f.id; o.textContent = f.name; o.style.fontFamily = f.fam; $uiFontSel.append(o); }
$uiFontSel.value = ui.uiFont;
$uiFontSel.onchange = () => { ui.uiFont = $uiFontSel.value; applyUiFont(); saveUi(); };
$lhSel.onchange = () => { ui.lineHeight = Number($lhSel.value) || 1.2; applyLook(); };
$blinkOn.onchange = () => { ui.cursorBlink = $blinkOn.checked; applyLook(); };
$glOn.onchange = () => { ui.webgl = $glOn.checked; applyLook(); };
const $glSleep = document.getElementById('glSleep') as HTMLInputElement;
$glSleep.onchange = () => {
  ui.glSleep = $glSleep.checked; applyLook();
  if (ui.glSleep) sleepHiddenGl(); else { window.clearTimeout(glSleepTimer); for (const p of panes.values()) setWebgl(p, ui.webgl); }
};
$scrollSel.onchange = () => { ui.scrollback = Number($scrollSel.value) || 10000; saveUi(); for (const p of panes.values()) p.term.options.scrollback = ui.scrollback; };
$csOn.onchange = () => { ui.copyOnSelect = $csOn.checked; saveUi(); };
const $layKey = document.getElementById('layKeySel') as HTMLSelectElement;
$layKey.value = ui.layoutKey; $layKey.onchange = () => { ui.layoutKey = $layKey.value as typeof ui.layoutKey; saveUi(); guardSticky(); };
const $layCyr = document.getElementById('layCyrSel') as HTMLSelectElement;
$layCyr.value = ui.layoutCyr; $layCyr.onchange = () => { ui.layoutCyr = $layCyr.value as typeof ui.layoutCyr; saveUi(); };
$resumeSel.onchange = () => { ui.resumeMode = $resumeSel.value as typeof ui.resumeMode; saveUi(); };
document.querySelectorAll<HTMLElement>('#cursorSeg .segb').forEach(b => { b.onclick = () => { ui.cursorStyle = b.dataset.v as typeof ui.cursorStyle; applyLook(); }; });
document.querySelectorAll<HTMLElement>('#densSeg .segb').forEach(b => { b.onclick = () => { ui.density = b.dataset.v as typeof ui.density; applyLook(); }; });
document.getElementById('fsMinus')!.onclick = () => setFont(ui.fontSize - 1);
const $dbgOn = document.getElementById('dbgOn') as HTMLInputElement;
$dbgOn.checked = ui.debug; $dbgOn.onchange = () => { ui.debug = $dbgOn.checked; ui.debugAt = ui.debug ? Date.now() : 0; saveUi(); };
initStt({
  insert: text => { const tb = tabs[activeTab]; if (tb) { void invoke('pty_write', { id: tb.active, data: text }); noteInput(tb.active, text); } },
  focus: () => { const tb = tabs[activeTab]; if (tb) panes.get(tb.active)?.term.focus(); },
});

let appVersion = '';
const openHelp = initHelp({ installed: () => plugins.map(p => p.id), reload: () => reloadPlugins(), openDir: () => { void invoke<string>('plugins_dir').then(d => invoke('open_default', { path: d })).catch(() => { /* the OS reports it */ }); }, version: () => appVersion, onClose: () => { const tab = tabs[activeTab]; if (tab) panes.get(tab.active)?.term.focus(); } });
// build badge: dev / prod, version, build time
void invoke<{ version: string; channel: string; built: number }>('app_info').then(i => {
  appVersion = `${i.channel.toUpperCase()} v${i.version}`;
  const b = document.getElementById('verBadge')!;
  const d = i.built ? new Date(i.built * 1000) : null;
  const when = d ? ` · ${d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' })} ${d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}` : '';
  b.textContent = `${i.channel.toUpperCase()} v${i.version}${when}`;
  b.classList.add(i.channel);
  b.title = i.channel === 'dev' ? t('Сборка для разработки (отдельные данные)') : t('Рабочая сборка');
  document.title = `MiniTerm ${i.channel === 'dev' ? '[DEV] ' : ''}v${i.version}`;
  appChannel = i.channel;
  if (i.channel === 'prod') {
    window.setTimeout(() => void checkUpdate(false), 4000);
    // Then simply every 2 hours, also with an offer already shown: a newer release replaces it.
    window.setInterval(() => void checkUpdate(false), 2 * 3600 * 1000);
  }
}).catch(() => { /* not in tauri */ });

// ---------- self-update from GitHub ----------
type UpdInfo = { current: string; latest: string; newer: boolean; notes: string; asset_url: string; page: string };
let appChannel = '';
const $updBtn = document.getElementById('btnUpd') as HTMLButtonElement;
const $updStatus = document.getElementById('updStatus')!;
let pendingUpd: UpdInfo | null = null;
/** Release notes may carry several languages: `<!--lang:ru--> … <!--lang:uk--> … <!--lang:en--> …`; show the UI language. */
function notesForLang(body: string): string {
  const parts = body.split(/<!--\s*lang:(\w+)\s*-->/);
  let txt = body;
  if (parts.length > 2) {
    const m: Record<string, string> = {};
    for (let i = 1; i + 1 < parts.length; i += 2) m[parts[i]] = parts[i + 1];
    txt = m[lang] ?? m.en ?? m.ru ?? parts[0];
  }
  return txt.replace(/^#+\s*/gm, '').replace(/\*\*/g, '').trim();
}
let updBusy = false;
async function offerUpdate(u: UpdInfo) {
  if (!u.asset_url) { $updStatus.textContent = t('v{v}: в релизе нет exe-файла', { v: u.latest }); return; }
  const notes = notesForLang(u.notes).slice(0, 700);
  const ok = await confirmDialog(t('Обновить до {v}?', { v: u.latest }),
    t('Сейчас v{cur}. Приложение закроется, скачает обновление с GitHub и запустится само.', { cur: u.current }) + (notes ? '\n\n' + notes : ''), t('Обновить и перезапустить'));
  if (!ok) return;
  $updStatus.textContent = t('Скачиваю…');
  // The header button is what the user sees: without progress there it looks like nothing happened.
  $updBtn.disabled = true; $updBtn.textContent = '⬇ ' + t('Скачиваю…');
  try {
    await invoke('apply_update', { assetUrl: u.asset_url });
    saveNow(); await saveScreens();
    await win.destroy();
  } catch (e) {
    $updStatus.textContent = '✗ ' + tErr(e);
    $updBtn.disabled = false; $updBtn.textContent = `⬆ ${u.latest}`;
    await confirmDialog(t('Не удалось обновить'), tErr(e), 'OK');
  }
}
/** The header button: the offer may be hours old, so ask GitHub again and go straight to the newest release. */
async function updateNow() {
  if (updBusy || !pendingUpd) return;
  updBusy = true;
  try {
    await checkUpdate(false);
    await offerUpdate(pendingUpd);
  } finally { updBusy = false; }
}
async function checkUpdate(manual: boolean) {
  if (manual) $updStatus.textContent = t('Проверяю…');
  try {
    const u = await invoke<UpdInfo>('check_update');
    if ($updBtn.disabled) return;
    if (u.newer) {
      pendingUpd = u;
      $updBtn.hidden = false; $updBtn.textContent = `⬆ ${u.latest}`; $updBtn.title = t('Доступно обновление: {v}', { v: u.latest });
      $updStatus.textContent = t('Доступна {v}', { v: u.latest });
      if (manual && !updBusy) { updBusy = true; try { await offerUpdate(u); } finally { updBusy = false; } }
    } else if (manual) $updStatus.textContent = t('Установлена последняя версия (v{v})', { v: u.current });
  } catch (e) { if (manual) $updStatus.textContent = '✗ ' + tErr(e); }
}
$updBtn.onclick = () => void updateNow();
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
// A frameless window that is maximized can reach past the work area (under the taskbar): pad the page by the overshoot
// so the bottom line (agent status bar) stays visible.
let fixMaxT = 0;
async function fixMaxOvershoot() {
  let pad = [0, 0, 0, 0]; // top right bottom left
  try {
    if (await win.isMaximized()) {
      const sc = screen as Screen & { availLeft?: number; availTop?: number };
      const aL = sc.availLeft ?? 0, aT = sc.availTop ?? 0;
      const top = Math.max(0, aT - window.screenY), left = Math.max(0, aL - window.screenX);
      const bottom = Math.max(0, window.screenY + window.outerHeight - (aT + sc.availHeight));
      const right = Math.max(0, window.screenX + window.outerWidth - (aL + sc.availWidth));
      pad = [top, right, bottom, left].map(v => (v > 0 && v < 40 ? Math.round(v) : 0));
    }
  } catch { /* ignore */ }
  document.body.style.padding = pad.map(v => v + 'px').join(' ');
  void invoke('js_beat', { note: `maximize pad ${pad.join(',')} (screenY ${window.screenY}, outerH ${window.outerHeight}, availH ${screen.availHeight})` }).catch(() => {});
}
window.addEventListener('resize', () => { window.clearTimeout(fixMaxT); fixMaxT = window.setTimeout(() => void fixMaxOvershoot(), 120); });

// Window placement is remembered: size, position and "maximized" are restored at the next start.
const WIN_KEY = 'miniterm.win';
type WinState = { x: number; y: number; w: number; h: number; max: boolean };
let winSaveT = 0;
async function saveWinState() {
  try {
    const old: WinState | null = JSON.parse(localStorage.getItem(WIN_KEY) ?? 'null');
    const max = await win.isMaximized();
    if (max || await win.isMinimized()) { if (old) { old.max = max; localStorage.setItem(WIN_KEY, JSON.stringify(old)); } else if (max) localStorage.setItem(WIN_KEY, JSON.stringify({ x: 0, y: 0, w: 0, h: 0, max })); return; }
    const p = await win.outerPosition(), z = await win.innerSize();
    if (p.x < -10000 || z.width < 200) return;
    localStorage.setItem(WIN_KEY, JSON.stringify({ x: p.x, y: p.y, w: z.width, h: z.height, max: false }));
  } catch { /* ignore */ }
}
const saveWinSoon = () => { window.clearTimeout(winSaveT); winSaveT = window.setTimeout(() => void saveWinState(), 400); };
void win.onResized(saveWinSoon); void win.onMoved(saveWinSoon);
void (async () => {
  try {
    const st: WinState | null = JSON.parse(localStorage.getItem(WIN_KEY) ?? 'null');
    if (!st) return;
    if (st.w >= 400 && st.h >= 300) {
      const mons = await availableMonitors();
      // the saved corner must still be on a screen (a monitor may have been unplugged)
      const ok = mons.some(m => st.x >= m.position.x - 50 && st.x < m.position.x + m.size.width - 100 && st.y >= m.position.y - 10 && st.y < m.position.y + m.size.height - 100);
      await win.setSize(new PhysicalSize(st.w, st.h));
      if (ok) await win.setPosition(new PhysicalPosition(st.x, st.y));
    }
    if (st.max) await win.maximize();
  } catch { /* ignore */ }
})();

void win.onCloseRequested(async ev => {
  ev.preventDefault();
  for (const m of mounted.values()) { const h = m.handle; if (h && h.beforeClose && !(await h.beforeClose())) return; }
  const ok = await confirmDialog(t('Закрыть MiniTerm?'), t('Все вкладки закроются, запущенные процессы (в том числе агенты) будут оборваны.'), t('Закрыть приложение'));
  if (ok) { saveNow(); await saveScreens(); await win.destroy(); }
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
  copy: text => { void copyText(text); },
  invoke: <T,>(cmd: string, args?: Record<string, unknown>) => invoke<T>(cmd, args),
  ui: { h: domH as PluginApi['ui']['h'], btn: domBtn },
  t, tErr,
  cwd: () => panes.get(tabs[activeTab]?.active ?? -1)?.cwd ?? '',
  help: section => openHelp(section),
  onCwd: cb => { cwdListeners.push(cb); },
  launch: launchPooled,
  relaunch: relaunchPooled,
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
  // narrow panel: the strip of tools scrolls sideways; the chosen one is always brought into view
  ($ttabs.querySelector('.ttab.on') as HTMLElement | null)?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  updateToolFades();
  updateSideSections();
  saveUi();
}
/** Fades at the ends of the tool strip show that more tools are hidden to the left / right. */
function updateToolFades() {
  const max = $ttabs.scrollWidth - $ttabs.clientWidth;
  $ttabs.classList.toggle('fade-l', $ttabs.scrollLeft > 2);
  $ttabs.classList.toggle('fade-r', $ttabs.scrollLeft < max - 2);
}
$ttabs.addEventListener('scroll', updateToolFades, { passive: true });
$ttabs.addEventListener('wheel', e => {   // a mouse wheel scrolls the strip sideways
  if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && $ttabs.scrollWidth > $ttabs.clientWidth) { $ttabs.scrollLeft += e.deltaY; e.preventDefault(); }
}, { passive: false });
new ResizeObserver(updateToolFades).observe($ttabs);
function addToolTab(pl: { id: string; icon: string; title: string }) {
  const b = document.createElement('button');
  b.className = 'ttab'; b.dataset.id = pl.id; b.innerHTML = ic(pl.icon, 14);
  const bl = document.createElement('span'); bl.textContent = pl.title; b.append(bl);
  b.onclick = () => selectTool(pl.id);
  $ttabs.appendChild(b);
  updateToolFades();
}
for (const pl of plugins) addToolTab(pl);
// plugins from the plugins folder join after the start; the tool that was open last time is restored if it is one of them.
// The same loader runs again on "Reload plugins": new files appear, changed ones are replaced, deleted ones go away, with no restart.
const extIds = new Set<string>();
const extSig = new Map<string, string>();
async function reloadPlugins(): Promise<{ added: number; updated: number; removed: number }> {
  const builtin = plugins.filter(p => !extIds.has(p.id));
  const sigs = new Map<string, string>();
  const old = new Map(extSig);
  const ext = await loadExternalPlugins(builtin, sigs);
  let added = 0, updated = 0, removed = 0;
  const drop = (id: string) => {
    const m = mounted.get(id); if (m) { m.pane.remove(); mounted.delete(id); }
    $ttabs.querySelector(`.ttab[data-id="${id}"]`)?.remove();
    document.querySelectorAll(`style[data-plugin="${id}"]`).forEach(x => x.remove());
  };
  for (const id of [...extIds]) if (!ext.some(p => p.id === id)) { drop(id); const i = plugins.findIndex(p => p.id === id); if (i >= 0) plugins.splice(i, 1); extIds.delete(id); extSig.delete(id); removed++; }
  for (const pl of ext) {
    const i = plugins.findIndex(p => p.id === pl.id);
    if (i < 0) { plugins.push(pl); extIds.add(pl.id); extSig.set(pl.id, sigs.get(pl.id) ?? ''); addToolTab(pl); added++; continue; }
    if (old.get(pl.id) === sigs.get(pl.id)) {   // same file: the loader added a duplicate style, drop it and keep the running tool
      document.querySelectorAll(`style[data-plugin="${pl.id}"]`).forEach((x, n, all) => { if (n === all.length - 1 && all.length > 1) x.remove(); });
      continue;
    }
    const keepStyle = document.querySelectorAll(`style[data-plugin="${pl.id}"]`);
    keepStyle.forEach((x, n) => { if (n < keepStyle.length - 1) x.remove(); });
    const m = mounted.get(pl.id); if (m) { m.pane.remove(); mounted.delete(pl.id); }
    plugins[i] = pl; extSig.set(pl.id, sigs.get(pl.id) ?? '');
    $ttabs.querySelector(`.ttab[data-id="${pl.id}"]`)?.remove(); addToolTab(pl);
    updated++;
  }
  if (!plugins.some(p => p.id === ui.tool)) ui.tool = plugins[0].id;
  if (ui.tools) selectTool(ui.tool); else $ttabs.querySelectorAll('.ttab').forEach(b => b.classList.toggle('on', (b as HTMLElement).dataset.id === ui.tool));
  return { added, updated, removed };
}
const wantTool = ui.tool;
// The providers plugin ships with the app; it can be removed here and put back (src-tauri/src/bundled.rs).
const $provPlug = document.getElementById('provPlug') as HTMLButtonElement;
let provInstalled = false;
async function syncProvPlugin() {
  const list = await invoke<{ id: string; installed: boolean }[]>('bundled_plugins').catch(() => null);
  provInstalled = !!list?.find(p => p.id === 'providers')?.installed;
  $provPlug.textContent = provInstalled ? t('Удалить') : t('Установить');
}
$provPlug.onclick = async () => {
  $provPlug.disabled = true;
  try {
    await invoke('bundled_plugin_set', { id: 'providers', install: !provInstalled });
    await reloadPlugins();
  } catch (e) { document.getElementById('provMsg')!.textContent = tErr(e); }
  await syncProvPlugin();
  $provPlug.disabled = false;
};
// external plugins are read and imported AFTER the first tab is on screen (startPlugins is called from the start-up code below)
const startPlugins = () => void reloadPlugins().then(() => { mark('plugins'); if (plugins.some(p => p.id === wantTool) && ui.tools) selectTool(wantTool); });
document.getElementById('tAll')!.onclick = e => {
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
  showCtxMenu(r.right - 220, r.bottom + 4, plugins.map(p => ({ label: p.title, hint: p.id === ui.tool ? '✓' : '', run: () => selectTool(p.id) })));
};
document.getElementById('tReload')!.onclick = () => { void reloadPlugins().catch(() => { /* a broken file is skipped by the loader */ }); };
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
const $xp = document.getElementById('xp')!;
type Ent = { name: string; dir: boolean };
type Found = { path: string; dir: boolean };
const $ftree = document.getElementById('ftree')!;
const $fq = document.getElementById('fq') as HTMLInputElement;
const $fpath = document.getElementById('fpath') as HTMLInputElement;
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
  if (tab) { void invoke('pty_write', { id: tab.active, data: text }); noteInput(tab.active, text); panes.get(tab.active)?.term.focus(); }
}
/** `cd` in the words of the shell the active pane runs. */
function cdCommand(shell: string | undefined, path: string): string {
  const sh = (p: string) => `'${p.replace(/'/g, `'\\''`)}'`;
  if (!shell) return `cd ${psQuote(path)}`;
  if (shell === 'cmd') return `cd /d "${path}"`;
  if (shell === 'gitbash') return `cd ${sh(path.replace(/\\/g, '/'))}`;
  return `cd "$(wslpath ${sh(path)})"`;
}
function cdTo(path: string) { sendToActive(cdCommand(panes.get(tabs[activeTab]?.active ?? -1)?.shell, path) + '\r'); }

const cwdListeners: (() => void)[] = []; // tools that follow the folder of the active pane
function syncExplorer(force = false) {
  const cwd = panes.get(tabs[activeTab]?.active ?? -1)?.cwd ?? '';
  if (cwd && (cwd !== lastSync || force)) {
    lastSync = cwd; explRoot = cwd;
    for (const f of cwdListeners) f();
    if (ui.files) void explRender();
  }
}

function fileRow(kind: 'file' | 'dir' | 'dir-open', name: string, dir: boolean, indent: number, sub?: string): HTMLElement {
  const r = document.createElement('div');
  r.className = 'fr' + (dir ? ' dir' : '');
  r.style.paddingLeft = `${8 + indent * 14}px`;
  const icn = document.createElement('span'); icn.className = 'ic';
  icn.innerHTML = kind === 'file' ? '<span style="width:12px"></span>' + fileIcon(name, 14) : ic(kind === 'dir-open' ? 'chevron-down' : 'chevron-right', 12) + ic('folder', 14);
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
  if (explRoot) { pushRecent(explRoot); qbTree.refresh(); }
  $files.classList.toggle('xp', ui.xpMode);
  $xp.hidden = !ui.xpMode;
  if (ui.xpMode) {
    if (ui.xpDual && !rootB && explRoot) { rootB = explRoot; void xpB.load(); }
    if (explRoot) await xpA.load();
    return;
  }
  $fq.placeholder = t('Поиск папок и файлов…');
  if (document.activeElement !== $fpath) $fpath.value = explRoot;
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

const $xpA = document.getElementById('xpA')!;
const $xpB = document.getElementById('xpB')!;
let rootB = ''; // the second panel's folder: kept while the app runs, not saved
const xpCommon = {
  cd: (p: string) => cdTo(p),
  insert: (p: string) => sendToActive(psQuote(p) + ' '),
  open: (p: string) => openInTool(p),
  sysOpen: (p: string) => { void invoke('open_default', { path: p }).catch(() => { /* shown nowhere: the OS reports it */ }); },
  dual: () => ui.xpDual,
  toggleDual: () => {
    ui.xpDual = !ui.xpDual;
    if (ui.xpDual && !rootB) rootB = explRoot;
    applyLayout();
    if (ui.xpDual) void xpB.load();
    requestAnimationFrame(fitAll);
  },
  confirm: (a: string, b: string, c: string) => confirmDialog(a, b, c),
  menu: (x: number, y: number, items: { label: string; hint?: string; off?: boolean; run: () => void }[]) => showCtxMenu(x, y, items),
  copy: (s: string) => { void copyText(s); },
};
const xpA = createPanel($xpA, {
  ...xpCommon,
  root: () => explRoot,
  setRoot: p => { explRoot = p; void explRender(); },
  other: () => (ui.xpDual ? xpB : null),
});
const xpB = createPanel($xpB, {
  ...xpCommon,
  root: () => rootB,
  setRoot: p => { rootB = p; void xpB.load(); },
  other: () => (ui.xpDual ? xpA : null),
});
// quick links (pinned folders) above the tree
const qbTree = createQuickBar({ cur: () => explRoot, go: p => { explRoot = p; $fq.value = ''; void explRender(); }, menu: (x, y, items) => showCtxMenu(x, y, items) });
document.getElementById('qrow')!.append(qbTree.el);
// the divider between the two panels: drag to change the percentage
document.getElementById('xpDiv')!.onmousedown = ev => {
  ev.preventDefault();
  const r = $xp.getBoundingClientRect();
  const move = (m: MouseEvent) => { ui.xpPct = Math.round(Math.max(15, Math.min(85, ((m.clientX - r.left) / r.width) * 100)) * 10) / 10; $xpA.style.flexBasis = ui.xpPct + '%'; };
  const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); saveUi(); };
  window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
};
// address bar: type or paste a folder or file path; Enter (or a paste) goes there, a file path opens its folder and selects the file
async function goPath(raw: string) {
  const p = raw.trim().replace(/^["']+|["']+$/g, '').replace(/\//g, '\\').replace(/[\\]+$/, (m) => (/^[A-Za-z]:$/.test(raw.trim().slice(0, -m.length)) ? '\\' : ''));
  if (!p) return;
  const kind = await invoke<string>('fs_stat', { path: p }).catch(() => 'none');
  if (kind === 'dir') { explRoot = p; $fq.value = ''; void explRender(); }
  else if (kind === 'file') { explRoot = parentPath(p); $fq.value = ''; void explRender(); }
  else { $fpath.classList.add('bad'); window.setTimeout(() => $fpath.classList.remove('bad'), 900); return; }
  $fpath.blur();
}
$fpath.onfocus = () => $fpath.select();
$fpath.onkeydown = ev => {
  ev.stopPropagation();
  if (ev.key === 'Enter') void goPath($fpath.value);
  else if (ev.key === 'Escape') { $fpath.value = explRoot; $fpath.blur(); }
};
$fpath.onpaste = () => window.setTimeout(() => void goPath($fpath.value), 0);
$fpath.onblur = () => { $fpath.value = explRoot; };
document.getElementById('fMode')!.onclick = () => { ui.xpMode = !ui.xpMode; applyLayout(); void explRender(); };
document.getElementById('fgrip')!.onmousedown = ev => {
  ev.preventDefault();
  applyMainMin();
  const left = $files.getBoundingClientRect().left;
  const move = (m: MouseEvent) => { ui.xpW = Math.max(300, m.clientX - left); fitFilesWidth(); fitAll(); };
  const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); ui.xpW = $files.offsetWidth; saveUi(); fitAll(); };
  window.addEventListener('mousemove', move);
  window.addEventListener('mouseup', up);
};
document.getElementById('fUp')!.onclick = () => { if (explRoot) { explRoot = parentPath(explRoot); void explRender(); } };
document.getElementById('fRef')!.onclick = () => { dirCache.clear(); void explRender(); };
$fq.addEventListener('input', () => { clearTimeout(fqTimer); fqTimer = window.setTimeout(() => void explRender(), 250); });

// ---------- boot ----------
let savedScreens: Record<string, string> = {};
async function restoreNode(s: SNode, ids: number[]): Promise<Node> {
  if (s.t === 'leaf') {
    const id = await createPane(s.agent?.cwd || s.cwd, { sid: s.sid, screen: s.sid ? savedScreens[s.sid] : undefined, agent: s.agent, shell: s.shell, asleep: s.asleep });
    ids.push(id);
    return { t: 'leaf', id };
  }
  const a = await restoreNode(s.a, ids);
  const b = await restoreNode(s.b, ids);
  return { t: 'split', dir: s.dir, a, b, r: s.r };
}

/** After a restart: offer to bring the agents (claude, mlai, ...) that were running back to their conversations. */
async function offerResume(only?: Tab[]) {
  try { await offerResumeInner(only); }
  // until the answer is known the restored record is protected from the idle-prompt watcher (a pane that spawned first sits at a prompt for seconds)
  finally { for (const t of only ?? tabs) for (const l of leaves(t.root)) { const p = panes.get(l.id); if (p) p.hold = false; } }
}
async function offerResumeInner(only?: Tab[]) {
  if (ui.resumeMode === 'off' && !only) return;
  const seen = new Set<string>();
  const items: { p: Pane; cmd: string }[] = [];
  for (const t of only ?? tabs) for (const l of leaves(t.root)) {
    const p = panes.get(l.id);
    if (!p?.agent || p.asleep) continue; // a sleeping tab stays asleep over a restart
    const k = p.agent.key + '|' + p.agent.cwd.toLowerCase();
    // free-pi allows one session at a time: only the first pane gets it back
    if (p.agent.key === 'free-pi' && items.some(i => i.p.agent?.key === 'free-pi')) { p.agent = undefined; continue; }
    items.push({ p, cmd: resumeCommand(p.agent, seen.has(k)) });
    seen.add(k);
  }
  if (!items.length) return;
  let ok = ui.resumeMode === 'auto' && !only;
  if (!ok) ok = await confirmDialog(t('Вернуть разговоры ({n})?', { n: items.length }),
    items.map(i => `${basename(i.p.agent!.cwd) || i.p.agent!.cwd}: ${i.cmd}`).join('\n'), t('Вернуть'), true);
  if (!ok) {
    // not lost: the list is kept (also over restarts) and offered by a button until the chats are back
    const add = items.map(i => ({ sid: i.p.sid, agent: i.p.agent! }));
    saveLater([...loadLater().filter(o => !add.some(a => a.sid === o.sid)), ...add]);
    for (const i of items) i.p.agent = undefined;
    drawLater(); return;
  }
  startResume(items);
}
function startResume(items: { p: Pane; cmd: string }[]) {
  for (const i of items) i.p.pendingResume = i.cmd;
  // the visible tab first, the others one after another (six agents started at once froze the window for 12 s)
  const vis = new Set(tabs[activeTab] ? leaves(tabs[activeTab].root).map(l => l.id) : []);
  for (const i of items) if (vis.has(i.p.id)) { if (i.p.spawned) void runResume(i.p); else void spawnPane(i.p); }
  void drainResume(items.filter(i => !vis.has(i.p.id)).map(i => i.p));
}
// ---------- conversations answered with "Later" ----------
const LATER_KEY = 'miniterm.resume.v1';
type Later = { sid: string; agent: AgentRec };
function loadLater(): Later[] {
  try { const v = JSON.parse(localStorage.getItem(LATER_KEY) || '[]'); return Array.isArray(v) ? v.filter(x => x && x.sid && x.agent?.key) : []; } catch { return []; }
}
function saveLater(v: Later[]) { try { if (v.length) localStorage.setItem(LATER_KEY, JSON.stringify(v)); else localStorage.removeItem(LATER_KEY); } catch { /* ignore */ } }
let laterReady = false; // only once every tab is restored: before that a missing pane means nothing
const $later = document.createElement('div'); $later.className = 'resumechip'; $later.hidden = true; document.body.append($later);
const $laterGo = document.createElement('button'); $laterGo.className = 'btn';
const $laterDrop = document.createElement('button'); $laterDrop.className = 'ib sm'; $laterDrop.innerHTML = ic('x', 12);
$later.append($laterGo, $laterDrop);
const paneBySid = (sid: string) => [...panes.values()].find(p => p.sid === sid);
function drawLater() {
  if (!laterReady) return;
  const all = loadLater();
  // a closed pane, or one where an agent is running again, needs no offer any more
  const left = all.filter(x => { const p = paneBySid(x.sid); return !!p && !p.agent; });
  if (left.length !== all.length) saveLater(left);
  $later.hidden = !left.length;
  if (!left.length) return;
  $laterGo.textContent = t('Вернуть разговоры ({n})', { n: left.length });
  $laterGo.title = left.map(x => `${basename(x.agent.cwd) || x.agent.cwd}: ${x.agent.cmd}`).join('\n');
  $laterDrop.title = t('Убрать это напоминание');
}
$laterGo.onclick = () => {
  const items: { p: Pane; cmd: string }[] = [];
  const seen = new Set<string>();
  for (const x of loadLater()) {
    const p = paneBySid(x.sid);
    // never type into a pane where something else is running: it stays in the list
    if (!p || p.agent || (p.spawned && !atShellPrompt(p.term))) continue;
    const k = x.agent.key + '|' + x.agent.cwd.toLowerCase();
    p.agent = x.agent;
    items.push({ p, cmd: resumeCommand(x.agent, seen.has(k)) });
    seen.add(k);
  }
  startResume(items);
  drawLater(); save();
};
$laterDrop.onclick = async () => {
  if (!await confirmDialog(t('Убрать это напоминание?'), t('Список разговоров для возврата будет удалён. Сами разговоры у агентов останутся.'), t('Убрать'))) return;
  saveLater([]); drawLater();
};

async function drainResume(list: Pane[]) {
  for (const p of list) {
    if (!panes.has(p.id) || !p.pendingResume) continue;
    if (p.spawned) { void runResume(p); continue; }   // already opened (the user switched to that tab): it resumes by itself
    const t0 = Date.now();
    await spawnPane(p);
    // the next one starts when this agent has drawn its screen and settled (or after 12 s)
    while (Date.now() - t0 < 12_000 && panes.has(p.id)) {
      await new Promise(r => setTimeout(r, 250));
      if (p.resumedAt && p.resumedAt >= t0 && !p.boot) break;
    }
    await new Promise(r => setTimeout(r, 300));
  }
}

// ---------- export / import of the settings ----------
const $xsMsg = document.getElementById('xsMsg')!;
const $xsFile = document.getElementById('xsFile') as HTMLInputElement;
const xsSay = (s: string, err = false) => { $xsMsg.textContent = s; $xsMsg.style.color = err ? 'var(--danger)' : ''; };
const saveSettingsFile = (name: string) => invoke<string>('write_downloads', { name, text: exportSettings() });
document.getElementById('xsExport')!.onclick = async () => {
  try { xsSay(t('Настройки сохранены: {path}', { path: await saveSettingsFile('miniterm-settings.json') })); }
  catch (e) { xsSay(tErr(e), true); }
};
document.getElementById('xsImport')!.onclick = () => $xsFile.click();
$xsFile.onchange = async () => {
  const f = $xsFile.files?.[0]; $xsFile.value = '';
  if (!f) return;
  try {
    const text = await f.text();
    const title = t('Импорт настроек');
    if (!importSettings(text)) { // said in a window: a line in the card went unnoticed
      const why = /"miniterm"\s*:\s*"tabs"/.test(text) ? t('Это список вкладок. Его загружает кнопка «Импорт…» в блоке «Список вкладок».') : t('Это не файл настроек MiniTerm');
      xsSay(why, true); void confirmDialog(title, why, 'OK', false, true); return;
    }
    const backup = await saveSettingsFile('miniterm-settings-before-import.json'); // the way back (the import only waits for the next start)
    const done = t('Настройки из файла {file} приняты, но ещё не применены. Закройте MiniTerm и запустите снова. Прежние настройки сохранены: {path}', { file: f.name, path: backup });
    xsSay(done); void confirmDialog(title, done, 'OK', false, true);
  } catch (e) { xsSay(tErr(e), true); }
};

// ---------- export / import of the tab list (to move between two copies of the exe) ----------
const $xtMsg = document.getElementById('xtMsg')!;
const $xtFile = document.getElementById('xtFile') as HTMLInputElement;
const xtSay = (s: string, err = false) => { $xtMsg.textContent = s; $xtMsg.style.color = err ? 'var(--danger)' : ''; };
document.getElementById('xtExport')!.onclick = async () => {
  try {
    const withAgents = (document.getElementById('xtAgents') as HTMLInputElement).checked;
    const st = snapshot();
    const strip = (n: SNode): SNode => n.t === 'leaf'
      ? { t: 'leaf', cwd: n.agent?.cwd || n.cwd, ...(n.shell ? { shell: n.shell } : {}), ...(withAgents && n.agent ? { agent: n.agent } : {}) } // no sid: the screen history stays with the source copy
      : { ...n, a: strip(n.a), b: strip(n.b) };
    st.tabs = st.tabs.map(tb => ({ ...tb, root: strip(tb.root) }));
    const text = JSON.stringify({ miniterm: 'tabs', v: 1, withAgents, state: st }, null, 2);
    const path = await invoke<string>('write_downloads', { name: 'miniterm-tabs.json', text });
    xtSay(t('Сохранено ({n}): {path}', { n: st.tabs.length, path }));
  } catch (e) { xtSay(tErr(e), true); }
};
document.getElementById('xtImport')!.onclick = () => $xtFile.click();
$xtFile.onchange = async () => {
  const f = $xtFile.files?.[0]; $xtFile.value = '';
  if (!f) return;
  try {
    const j = JSON.parse((await f.text()).replace(/^﻿/, '')) as { miniterm?: string; state?: SState };
    if (j.miniterm !== 'tabs' || !Array.isArray(j.state?.tabs)) { xtSay(t('Это не файл списка вкладок MiniTerm'), true); return; }
    const added: Tab[] = [];
    for (const tb of j.state!.tabs) {
      const ids: number[] = [];
      const root = await restoreNode(tb.root, ids);
      const nt: Tab = { root, active: ids[Math.min(tb.active, ids.length - 1)] ?? ids[0], name: cleanName(tb.name) };
      tabs.push(nt); added.push(nt);
    }
    render(true); save();
    xtSay(t('Добавлено вкладок: {n}', { n: added.length }));
    void offerResume(added);
  } catch (e) { xtSay(tErr(e), true); }
};

applyLayout();
if (ui.tools) selectTool(ui.tool);
mark('module');
(async () => {
  const st = loadState();
  try { savedScreens = JSON.parse(await invoke<string>('store_read', { name: 'screens.json' }) || '{}'); } catch { savedScreens = {}; }
  mark('screens');
  if (st) {
    for (const t of st.tabs) {
      const ids: number[] = [];
      const root = await restoreNode(t.root, ids);
      tabs.push({ root, active: ids[Math.min(t.active, ids.length - 1)] ?? ids[0], name: cleanName(t.name) });
    }
    mark('panes');
    activeTab = Math.min(st.activeTab, tabs.length - 1);
    render();
    mark('render');
    window.setTimeout(startPlugins, 100);
    laterReady = true; drawLater();
    void offerResume();
  } else {
    await newTab('');
    window.setTimeout(startPlugins, 100);
  }
})();

initKeyNav(() => { const tb = tabs[activeTab]; if (tb) panes.get(tb.active)?.term.focus(); });
