// "Agent waits for an answer" detection + its settings (the Agents section of the settings dialog).
// Pure logic and DOM building live here; main.ts feeds it the panes and shows the result (tab dot, taskbar flash, title counter).
import { t } from './i18n';

export type AgentCfg = { watch: boolean; silence: number; patterns: string };
export type CustomAgent = { key: string; bin: string; flag: string };
export type WatchCfg = {
  agents: Record<string, AgentCfg>;
  custom: CustomAgent[];
  flash: boolean; sound: boolean; title: boolean;
  remindMin: number;     // repeat the alert after this many minutes of an unanswered question (0 = never)
  quiet: boolean;        // also alert for plain silence, not only for a recognised question
  silence: number;       // default seconds of silence that count as "maybe waiting"
  journal: boolean;      // keep the last screen lines of every wait (to tune the patterns)
};

/** Question forms looked for in the last lines of a quiet agent's screen (regex sources, case-insensitive, one per line). */
export const DEFAULT_PATTERNS = [
  String.raw`[\[(]\s*y\s*/\s*n\s*(/\s*a\s*)?[\])]`,
  String.raw`\by\s*/\s*n\s*/\s*a\b`,
  String.raw`[\[(]\s*yes\s*/\s*no(\s*/\s*always)?\s*[\])]`,
  String.raw`do you want to (proceed|continue|allow|make this edit)`,
  String.raw`\ballow (once|always)\b`,
  String.raw`press enter to continue`,
  String.raw`waiting for your approval`,
  String.raw`answer y or n`,
  String.raw`\[y\]es\s+\[n\]o`,
  String.raw`^\W*\?\s*y\s*/\s*n\s*$`,
].join('\n');

const KEY = 'miniterm.watch.v1';
const DEFAULTS: WatchCfg = { agents: { mlai: { watch: true, silence: 0, patterns: '' } }, custom: [], flash: true, sound: false, title: true, remindMin: 5, quiet: false, silence: 20, journal: false };

function sane(c: Partial<WatchCfg>): WatchCfg {
  const d: WatchCfg = { ...DEFAULTS, agents: { ...DEFAULTS.agents } };
  if (c.agents && typeof c.agents === 'object') {
    d.agents = {};
    for (const [k, v] of Object.entries(c.agents)) if (v && typeof v === 'object') d.agents[k] = { watch: !!v.watch, silence: Math.max(0, Math.min(3600, Number(v.silence) || 0)), patterns: typeof v.patterns === 'string' ? v.patterns.slice(0, 4000) : '' };
  }
  if (Array.isArray(c.custom)) d.custom = c.custom.filter(x => x && /^[a-z0-9._-]{1,40}$/i.test(String(x.key)) && /^[a-z0-9._-]{1,60}$/i.test(String(x.bin))).slice(0, 30).map(x => ({ key: String(x.key).toLowerCase(), bin: String(x.bin).toLowerCase(), flag: String(x.flag ?? '').slice(0, 40) }));
  for (const k of ['flash', 'sound', 'title', 'quiet', 'journal'] as const) if (typeof c[k] === 'boolean') d[k] = c[k]!;
  if (Number.isFinite(c.remindMin)) d.remindMin = Math.max(0, Math.min(120, Number(c.remindMin)));
  if (Number.isFinite(c.silence)) d.silence = Math.max(3, Math.min(3600, Number(c.silence)));
  return d;
}

export let cfg: WatchCfg = (() => { try { return sane(JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { return sane({}); } })();
export function saveCfg() { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch { /* ignore */ } rebuild(); }

// ---------- matching ----------
let cache = new Map<string, RegExp[]>();
function rebuild() { cache = new Map(); }
function compile(src: string): RegExp[] {
  const out: RegExp[] = [];
  for (const line of src.split('\n')) {
    const s = line.trim(); if (!s) continue;
    try { out.push(new RegExp(s, 'i')); } catch { /* a broken line is ignored, the rest still works */ }
  }
  return out;
}
export function patternsFor(key: string): RegExp[] {
  const own = cfg.agents[key]?.patterns?.trim();
  const src = own || DEFAULT_PATTERNS;
  let r = cache.get(src);
  if (!r) { r = compile(src); cache.set(src, r); }
  return r;
}
/** The first line (of the tail of a screen) that looks like a question to the user, or ''. */
export function findQuestion(key: string, lines: string[]): string {
  const res = patternsFor(key);
  for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i];
    if (l.length > 400) continue;
    if (res.some(r => r.test(l))) return l.trim().slice(0, 200);
  }
  return '';
}
export const watchOn = (key: string) => !!cfg.agents[key]?.watch;
export const silenceMs = (key: string) => (cfg.agents[key]?.silence || cfg.silence) * 1000;

// ---------- alerts ----------
let actx: AudioContext | null = null;
export function beep() {
  try {
    actx ??= new AudioContext();
    const now = actx.currentTime;
    for (const [i, f] of [880, 660].entries()) {
      const o = actx.createOscillator(), g = actx.createGain();
      o.frequency.value = f; o.connect(g); g.connect(actx.destination);
      g.gain.setValueAtTime(0.0001, now + i * 0.18); g.gain.exponentialRampToValueAtTime(0.15, now + i * 0.18 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.18 + 0.15);
      o.start(now + i * 0.18); o.stop(now + i * 0.18 + 0.16);
    }
  } catch { /* no audio */ }
}

// ---------- journal of waits (ring of 50, for tuning the patterns) ----------
export type WaitRec = { at: string; agent: string; state: string; lines: string[] };
const journal: WaitRec[] = [];
export function journalAdd(agent: string, state: string, lines: string[], write: (json: string) => void) {
  if (!cfg.journal) return;
  journal.push({ at: new Date().toISOString(), agent, state, lines: lines.slice(-15) });
  while (journal.length > 50) journal.shift();
  write(JSON.stringify(journal, null, 1));
}

// ---------- settings UI ----------
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
function check(label: string, on: boolean, set: (v: boolean) => void, title = ''): HTMLElement {
  const l = el('label', 'icb'); if (title) l.title = title;
  const i = el('input'); i.type = 'checkbox'; i.checked = on; i.onchange = () => { set(i.checked); saveCfg(); };
  l.append(i, el('span', '', label));
  return l;
}
function num(label: string, v: number, min: number, max: number, set: (n: number) => void, title = ''): HTMLElement {
  const l = el('label', 'row2'); if (title) l.title = title;
  const i = el('input', 'field mono'); i.type = 'number'; i.min = String(min); i.max = String(max); i.value = String(v); i.style.width = '84px';
  i.onchange = () => { const n = Math.max(min, Math.min(max, Math.round(Number(i.value) || 0))); i.value = String(n); set(n); saveCfg(); };
  l.append(el('span', 'dimtxt', label), i);
  return l;
}

/** Fills the "Agents" settings section. `known` = names of the built-in agents (they cannot be removed). */
export function mountAgentSettings(host: HTMLElement, known: string[], onChange: () => void, diag?: () => DiagRow[]) {
  host.replaceChildren();
  const intro = el('div', 'dimtxt', t('Когда агент молчит и на экране вопрос вида y/n, вкладка получает метку, окно мигает на панели задач. Включите уведомления для тех агентов, от которых их ждёте.'));
  host.append(intro);

  const hd = (s: string) => { const d = el('div', 'lbl2', s); d.style.marginTop = '10px'; return d; };
  host.append(hd(t('Как сообщать')));
  host.append(
    check(t('Мигать кнопкой на панели задач'), cfg.flash, v => { cfg.flash = v; }),
    check(t('Звуковой сигнал'), cfg.sound, v => { cfg.sound = v; }),
    check(t('Счётчик ожидающих в заголовке окна'), cfg.title, v => { cfg.title = v; }),
    check(t('Сообщать и о простой тишине (без вопроса на экране)'), cfg.quiet, v => { cfg.quiet = v; }, t('Агент мог просто долго думать: ложные срабатывания возможны')),
    num(t('Повторить напоминание через, мин (0 = не повторять)'), cfg.remindMin, 0, 120, n => { cfg.remindMin = n; }),
    num(t('Тишина, после которой агент считается ждущим, с'), cfg.silence, 3, 3600, n => { cfg.silence = n; }),
  );

  host.append(hd(t('Агенты')));
  const names = [...known, ...cfg.custom.map(c => c.key).filter(k => !known.includes(k))];
  for (const key of names) {
    const a = (cfg.agents[key] ??= { watch: false, silence: 0, patterns: '' });
    const box = el('details', 'agrow');
    const sum = el('summary');
    const cb = el('input'); cb.type = 'checkbox'; cb.checked = a.watch; cb.title = t('Уведомлять, когда этот агент ждёт ответа');
    cb.onclick = ev => ev.stopPropagation();
    cb.onchange = () => { a.watch = cb.checked; saveCfg(); onChange(); };
    const nm = el('b', '', key); nm.style.margin = '0 8px';
    sum.append(cb, nm);
    const cu = cfg.custom.find(c => c.key === key);
    if (cu) sum.append(el('span', 'dimtxt', `(${cu.bin}${cu.flag ? ' · ' + cu.flag : ''})`));
    box.append(sum);
    const body = el('div'); body.style.padding = '6px 0 6px 22px';
    body.append(num(t('Тишина для этого агента, с (0 = общая)'), a.silence, 0, 3600, n => { a.silence = n; }));
    body.append(el('div', 'dimtxt', t('Шаблоны вопроса: по одному регулярному выражению в строке. Пусто = стандартные.')));
    const ta = el('textarea', 'field mono'); ta.rows = 5; ta.spellcheck = false; ta.style.width = '100%'; ta.placeholder = DEFAULT_PATTERNS; ta.value = a.patterns;
    ta.onchange = () => { a.patterns = ta.value; saveCfg(); };
    body.append(ta);
    const row = el('div', 'row2');
    const reset = el('button', 'btn', t('Вернуть стандартные')); reset.onclick = () => { a.patterns = ''; ta.value = ''; saveCfg(); };
    row.append(reset);
    if (cu) {
      const del = el('button', 'btn', t('Удалить агента')); del.onclick = () => { cfg.custom = cfg.custom.filter(c => c.key !== key); delete cfg.agents[key]; saveCfg(); onChange(); mountAgentSettings(host, known, onChange); };
      row.append(del);
    }
    body.append(row);
    box.append(body);
    host.append(box);
  }

  host.append(hd(t('Свой агент')));
  host.append(el('div', 'dimtxt', t('Программа, которую MiniTerm пока не узнаёт (например kilo): имя команды и, по желанию, флаг, с которым она возвращается к беседе.')));
  const r = el('div', 'row2');
  const bin = el('input', 'field mono'); bin.placeholder = 'kilo'; bin.style.width = '120px'; bin.spellcheck = false;
  const flag = el('input', 'field mono'); flag.placeholder = '--continue'; flag.style.width = '120px'; flag.spellcheck = false;
  const add = el('button', 'btn', t('Добавить'));
  const msg = el('span', 'dimtxt');
  add.onclick = () => {
    const b = bin.value.trim().toLowerCase().replace(/(\.exe|\.cmd)$/, '');
    if (!/^[a-z0-9._-]{1,60}$/.test(b)) { msg.textContent = t('Имя команды: латиница, цифры, точка, дефис, подчёркивание.'); return; }
    if (names.includes(b) || known.includes(b)) { msg.textContent = t('Такой агент уже есть.'); return; }
    cfg.custom.push({ key: b, bin: b, flag: flag.value.trim() });
    cfg.agents[b] = { watch: true, silence: 0, patterns: '' };
    saveCfg(); onChange(); mountAgentSettings(host, known, onChange);
  };
  r.append(bin, flag, add, msg);
  host.append(r);

  host.append(hd(t('Журнал ожиданий')));
  host.append(
    check(t('Записывать последние строки экрана, когда агент ждёт'), cfg.journal, v => { cfg.journal = v; }, t('Файл waits.json в папке данных, до 50 записей. В нём может оказаться что угодно с экрана: просмотрите перед отправкой.')),
    el('div', 'dimtxt', t('Нужен, чтобы подобрать шаблоны к вашим агентам. Файл waits.json лежит в папке данных, никуда не отправляется.')),
  );
  if (diag) mountDiag(host, diag, onChange);
}


// ======================================================================================================
// TEMPORARY DIAGNOSTICS (added 2026-12-22) — remove together with `diagRows()` in main.ts and the `diag` argument above
// once the agent prompts of the owner's real agents (mlai, kilo, …) are known to be recognised.
// It only READS what the watcher already sees; it changes nothing except the pattern text the owner adds on purpose.
// ======================================================================================================
export type DiagRow = {
  label: string; key: string; watched: boolean; reason: string; matched: string; wst: string; quietSec: number; tail: string[];
};

/** A regex line for a screen line: escaped, digits and runs of spaces generalised (timers, counters), anchored on the text itself. */
function patternOfLine(line: string): string {
  const esc = line.trim().replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&');
  return esc.replace(/\d+/g, '\\d+').replace(/ +/g, '\\s+');
}
function addPatternFromLine(key: string, line: string) {
  const a = (cfg.agents[key] ??= { watch: false, silence: 0, patterns: '' });
  // an empty field means "the standard patterns": keep them when the first own line is added
  const base = a.patterns.trim() || DEFAULT_PATTERNS;
  a.patterns = base + '\n' + patternOfLine(line);
  saveCfg();
}

function mountDiag(host: HTMLElement, rows: () => DiagRow[], onChange: () => void) {
  const hd = el('div', 'lbl2', t('Диагностика (временная)')); hd.style.marginTop = '14px'; host.append(hd);
  host.append(el('div', 'dimtxt', t('Что приложение видит в каждой панели прямо сейчас и почему оно сообщает или не сообщает об ожидании. Нажмите «+ шаблон» у строки с вопросом агента, чтобы добавить её в шаблоны этого агента. Раздел временный.')));
  const box = el('div'); box.style.cssText = 'display:flex;flex-direction:column;gap:8px;margin-top:6px';
  host.append(box);
  const draw = (force = false) => {
    if (!host.isConnected) { window.clearInterval(timer); return; }
    // do not rebuild under the mouse: a click on «+ шаблон» would be lost
    if (!force && box.matches(':hover')) return;
    box.replaceChildren();
    const list = rows();
    if (!list.length) { box.append(el('div', 'dimtxt', t('Нет открытых панелей'))); return; }
    for (const r of list) {
      const card = el('div', 'card'); card.style.cssText = 'flex-direction:column;align-items:stretch;gap:4px';
      const top = el('div', 'row2');
      top.append(el('b', '', r.label), el('span', 'dimtxt', r.key ? `· ${r.key}` : `· ${t('не агент')}`), el('span', 'dimtxt', `· ${r.wst || '—'} · ${t('тишина')} ${r.quietSec} ${t('с')}`));
      const why = el('div', '', r.reason); why.style.cssText = 'font-weight:600;color:' + (r.matched ? 'var(--accent)' : 'var(--text-secondary)');
      card.append(top, why);
      if (r.matched) card.append(el('div', 'dimtxt', t('Сработавшая строка') + ': ' + r.matched));
      const pre = el('div', 'mono'); pre.style.cssText = 'font-size:12px;line-height:1.5;white-space:pre-wrap;word-break:break-all';
      if (!r.tail.length) pre.append(el('div', 'dimtxt', t('Экран пуст')));
      for (const l of r.tail) {
        const line = el('div'); line.style.cssText = 'display:flex;gap:6px;align-items:baseline';
        const tx = el('span', '', l); tx.style.flex = '1';
        line.append(tx);
        if (r.key) {
          const b = el('button', 'btn', t('+ шаблон')); b.style.cssText = 'padding:0 6px;font-size:11px';
          b.title = t('Считать такую строку вопросом агента «{k}»', { k: r.key });
          b.onclick = () => { addPatternFromLine(r.key, l); onChange(); b.textContent = '✓'; b.disabled = true; window.setTimeout(() => draw(true), 400); };
          line.append(b);
        }
        pre.append(line);
      }
      card.append(pre);
      box.append(card);
    }
  };
  const timer = window.setInterval(() => draw(), 1000);
  draw();
}
