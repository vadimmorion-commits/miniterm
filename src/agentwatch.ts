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
  claudeSeeded: boolean; // the one-time "watch claude" switch-on was applied; after that the user's own choice stays
  enabled: boolean;      // master switch: off = no dots on tabs, no alerts, and the 1 s watcher does no work at all
  soundAsk: string; soundQuiet: string; volume: number;   // sound ids from SOUNDS, volume 0..100
  tickOn: boolean; tickPos: 'top' | 'bottom'; tickSpeed: number; tickSecs: number; tickAsk: boolean; tickQuiet: boolean; // running line: speed px/s, show for N s (0 = while waiting)
};

/** Question forms looked for in the last lines of a quiet agent's screen (regex sources, case-insensitive, one per line). */
export const DEFAULT_PATTERNS = [
  String.raw`[\[(]\s*y\s*/\s*n\s*(/\s*a\s*)?[\])]`,
  String.raw`\by\s*/\s*n\s*/\s*a\b`,
  String.raw`[\[(]\s*yes\s*/\s*no(\s*/\s*always)?\s*[\])]`,
  String.raw`do you want to (proceed|continue|allow|make this edit|create|overwrite)`,
  String.raw`would you like to proceed`,
  String.raw`do you want to use this api key`,
  String.raw`created or one you trust\?`,
  String.raw`what do you want to do\?`,
  String.raw`enter to confirm\b.*\besc to (cancel|reject|exit)`,
  String.raw`enter to select\b.*\besc to cancel`,
  String.raw`\ballow (once|always)\b`,
  String.raw`press enter to continue`,
  String.raw`waiting for your approval`,
  String.raw`answer y or n`,
  String.raw`\[y\]es\s+\[n\]o`,
  String.raw`^\W*\?\s*y\s*/\s*n\s*$`,
].join('\n');

const KEY = 'miniterm.watch.v1';
const DEFAULTS: WatchCfg = { claudeSeeded: true, agents: { mlai: { watch: true, silence: 0, patterns: '' } }, custom: [], flash: true, sound: false, title: true, remindMin: 5, quiet: false, silence: 20, journal: false, enabled: true, soundAsk: 'chime', soundQuiet: 'soft', volume: 60, tickOn: false, tickPos: 'bottom', tickSpeed: 80, tickSecs: 0, tickAsk: true, tickQuiet: true };

function sane(c: Partial<WatchCfg>): WatchCfg {
  const d: WatchCfg = { ...DEFAULTS, agents: { ...DEFAULTS.agents } };
  if (c.agents && typeof c.agents === 'object') {
    d.agents = {};
    for (const [k, v] of Object.entries(c.agents)) if (v && typeof v === 'object') d.agents[k] = { watch: !!v.watch, silence: Math.max(0, Math.min(3600, Number(v.silence) || 0)), patterns: typeof v.patterns === 'string' ? v.patterns.slice(0, 4000) : '' };
  }
  // claude is watched by default, also for settings saved before that (once)
  if (c.claudeSeeded !== true) d.agents.claude = { silence: d.agents.claude?.silence ?? 0, patterns: d.agents.claude?.patterns ?? '', watch: true };
  if (Array.isArray(c.custom)) d.custom = c.custom.filter(x => x && /^[a-z0-9._-]{1,40}$/i.test(String(x.key)) && /^[a-z0-9._-]{1,60}$/i.test(String(x.bin))).slice(0, 30).map(x => ({ key: String(x.key).toLowerCase(), bin: String(x.bin).toLowerCase(), flag: String(x.flag ?? '').slice(0, 40) }));
  for (const k of ['flash', 'sound', 'title', 'quiet', 'journal', 'enabled', 'tickOn', 'tickAsk', 'tickQuiet'] as const) if (typeof c[k] === 'boolean') d[k] = c[k]!;
  if (Number.isFinite(c.remindMin)) d.remindMin = Math.max(0, Math.min(120, Number(c.remindMin)));
  if (Number.isFinite(c.silence)) d.silence = Math.max(3, Math.min(3600, Number(c.silence)));
  if (typeof c.soundAsk === 'string' && c.soundAsk in SOUNDS) d.soundAsk = c.soundAsk;
  if (typeof c.soundQuiet === 'string' && c.soundQuiet in SOUNDS) d.soundQuiet = c.soundQuiet;
  if (Number.isFinite(c.volume)) d.volume = Math.max(0, Math.min(100, Number(c.volume)));
  if (c.tickPos === 'top' || c.tickPos === 'bottom') d.tickPos = c.tickPos;
  if (Number.isFinite(c.tickSpeed)) d.tickSpeed = Math.max(20, Math.min(400, Number(c.tickSpeed)));
  if (Number.isFinite(c.tickSecs)) d.tickSecs = Math.max(0, Math.min(600, Number(c.tickSecs)));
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
/** The line a working agent keeps at the bottom of its screen (claude, codex, opencode: "esc to interrupt"; mlai: "esc to stop" and the input hint "Enter queues for after this turn"; gemini: "(esc to cancel, 12s)"). */
// only the form of a status line counts (start of line, after "·" "(" a spinner or a timer): an answer that merely quotes «esc to stop» is not work
const WORKING_RE = /(?:^\s*|[·•(⬝■▣]\s*|\d[smh]\s+)esc(?:ape)?\s+(?:to\s+)?(?:interrupt|stop)\b|^[\s│┃]*[›>❯]\s*enter queues for after this turn|\(esc to cancel,\s*\d/i;
export const showsWorking = (lines: string[]) => lines.some(l => WORKING_RE.test(l));
/** Running timers of claude ("32m 21s · ↓ 272.9k tokens": its spinner and the rows of background agents). A timer that advances is work even when no word on the screen changes. */
const CLOCK_RE = /(?:\d+h\s*)?(?:\d+m\s*)?\d+s(?=\s+·\s+[↓↑])/g;
export const runningClocks = (lines: string[]) => lines.flatMap(l => l.match(CLOCK_RE) ?? []).join('|');
export const watchOn = (key: string) => !!cfg.agents[key]?.watch;
export const silenceMs = (key: string) => (cfg.agents[key]?.silence || cfg.silence) * 1000;

// ---------- alerts ----------
let actx: AudioContext | null = null;
type Note = [freq: number, at: number, dur: number, wave?: OscillatorType];
/** Short notification sounds, synthesised (no files): [frequency Hz, start s, length s, wave]. */
export const SOUNDS: Record<string, { name: string; notes: Note[] }> = {
  none: { name: 'Без звука', notes: [] },
  chime: { name: 'Колокольчик', notes: [[988, 0, 0.5, 'sine'], [1319, 0.12, 0.6, 'sine']] },
  ding: { name: 'Динь', notes: [[1175, 0, 0.45, 'sine']] },
  double: { name: 'Двойной', notes: [[880, 0, 0.15, 'triangle'], [880, 0.22, 0.15, 'triangle']] },
  rise: { name: 'Вверх', notes: [[523, 0, 0.14, 'triangle'], [659, 0.14, 0.14, 'triangle'], [784, 0.28, 0.3, 'triangle']] },
  fall: { name: 'Вниз', notes: [[784, 0, 0.14, 'triangle'], [659, 0.14, 0.14, 'triangle'], [523, 0.28, 0.3, 'triangle']] },
  pluck: { name: 'Щипок', notes: [[330, 0, 0.25, 'sawtooth'], [494, 0.08, 0.2, 'sawtooth']] },
  soft: { name: 'Мягкий', notes: [[440, 0, 0.35, 'sine'], [554, 0.18, 0.4, 'sine']] },
  blip: { name: 'Блип', notes: [[1500, 0, 0.06, 'square'], [1800, 0.08, 0.06, 'square']] },
  alarm: { name: 'Тревога', notes: [[880, 0, 0.18, 'square'], [660, 0.2, 0.18, 'square'], [880, 0.4, 0.18, 'square'], [660, 0.6, 0.18, 'square']] },
};
export function playSound(id: string, volume = cfg.volume) {
  const def = SOUNDS[id]; if (!def || !def.notes.length || volume <= 0) return;
  try {
    actx ??= new AudioContext();
    if (actx.state === 'suspended') void actx.resume();
    const now = actx.currentTime, peak = 0.25 * (volume / 100) ** 2 + 0.0002;
    for (const [f, at, dur, wave] of def.notes) {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = wave ?? 'sine'; o.frequency.value = f; o.connect(g); g.connect(actx.destination);
      g.gain.setValueAtTime(0.0001, now + at); g.gain.exponentialRampToValueAtTime(peak, now + at + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, now + at + dur);
      o.start(now + at); o.stop(now + at + dur + 0.02);
    }
  } catch { /* no audio */ }
}
/** The alert sound for a state (the old two-tone beep is now the "double" entry of the library). */
export const beep = (state: 'ask' | 'quiet' = 'ask') => playSound(state === 'ask' ? cfg.soundAsk : cfg.soundQuiet);

// ---------- running line ----------
let tickEl: HTMLDivElement | null = null, tickText = '', tickHideAt = 0;
function tickerRemove() { tickEl?.remove(); tickEl = null; tickText = ''; }
/** Shows `text` as a running line (empty = hide). `fresh` = something new happened: restarts the show-for-N-seconds timer. */
export function ticker(text: string, fresh = false) {
  if (!cfg.enabled || !cfg.tickOn || !text) { tickerRemove(); return; }
  if (fresh) tickHideAt = cfg.tickSecs > 0 ? Date.now() + cfg.tickSecs * 1000 : 0;
  if (tickHideAt && Date.now() > tickHideAt) { tickerRemove(); return; }
  if (!tickEl) { tickEl = el('div', 'agticker'); tickEl.append(el('span')); document.body.append(tickEl); tickText = ''; }
  tickEl.dataset.pos = cfg.tickPos;
  if (text !== tickText) {
    tickText = text;
    const sp = tickEl.firstElementChild as HTMLElement;
    sp.textContent = text;
    // from the right edge to beyond the left one at a constant speed
    const dist = tickEl.clientWidth + sp.offsetWidth;
    sp.style.animation = 'none'; void sp.offsetWidth;
    sp.style.animation = `agtick ${Math.max(4, dist / cfg.tickSpeed)}s linear infinite`;
  }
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

function sel(label: string, v: string, opts: [string, string][], set: (v: string) => void): HTMLElement {
  const l = el('label', 'row2');
  const s = el('select', 'field'); s.style.width = '170px';
  for (const [k, n] of opts) { const o = el('option', '', n); o.value = k; s.append(o); }
  s.value = v; s.onchange = () => { set(s.value); saveCfg(); };
  l.append(el('span', 'dimtxt', label), s);
  return l;
}
function soundRow(label: string, get: () => string, set: (v: string) => void): HTMLElement {
  const l = el('label', 'row2');
  const s = el('select', 'field'); s.style.width = '170px';
  for (const [k, d] of Object.entries(SOUNDS)) { const o = el('option', '', t(d.name)); o.value = k; s.append(o); }
  s.value = get();
  const play = el('button', 'btn', '▶'); play.title = t('Прослушать'); play.type = 'button';
  play.onclick = ev => { ev.preventDefault(); playSound(s.value); };
  s.onchange = () => { set(s.value); saveCfg(); playSound(s.value); };
  const right = el('span'); right.style.cssText = 'display:flex;gap:6px;align-items:center'; right.append(s, play);
  l.append(el('span', 'dimtxt', label), right);
  return l;
}

/** Fills the "Agents" settings section. `known` = names of the built-in agents (they cannot be removed). */
export function mountAgentSettings(host: HTMLElement, known: string[], onChange: () => void, diag?: () => DiagRow[]) {
  host.replaceChildren();
  const intro = el('div', 'dimtxt', t('Когда агент молчит и на экране вопрос вида y/n, вкладка получает метку, окно мигает на панели задач. Включите уведомления для тех агентов, от которых их ждёте.'));
  host.append(intro);

  const hd = (s: string) => { const d = el('div', 'lbl2', s); d.style.marginTop = '10px'; return d; };
  host.append(
    check(t('Показывать состояние агентов (точки на вкладках и оповещения)'), cfg.enabled, v => { cfg.enabled = v; onChange(); mountAgentSettings(host, known, onChange, diag); },
      t('Выключено: точек нет, оповещений нет, фоновая проверка панелей не работает и ничего не расходует')),
  );
  if (!cfg.enabled) return;
  host.append(hd(t('Как сообщать')));
  host.append(
    check(t('Мигать кнопкой на панели задач'), cfg.flash, v => { cfg.flash = v; }),
    check(t('Звуковой сигнал'), cfg.sound, v => { cfg.sound = v; }),
    soundRow(t('Звук вопроса'), () => cfg.soundAsk, v => { cfg.soundAsk = v; }),
    soundRow(t('Звук тишины'), () => cfg.soundQuiet, v => { cfg.soundQuiet = v; }),
    num(t('Громкость, %'), cfg.volume, 0, 100, n => { cfg.volume = n; }),
    check(t('Счётчик ожидающих в заголовке окна'), cfg.title, v => { cfg.title = v; }),
    check(t('Сообщать и о простой тишине (без вопроса на экране)'), cfg.quiet, v => { cfg.quiet = v; }, t('Агент мог просто долго думать: ложные срабатывания возможны')),
    num(t('Повторить напоминание через, мин (0 = не повторять)'), cfg.remindMin, 0, 120, n => { cfg.remindMin = n; }),
    num(t('Тишина, после которой агент считается ждущим, с'), cfg.silence, 3, 3600, n => { cfg.silence = n; }),
  );

  host.append(hd(t('Бегущая строка')));
  host.append(el('div', 'dimtxt', t('Тонкая полоса поверх окна с текстом «какой агент что ждёт». Показывается только пока кто-то ждёт, и не для панели, на которую вы смотрите.')));
  host.append(
    check(t('Показывать бегущую строку'), cfg.tickOn, v => { cfg.tickOn = v; if (!v) ticker(''); }),
    check(t('…для вопросов на экране'), cfg.tickAsk, v => { cfg.tickAsk = v; }),
    check(t('…для простой тишины'), cfg.tickQuiet, v => { cfg.tickQuiet = v; }),
    sel(t('Где показывать'), cfg.tickPos, [['bottom', t('Снизу')], ['top', t('Сверху')]], v => { cfg.tickPos = v as 'top' | 'bottom'; }),
    num(t('Скорость, пикселей в секунду'), cfg.tickSpeed, 20, 400, n => { cfg.tickSpeed = n; tickText = ''; }),
    num(t('Показывать, секунд после нового события (0 = пока ждёт)'), cfg.tickSecs, 0, 600, n => { cfg.tickSecs = n; }),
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
    const ta = el('textarea', 'field mono'); ta.rows = 5; ta.spellcheck = false; ta.style.width = '100%'; ta.placeholder = DEFAULT_PATTERNS; ta.value = a.patterns; taOf.set(key, ta);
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
const taOf = new Map<string, HTMLTextAreaElement>();
let undoPat: { key: string; prev: string; line: string } | null = null;
function addPatternFromLine(key: string, line: string) {
  const a = (cfg.agents[key] ??= { watch: false, silence: 0, patterns: '' });
  undoPat = { key, prev: a.patterns, line: line.trim().slice(0, 80) };
  // an empty field means "the standard patterns": keep them when the first own line is added
  const base = a.patterns.trim() || DEFAULT_PATTERNS;
  a.patterns = base + '\n' + patternOfLine(line);
  saveCfg();
  const ta = taOf.get(key); if (ta) ta.value = a.patterns;
}

function mountDiag(host: HTMLElement, rows: () => DiagRow[], onChange: () => void) {
  const hd = el('div', 'lbl2', t('Диагностика (временная)')); hd.style.marginTop = '14px'; host.append(hd);
  host.append(el('div', 'dimtxt', t('Что приложение видит в каждой панели прямо сейчас и почему оно сообщает или не сообщает об ожидании. Нажмите «+ шаблон» у строки с вопросом агента, чтобы добавить её в шаблоны этого агента. Раздел временный.')));
  const undoBar = el('div', 'card'); undoBar.hidden = true;
  const box = el('div'); box.style.cssText = 'display:flex;flex-direction:column;gap:8px;margin-top:6px';
  host.append(undoBar, box);
  const showUndo = () => {
    undoBar.replaceChildren();
    if (!undoPat) { undoBar.hidden = true; return; }
    const u = undoPat; undoBar.hidden = false;
    const b = el('button', 'btn', t('Отменить')); b.type = 'button';
    b.onclick = () => {
      const a = cfg.agents[u.key]; if (a) { a.patterns = u.prev; saveCfg(); const ta = taOf.get(u.key); if (ta) ta.value = a.patterns; onChange(); }
      undoPat = null; showUndo(); draw(true);
    };
    undoBar.append(el('span', '', t('Шаблон добавлен для «{k}»: {l}', { k: u.key, l: u.line })), b);
  };
  const draw = (force = false) => {
    if (!host.isConnected) { window.clearInterval(timer); return; }
    // do not rebuild under the mouse: a click on «+ шаблон» would be lost
    if (!force && box.matches(':hover')) return;
    box.replaceChildren();
    const list = rows().map(r => ({ ...r, tail: r.tail.filter(l => /[\p{L}\p{N}]/u.test(l)) })); // lines of only dashes / box glyphs say nothing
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
          b.onclick = () => { addPatternFromLine(r.key, l); onChange(); showUndo(); b.textContent = '✓'; b.disabled = true; window.setTimeout(() => draw(true), 400); };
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
