import type { PluginApi } from './host';
import { PRESETS, type Preset, type Risk, type Train, type Fmt } from './pv-data';

type H = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs?: Record<string, unknown>, ...kids: (Node | string | null | undefined)[]) => HTMLElementTagNameMap[K];
let h!: H, btn!: PluginApi['ui']['btn'], t!: PluginApi['t'], tErr!: PluginApi['tErr'];

type Code = 'ok' | 'bad' | 'plan' | 'limit' | 'path' | 'net' | 'other';
interface Status { code: Code; http: number; ms: number; at: number }
interface KeyRec { id: string; label: string; hint: string; status?: Status; missing?: boolean; rot?: boolean /* takes part in rotation (default yes) */; nokey?: boolean /* the virtual "no key" entry of a provider that works without one */ }
type Mode = 'fixed' | 'next' | 'first';
/** A configured agent: a command to type in a new tab plus which provider key it gets (one chosen key, or a rotation over the provider's keys). */
interface Agent { id: string; name: string; command: string; provider: string; env: string; mode: Mode; keyId?: string; cwd?: string; last?: string; models?: 'main' | 'rotate'; lastModel?: string; cont?: boolean; type?: string; keyIds?: string[] }
type TKind = 'ok' | 'paid' | 'busy' | 'gone' | 'denied' | 'other';
interface Tested { kind: TKind; http: number; at: number; msg: string }
interface ModelSet {
  at: number; ids: string[]; added?: string[]; removed?: string[]; prevAt?: number;
  manual?: string[];                  // ids added by hand: some APIs do not list models that still answer
  free?: string[];                    // ids the provider itself prices at zero (only some APIs say so)
  tested?: Record<string, Tested>;    // result of a real tiny request per model
  use?: Record<string, 'main' | 'on' | 'low'>; // per key: the main model (start here) and the other models that may be rotated; absent = not used
}
interface Prov {
  id: string; preset: string; name: string; baseUrl: string; header: string; scheme: string; checkPath: string; modelsPath: string;
  fmt: Fmt; env: string; risk: Risk; train: Train; note: string;
  multiOk: boolean;          // the owner accepted the risk of more than one key here
  rotOk?: boolean;           // the owner accepted automatic rotation between keys although the provider is not low-risk
  keyless?: boolean; client?: boolean; pref?: string[]; guard?: string; limits?: string; agentCmd?: string; // from the preset
  keys: KeyRec[]; active: string;
  models: Record<string, ModelSet>; // per key: what that key (tier) may use
}
interface ProbeRes { status: number; ms: number; body: string; error?: string | null }

const STORE = 'providers.json';
const CUSTOM = '__custom';
const ago = (ts: number) => { const d = new Date(ts); const p = (n: number) => String(n).padStart(2, '0'); return `${p(d.getDate())}.${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`; };
const FREE = /(:free$|-free$|^free\/)/i;

function fromPreset(p: Preset): Prov {
  return { id: p.id, preset: p.id, name: p.name, baseUrl: p.baseUrl, header: p.header, scheme: p.scheme, checkPath: p.checkPath, modelsPath: p.modelsPath,
    fmt: p.fmt, env: p.env, risk: p.risk, train: p.train, note: p.note, multiOk: false, keys: p.keyless ? [noKeyRec(p.id)] : [], active: p.keyless ? p.id + '.nokey' : '', models: {},
    keyless: p.keyless, client: p.client, pref: p.pref, guard: p.guard, limits: p.limits, agentCmd: p.agentCmd };
}
const noKeyRec = (pid: string): KeyRec => ({ id: pid + '.nokey', label: 'без ключа', hint: '—', nokey: true });
/** Safe to call: the provider mixes free and paid models in one list, so only ids that are known free may be tried. */
const safeId = (p: Prov, id: string, free?: string[]) => !p.guard || new RegExp(p.guard).test(id) || !!p.pref?.includes(id) || !!free?.includes(id);

/** What the answer to a harmless request says about the key and the API. */
function classify(fmt: Fmt, r: ProbeRes): Code {
  const s = r.status;
  if (s === 0) return 'net';
  if (s >= 200 && s < 300) return 'ok';
  if (s === 401 || s === 403) return 'bad';
  if (s === 400 && fmt === 'google' && /api key|invalid/i.test(r.body)) return 'bad';
  if (s === 402) return 'plan';
  if (s === 429) return 'limit';
  if (s === 404) return 'path';
  return 'other';
}

function parseModels(fmt: Fmt, body: string): { ids: string[]; free: string[] } {
  const j = JSON.parse(body) as { data?: { id?: unknown; pricing?: { prompt?: unknown; completion?: unknown } }[]; models?: { name?: unknown; supportedGenerationMethods?: string[] }[] };
  const free: string[] = [];
  let ids: string[];
  if (fmt === 'google') ids = (j.models ?? []).filter(m => !m.supportedGenerationMethods || m.supportedGenerationMethods.includes('generateContent')).map(m => String(m.name).replace(/^models\//, ''));
  else ids = (j.data ?? []).map(m => {
    const id = String(m.id);
    // OpenRouter-style: the list carries prices, so "free" is a fact, not a guess from the name
    if (m.pricing && Number(m.pricing.prompt) === 0 && Number(m.pricing.completion) === 0) free.push(id);
    return id;
  });
  return { ids: [...new Set(ids)].sort(), free: [...new Set(free)] };
}

function classifyTest(r: ProbeRes): Tested {
  const s = r.status;
  let msg = '';
  try { const j = JSON.parse(r.body) as { error?: { message?: unknown } | string; detail?: unknown; message?: unknown }; msg = String((typeof j.error === 'object' ? j.error?.message : j.error) ?? j.detail ?? j.message ?? ''); }
  catch { msg = r.body.slice(0, 160); }
  msg = (msg.replace(/\s+/g, ' ').slice(0, 200) || r.error || '').trim();
  const kind: TKind = s >= 200 && s < 300 ? 'ok'
    : s === 402 || (s === 429 && /balance|recharge|credit|quota|insufficient|billing/i.test(msg)) ? 'paid'
    : s === 429 || s === 503 ? 'busy'
    : s === 404 || s === 410 ? 'gone'
    : s === 401 || s === 403 ? 'denied' : 'other';
  return { kind, http: s, at: Date.now(), msg };
}

/** One tiny real request to a model: does this key (plan) really get an answer from it? Costs a few tokens. */
function testRequest(p: Prov, id: string): { path: string; body: string } {
  if (p.fmt === 'google') return { path: `/models/${id}:generateContent`, body: JSON.stringify({ contents: [{ parts: [{ text: 'Say OK' }] }], generationConfig: { maxOutputTokens: 16 } }) };
  return { path: '/chat/completions', body: JSON.stringify({ model: id, messages: [{ role: 'user', content: 'Say OK' }], max_tokens: 16 }) };
}

/** Which provider a name in a file most likely belongs to (by the usual variable names). */
const ALIASES: [string, string[]][] = [['google', ['ai_studio', 'gemini']], ['openrouter', ['openrouter']], ['zai', ['zai', 'zhipu']], ['groq', ['groq']], ['mistral', ['mistral']], ['xai', ['xai', 'grok']], ['nvidia', ['nvidia']], ['cerebras', ['cerebras']], ['sambanova', ['sambanova']], ['huggingface', ['hf_', 'huggingface']], ['cohere', ['cohere']], ['kilo', ['kilo']], ['opencode', ['opencode']], ['routeway', ['routeway']], ['crowllm', ['crowllm']], ['bazaarlink', ['bazaar']], ['blazeapi', ['blazeapi']], ['cloudcode', ['cloudcode']], ['requesty', ['requesty']], ['agnes', ['agnes']], ['zro', ['zro']], ['cline', ['cline']]];
function guessProvider(name: string): string {
  const exact = PRESETS.find(p => p.env.toLowerCase() === name.toLowerCase());
  if (exact) return exact.id;
  const n = name.toLowerCase();
  return ALIASES.find(([, toks]) => toks.some(x => n.includes(x)))?.[0] ?? '';
}

export function mountProviders(root: HTMLElement, api: PluginApi) {
  h = api.ui.h as unknown as H; btn = api.ui.btn; t = api.t; tErr = api.tErr;
  const cfg: { providers: Prov[]; agents: Agent[]; importPath?: string } = { providers: [], agents: [] };
  // Throttled: the first change is written at once, further changes within a second join into ONE trailing write (the file is ~350 KB:
  // a check of 23 keys used to write it 23 times). Compact JSON, no indentation.
  let lastSave = 0, trail = 0;
  const writeNow = () => { lastSave = Date.now(); trail = 0; void api.invoke('store_write', { name: STORE, text: JSON.stringify(cfg) }); };
  const save = () => {
    if (trail) return;
    const wait = lastSave + 1000 - Date.now();
    if (wait <= 0) writeNow(); else trail = window.setTimeout(writeNow, wait);
  };

  const RISK: Record<Risk, string> = { low: '🟢 ' + t('низкий'), mid: '🟡 ' + t('средний'), high: '🔴 ' + t('высокий') };
  const TRAIN: Record<Train, string> = { yes: t('да'), no: t('нет'), '?': t('не известно') };
  const STATUS: Record<Code, string> = {
    ok: '✅ ' + t('ключ работает'), bad: '🔑 ' + t('ключ не принят'), plan: '💳 ' + t('ключ верный, но тариф не включён (нужна оплата)'),
    limit: '⏳ ' + t('лимит запросов (ключ, скорее всего, рабочий)'), path: '🌐 ' + t('адрес или путь не найден: проверьте Base URL'),
    net: '📡 ' + t('нет связи'), other: '❓ ' + t('неожиданный ответ'),
  };

  const log = h('pre', { class: 'ilog' });
  const say = (msg: string, err = false) => { log.className = 'ilog' + (err ? ' err' : ''); log.textContent = tErr(msg); };
  const provTitle = h('h3', { class: 'pv-section-title' }, t('Провайдеры'));
  const top = h('div', { class: 'pv-topbar' });
  const list = h('div', { class: 'pv-list' });
  const agentsBox = h('div', { class: 'pv-section pv-agents' });
  root.classList.add('pv-root');
  root.append(h('div', { class: 'pv-shell' }, top, agentsBox, h('div', { class: 'pv-section' }, h('div', { class: 'pv-section-head' }, provTitle, h('span', { class: 'pv-section-meta' }, t('имя · статус · рабочих X из Y · главная модель'))), list), log));

  const menu = { open: false };
  const cards = new Map<string, HTMLElement>();
  const opened = new Set<string>();
  const draft = new Map<string, { label: string; key: string }>();
  const replacing = new Map<string, string>(); // key id -> the new value being typed
  const view = new Map<string, { q: string; free: boolean; ok: boolean; hide: boolean; sel: boolean }>();
  const busy = new Set<string>();             // key ids being checked

  const url = (p: Prov, path: string) => p.baseUrl.replace(/\/+$/, '') + (path.startsWith('/') ? path : '/' + path);
  const kid = (k: KeyRec) => (k.nokey ? undefined : k.id);
  const call = (p: Prov, k: KeyRec, path: string) =>
    api.invoke<ProbeRes>('key_probe', { req: { url: url(p, path), method: 'GET', key_id: kid(k), header: p.header, scheme: p.scheme } });
  const realKeys = (p: Prov) => p.keys.filter(k => !k.nokey);
  const canAdd = (p: Prov) => realKeys(p).length === 0 || p.risk === 'low' || p.multiOk;

  const input = (value: string, onchange: (v: string) => void, ph = '') => {
    const i = h('input', { class: 'pin', spellcheck: false, value, placeholder: ph });
    i.addEventListener('change', () => onchange(i.value.trim()));
    return i;
  };
  const pick = <T extends string>(value: T, opts: [T, string][], onchange: (v: T) => void) => {
    const sel = h('select', { class: 'pin' }, ...opts.map(([v, l]) => h('option', { value: v }, l)));
    sel.value = value; sel.addEventListener('change', () => onchange(sel.value as T));
    return sel;
  };
  const field = (label: string, el: HTMLElement) => h('label', { class: 'ifield pv-field' }, h('span', { class: 'pv-field-label' }, label), el);
  const SV = {
    keyRound: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z"/><circle cx="16.5" cy="7.5" r=".5" fill="currentColor"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/></svg>',
    dots: '<svg viewBox="0 0 16 16" fill="currentColor"><circle cx="3.5" cy="8" r="1.3"/><circle cx="8" cy="8" r="1.3"/><circle cx="12.5" cy="8" r="1.3"/></svg>',
    swap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m18 14 4 4-4 4"/><path d="m18 2 4 4-4 4"/><path d="M2 18h1.973a4 4 0 0 0 3.3-1.7l5.454-7.6a4 4 0 0 1 3.3-1.7H22"/><path d="M2 6h1.972a4 4 0 0 1 3.6 2.2"/><path d="M22 18h-6.041a4 4 0 0 1-3.3-1.8l-.359-.45"/></svg>',
    star: '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M8 1.6l1.95 3.95 4.35.63-3.15 3.07.74 4.33L8 11.53l-3.89 2.05.74-4.33L1.7 6.18l4.35-.63L8 1.6z"/></svg>',
    dot: '<svg viewBox="0 0 16 16" fill="currentColor"><circle cx="8" cy="8" r="5"/></svg>',
    off: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="8" cy="8" r="5"/></svg>',
    low: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M3 4.5h10L8 12.5z"/></svg>',
    check: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M3.2 8.4l3.1 3.1 6.5-6.8"/></svg>',
    x: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="8" cy="8" r="5.5"/><path d="M5.8 5.8l4.4 4.4M10.2 5.8l-4.4 4.4"/></svg>',
    clock: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="8" cy="8" r="5.5"/><path d="M8 5v3.2l2 1.2"/></svg>',
    warn: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.4l6 10.6H2z"/><path d="M8 6.6v3M8 11.2v.1"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="6 3 20 12 6 21 6 3"/></svg>',
    copy: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><rect x="5.5" y="5.5" width="7.5" height="8" rx="1.3"/><path d="M10.5 3.5v-.2A1.3 1.3 0 0 0 9.2 2H4.3A1.3 1.3 0 0 0 3 3.3v6.4A1.3 1.3 0 0 0 4.3 11h.2"/></svg>',
    down: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6.2l4 4 4-4"/></svg>',
    up: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.8l4-4 4 4"/></svg>',
  };
  const ico = (svg: string, cls = '') => { const e = document.createElement('span'); e.className = 'pv-ico ' + cls; e.innerHTML = svg; return e as HTMLElement; };
  /** Icon-only button (always has a title and an aria-label). */
  const ibtn = (svg: string, fn: () => void, title: string, cls = 'pv-btn-icon') => {
    const b = h('button', { class: cls, type: 'button', title, 'aria-label': title }, ico(svg)); b.addEventListener('click', fn); return b;
  };
  /** Text button with extra classes (primary etc). */
  const pb = (label: string, fn: () => void, title = '', cls = '') => { const b = btn(label, fn, title); if (cls) b.classList.add(...cls.split(' ')); return b; };
  /** A model id that may only break after "/" and "-" (a <wbr> after each). */
  const idEl = (id: string) => { const e = h('span', { class: 'pv-model-id' }); for (const part of id.split(/(?<=[\/-])/)) { e.append(document.createTextNode(part), document.createElement('wbr')); } return e as HTMLElement; };
  const sep = () => h('span', { class: 'pv-meta-sep' }, '·');

  /** A button that needs a second click within 3 seconds (no browser dialogs). */
  const twoClick = (label: string, sure: string, fn: () => void) => {
    const b = h('button', { class: 'pbtn' }, label);
    let timer = 0;
    b.addEventListener('click', () => {
      if (timer) { window.clearTimeout(timer); timer = 0; fn(); return; }
      b.textContent = sure; b.classList.add('pv-danger');
      timer = window.setTimeout(() => { timer = 0; b.textContent = label; b.classList.remove('pv-danger'); }, 3000);
    });
    return b;
  };

  async function checkKey(p: Prov, k: KeyRec) {
    busy.add(k.id); renderCard(p);
    try {
      const r = await call(p, k, p.checkPath || p.modelsPath);
      k.status = { code: classify(p.fmt, r), http: r.status, ms: r.ms, at: Date.now() };
      k.missing = false;
      if (r.error) say(`${p.name}: ${r.error}`, true);
    } catch (e) {
      k.status = { code: 'other', http: 0, ms: 0, at: Date.now() };
      say(`${p.name} / ${k.label}: ${String(e)}`, true);
    }
    busy.delete(k.id); save(); renderCard(p);
    if (k.status?.code === 'ok' && !p.models[k.id]) void refreshModels(p, k);   // first good ping: load what this key may use
  }

  async function refreshModels(p: Prov, key?: KeyRec) {
    const k = key ?? p.keys.find(x => x.id === p.active) ?? p.keys[0];
    if (!k) { say(t('Сначала добавьте ключ.'), true); return; }
    busy.add(k.id); renderCard(p);
    try {
      const r = await call(p, k, p.modelsPath);
      k.status = { code: classify(p.fmt, r), http: r.status, ms: r.ms, at: Date.now() };
      if (k.status.code !== 'ok') { say(`${p.name}: ${STATUS[k.status.code]} (HTTP ${r.status || '—'})`, true); }
      else {
        const { ids, free } = parseModels(p.fmt, r.body);
        const prev = p.models[k.id];
        const manual = prev?.manual ?? [];
        const set: ModelSet = { at: Date.now(), ids: [...new Set([...ids, ...manual])].sort(), free, tested: prev?.tested, manual };
        if (prev) {
          const ps = new Set(prev.ids), ns = new Set(ids);
          set.added = ids.filter(x => !ps.has(x)); set.removed = prev.ids.filter(x => !ns.has(x)); set.prevAt = prev.at;
        }
        p.models[k.id] = set;
        seedUse(p, set);
        say('');
      }
    } catch (e) { say(`${p.name}: ${String(e)}`, true); }
    busy.delete(k.id); save(); renderCard(p);
  }

  const testing = new Set<string>();    // "keyId|model" being tested
  const redraw = new Map<string, () => void>(); // provider id -> redraw only the model rows (no card rebuild: focus and scroll stay)
  const batch = new Map<string, { done: number; total: number; stop: boolean }>();
  let saveT = 0;
  const saveSoon = () => { if (saveT) return; saveT = window.setTimeout(() => { saveT = 0; save(); }, 800); };
  async function runTest(p: Prov, k: KeyRec, id: string) {
    const tk = k.id + '|' + id;
    if (testing.has(tk)) return;
    if (p.client) { say(t('«{p}»: бесплатные модели отдаются только клиенту, проба по HTTP не имеет смысла. Запускайте агента.', { p: p.name }), true); return; }
    if (!safeId(p, id, p.models[k.id]?.free)) { say(t('Модель {m} у «{p}» не из списка бесплатных: проба могла бы стоить денег, пропущена.', { m: id, p: p.name }), true); return; }
    testing.add(tk); redraw.get(p.id)?.();
    try {
      const rq = testRequest(p, id);
      const r = await api.invoke<ProbeRes>('key_probe', { req: { url: url(p, rq.path), method: 'POST', body: rq.body, key_id: kid(k), header: p.header, scheme: p.scheme } });
      const set = p.models[k.id]; if (set) { set.tested = { ...(set.tested ?? {}), [id]: classifyTest(r) }; }
    } catch (e) { say(`${p.name} / ${id}: ${String(e)}`, true); }
    testing.delete(tk); saveSoon(); redraw.get(p.id)?.();
  }
  const testModel = (p: Prov, k: KeyRec, id: string) => runTest(p, k, id);
  /** ○ -> ● (rotation) -> ★ (main) -> ▽ (reserve: only when the others do not work) -> ○ ; only one main per key */
  function cycleUse(p: Prov, k: KeyRec, id: string) {
    const set = p.models[k.id]; if (!set) return;
    const use = set.use ?? (set.use = {});
    const cur = use[id];
    if (!cur) use[id] = 'on';
    else if (cur === 'on') { for (const o of Object.keys(use)) if (use[o] === 'main') use[o] = 'on'; use[id] = 'main'; }
    else if (cur === 'main') use[id] = 'low';
    else delete use[id];
    save(); redraw.get(p.id)?.(); renderAgents();
  }
  /** First time a key's list is loaded: the owner's approved free models become the main + rotation set (added by hand when the API does not list them). */
  function seedUse(p: Prov, set: ModelSet) {
    if (set.use || !p.pref?.length) return;
    set.use = {};
    p.pref.forEach((id, i) => {
      if (!set.ids.includes(id)) { set.manual = [...new Set([...(set.manual ?? []), id])]; set.ids = [...new Set([...set.ids, id])].sort(); }
      set.use![id] = i === 0 ? 'main' : 'on';
    });
  }
  /** Several models in turn, three at a time (a provider's per-minute limit shows up as "busy" and can be retried). */
  async function testMany(p: Prov, k: KeyRec, ids: string[]) {
    const list = ids.filter(id => safeId(p, id, p.models[k.id]?.free)).slice(0, 100);
    const st = { done: 0, total: list.length, stop: false }; batch.set(p.id, st); redraw.get(p.id)?.();
    let i = 0;
    const worker = async () => { while (i < list.length && !st.stop) { const id = list[i++]; await runTest(p, k, id); st.done++; redraw.get(p.id)?.(); } };
    await Promise.all([worker(), worker(), worker()]);
    batch.delete(p.id); save(); redraw.get(p.id)?.();
  }

  async function addKey(p: Prov) {
    const d = draft.get(p.id);
    const secret = d?.key.trim() ?? '';
    if (!secret || !canAdd(p)) return;
    const id = `${p.id}.${Date.now().toString(36)}`;
    try {
      const hint = await api.invoke<string>('key_set', { id, secret });
      const rec: KeyRec = { id, label: d?.label.trim() || t('ключ {n}', { n: realKeys(p).length + 1 }), hint };
      p.keys.push(rec);
      if (!p.active) p.active = id;
      draft.delete(p.id); save(); renderCard(p);
      void checkKey(p, rec);       // a first ping right away: does the key work
    } catch (e) { say(String(e), true); }
  }

  async function replaceKey(p: Prov, k: KeyRec) {
    const secret = (replacing.get(k.id) ?? '').trim();
    if (!secret) return;
    try {
      k.hint = await api.invoke<string>('key_set', { id: k.id, secret });
      k.missing = false; k.status = undefined; delete p.models[k.id];
      replacing.delete(k.id); save(); renderCard(p);
      void checkKey(p, k);
    } catch (e) { say(String(e), true); }
  }

  function removeKey(p: Prov, k: KeyRec) {
    void api.invoke('key_del', { id: k.id });
    p.keys = p.keys.filter(x => x.id !== k.id);
    delete p.models[k.id];
    if (p.active === k.id) p.active = p.keys[0]?.id ?? '';
    save(); renderCard(p); renderAgents();
  }

  function removeProvider(p: Prov) {
    for (const k of p.keys) void api.invoke('key_del', { id: k.id });
    cfg.providers = cfg.providers.filter(x => x !== p);
    cards.get(p.id)?.remove(); cards.delete(p.id);
    save(); renderTop();
  }

  function keyRow(p: Prov, k: KeyRec) {
    const radio = h('input', { type: 'radio', name: 'act-' + p.id, checked: p.active === k.id, title: t('Этот ключ используется по умолчанию') });
    radio.addEventListener('change', () => { p.active = k.id; save(); renderCard(p); });
    const st = k.status;
    const chip = busy.has(k.id) ? h('span', { class: 'chip' }, '…')
      : k.missing ? h('span', { class: 'chip pv-bad' }, '⚠ ' + t('ключа нет в хранилище Windows'))
      : st ? h('span', { class: 'chip pv-' + st.code, title: `HTTP ${st.http || '—'} · ${st.ms} ${t('мс')} · ${ago(st.at)}` }, STATUS[st.code])
      : h('span', { class: 'chip' }, t('не проверялся'));
    const rotCb = h('input', { type: 'checkbox', checked: k.rot !== false });
    rotCb.addEventListener('change', () => { k.rot = rotCb.checked; save(); renderAgents(); });
    const label = h('input', { class: 'pin pv-label', spellcheck: false, value: k.nokey ? t('без ключа') : k.label, disabled: !!k.nokey });
    label.addEventListener('change', () => { k.label = label.value.trim() || k.label; save(); });
    const delB = k.nokey ? null : twoClick(t('Удалить'), t('Точно удалить?'), () => removeKey(p, k));
    delB?.classList.add('pv-danger-text');
    const row = h('div', { class: 'pv-key' },
      h('div', { class: 'pv-keyline' }, radio, label, h('code', { class: 'pv-hint', title: t('Ключ целиком больше не показывается: только начало и конец для сверки') }, k.hint || '…'), chip,
        h('div', { class: 'pv-key-ctl' },
          h('label', { class: 'icb', title: t('Участвует в ротации: агент с режимом «по кругу» или «первый рабочий» берёт этот ключ') }, rotCb, t('в ротации')),
          btn(t('Проверить'), () => void checkKey(p, k)),
          ...(k.nokey ? [] : [
            btn(t('Заменить'), () => { if (replacing.has(k.id)) replacing.delete(k.id); else replacing.set(k.id, ''); renderCard(p); }),
            delB!]))),
    );
    if (replacing.has(k.id)) {
      const inp = h('input', { class: 'pin', spellcheck: false, placeholder: t('новый ключ'), value: replacing.get(k.id) ?? '' });
      inp.addEventListener('input', () => replacing.set(k.id, inp.value));
      row.append(h('div', { class: 'pv-keyline' }, inp, btn(t('Сохранить'), () => void replaceKey(p, k))));
    }
    return row;
  }

  function modelsBox(p: Prov) {
    const k = p.keys.find(x => x.id === p.active) ?? p.keys[0];
    const box = h('div', { class: 'pv-models' });
    const ms = k ? p.models[k.id] : undefined;
    const refreshBtn = pb(t('⟳ Обновить список'), () => void refreshModels(p), t('Запрашивает у провайдера модели, доступные именно этому ключу (тарифу)'));
    // some APIs do not list every model that still answers (e.g. a free "flash" model): an id can be added by hand and tested
    const manualRow = () => {
      if (!k) return null;
      const inp = h('input', { class: 'pin', spellcheck: false, placeholder: t('id модели, которой нет в списке'), 'data-fid': 'man' });
      const add = () => {
        const id = inp.value.trim(); if (!id) return;
        const set = p.models[k.id] ?? (p.models[k.id] = { at: Date.now(), ids: [] });
        set.manual = [...new Set([...(set.manual ?? []), id])]; set.ids = [...new Set([...set.ids, id])].sort();
        save(); renderCard(p);
      };
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') add(); });
      return h('div', { class: 'prow' }, inp, btn(t('+ Добавить модель'), add));
    };
    if (!ms) { box.append(h('div', { class: 'ifield' }, t('Список ещё не загружен.')), manualRow() ?? ''); return box; }
    if (ms.prevAt && ((ms.added?.length ?? 0) || (ms.removed?.length ?? 0))) {
      const short = (a: string[]) => a.slice(0, 8).join(', ') + (a.length > 8 ? ` … +${a.length - 8}` : '');
      box.append(h('div', { class: 'pv-diff' },
        t('Изменения с {d}:', { d: ago(ms.prevAt) }),
        ms.added?.length ? h('div', { class: 'pv-add' }, '+ ' + short(ms.added)) : null,
        ms.removed?.length ? h('div', { class: 'pv-del' }, '− ' + short(ms.removed)) : null));
    } else if (ms.prevAt) box.append(h('div', { class: 'ifield' }, t('С прошлого обновления ({d}) список не изменился.', { d: ago(ms.prevAt) })));
    const v = view.get(p.id) ?? { q: '', free: false, ok: false, hide: true, sel: false }; view.set(p.id, v);
    const freeSet = new Set(ms.free ?? []);
    const isFree = (id: string) => freeSet.has(id) || FREE.test(id);
    const anyFree = ms.ids.some(isFree);
    const body = h('div', { class: 'pv-mlist pv-model-list' });
    const TK: Record<TKind, string> = {
      ok: '✅ ' + t('отвечает'), paid: '💳 ' + t('нужна оплата или баланс'), busy: '⏳ ' + t('перегружена или лимит'),
      gone: '🚫 ' + t('недоступна (снята или нет такой)'), denied: '🔑 ' + t('нет доступа'), other: '❓ ' + t('ошибка'),
    };
    const BAD: TKind[] = ['gone', 'denied', 'other', 'paid'];      // a tested model that will not work for this key
    const info = h('div', { class: 'ifield' });
    const bar = h('div', { class: 'prow' });
    const draw = () => {
      const q = v.q.toLowerCase();
      const bad = (id: string) => BAD.includes(ms.tested?.[id]?.kind as TKind);
      const found = ms.ids.filter(id => (!q || id.toLowerCase().includes(q)) && (!v.free || isFree(id)) && (!v.ok || ms.tested?.[id]?.kind === 'ok') && (!v.sel || !!ms.use?.[id]) && !(v.hide && bad(id)));
      const hidden = v.hide ? ms.ids.filter(bad).length : 0;
      const rows: HTMLElement[] = found.slice(0, 200).map(id => {
        const tr = ms.tested?.[id];
        const run = testing.has(k!.id + '|' + id);
        const role = ms.use?.[id];
        const safe = safeId(p, id, ms.free);
        const roleCls = role === 'main' ? 'is-primary' : role === 'on' ? 'is-rotate' : role === 'low' ? 'is-fallback' : 'is-off';
        const roleSvg = role === 'main' ? SV.star : role === 'on' ? SV.dot : role === 'low' ? SV.low : SV.off;
        const roleName = role === 'main' ? t('основная') : role === 'on' ? t('в ротации') : role === 'low' ? t('запасная') : t('не используется');
        const rb = h('button', { class: 'pv-role-btn ' + roleCls, type: 'button', title: t('Роль модели у этого ключа: ○ не используется, ● в ротации, ★ основная (с неё начинается работа), ▽ запасная (только если остальные не работают)') + ' — ' + roleName, 'aria-label': roleName }, ico(roleSvg));
        rb.addEventListener('click', () => cycleUse(p, k!, id));
        const stKind = tr ? (tr.kind === 'ok' ? 'is-ok' : tr.kind === 'busy' || tr.kind === 'paid' ? 'is-warn' : 'is-error') : '';
        const stSvg = tr ? (tr.kind === 'ok' ? SV.check : tr.kind === 'busy' || tr.kind === 'paid' ? SV.warn : SV.x) : '';
        const status = run ? h('span', { class: 'pv-status-icon' }, '…')
          : tr ? h('span', { class: 'pv-status-icon ' + stKind, title: `${TK[tr.kind]}${tr.kind === 'other' ? ' ' + (tr.http || '') : ''} · HTTP ${tr.http || '—'} · ${ago(tr.at)}${tr.msg ? '\n' + tr.msg : ''}` }, ico(stSvg))
          : h('span', { class: 'pv-status-icon' });
        const testB = ibtn(SV.play, () => void testModel(p, k!, id), !safe ? t('Не из списка бесплатных: проба могла бы стоить денег') : p.client ? t('Бесплатные модели только через клиент: проба по HTTP не имеет смысла') : t('Проверить модель: один крошечный запрос (несколько токенов)'));
        if (!safe || p.client) (testB as HTMLButtonElement).disabled = true;
        const chips = [
          !safe ? h('span', { class: 'chip pv-bad', title: t('Не из списка бесплатных: запускать не буду') }, t('платная?')) : null,
          isFree(id) ? h('span', { class: 'chip', title: freeSet.has(id) ? t('Провайдер сам указывает нулевую цену') : t('По названию') }, 'free') : null,
          ms.manual?.includes(id) ? h('span', { class: 'chip' }, t('вручную')) : null,
        ].filter(Boolean) as HTMLElement[];
        return h('div', { class: 'pv-model-row' + (tr && BAD.includes(tr.kind) ? ' is-error' : '') },
          rb,
          h('div', { class: 'pv-model-main' }, idEl(id), chips.length ? h('div', { class: 'pv-model-chips' }, ...chips) : null),
          status,
          h('div', { class: 'pv-model-actions' }, testB, ibtn(SV.copy, () => api.copy(id), t('Копировать'))));
      });
      if (found.length > 200) rows.push(h('div', { class: 'ifield' }, t('…и ещё {n}. Уточните поиск.', { n: found.length - 200 })));
      if (!found.length) rows.push(h('div', { class: 'ifield' }, t('Ничего не найдено.')));
      body.replaceChildren(...rows);
      info.textContent = t('Показано {a} из {b}', { a: found.length, b: ms.ids.length }) + ' · ' + t('обновлено {d}', { d: ago(ms.at) }) + (k ? ' · ' + t('для ключа «{k}»', { k: k.label }) : '') + (hidden ? ' · ' + t('скрыто неработающих: {n}', { n: hidden }) : '');
      // batch: test the ones not tested yet among those shown
      const todo = found.filter(id => !ms.tested?.[id]);
      const bt = batch.get(p.id);
      bar.replaceChildren(...(bt
        ? [h('span', { class: 'chip' }, t('проверено {a} из {b}', { a: bt.done, b: bt.total })), btn(t('■ Стоп'), () => { bt.stop = true; })]
        : todo.length ? [btn(t('▶ Проверить непроверенные ({n})', { n: Math.min(todo.length, 100) }), () => void testMany(p, k!, todo))] : []));
    };
    redraw.set(p.id, draw);
    const q = h('input', { class: 'pin pv-search', spellcheck: false, placeholder: t('поиск по названию'), value: v.q, 'data-fid': 'q' });
    q.addEventListener('input', () => { v.q = q.value; draw(); });
    const chk = (label: string, title: string, get: () => boolean, set: (b: boolean) => void) => {
      const cb = h('input', { type: 'checkbox', checked: get() }); cb.addEventListener('change', () => { set(cb.checked); draw(); });
      return h('label', { class: 'icb', title }, cb, label);
    };
    const filters = h('div', { class: 'pv-model-filters' },
      anyFree ? chk(t('только free'), t('Бесплатные: по цене из ответа провайдера или по названию (:free, -free)'), () => v.free, b => { v.free = b; }) : null,
      chk(t('только рабочие'), t('Показать только модели, которые уже ответили на пробный запрос ▶. Непроверенные скрыты: сначала нажмите «Проверить непроверенные».'), () => v.ok, b => { v.ok = b; }),
      chk(t('только выбранные'), t('Только модели с ролью ● или ★ у этого ключа'), () => v.sel, b => { v.sel = b; }),
      chk(t('скрывать неработающие'), t('Прячет только УЖЕ проверенные модели, которые не отвечают (сняты, нет доступа, нужна оплата, ошибка). Непроверенные и перегруженные остаются. Сначала нажмите «Проверить непроверенные».'), () => v.hide, b => { v.hide = b; }));
    box.append(h('div', { class: 'pv-model-search-row' }, q, refreshBtn), filters);
    if (!anyFree) box.append(h('div', { class: 'ifield' }, t('Этот провайдер не сообщает, какие модели бесплатные: проверяйте модель кнопкой ▶.')));
    const legend = h('div', { class: 'pv-legend' },
      ...([['is-off', SV.off, t('Выключена')], ['is-rotate', SV.dot, t('В ротации')], ['is-primary', SV.star, t('Основная')], ['is-fallback', SV.low, t('Запасная')]] as [string, string, string][])
        .map(([c, svg, l]) => h('span', { class: 'pv-legend-item ' + c }, ico(svg), l)));
    box.append(info, bar, body, legend, manualRow() ?? '');
    draw();
    return box;
  }

  const tabOf = new Map<string, 'keys' | 'models' | 'api'>();
  const STATUS_S: Record<Code, [string, string]> = {
    ok: [t('работает'), 'is-ok'], bad: [t('ключ не принят'), 'is-error'], plan: [t('нужна оплата'), 'is-warn'], limit: [t('лимит'), 'is-warn'],
    path: [t('адрес не найден'), 'is-error'], net: [t('нет связи'), 'is-error'], other: [t('ответ неожиданный'), 'is-error'],
  };
  function renderCard(p: Prov) {
    let card = cards.get(p.id);
    if (!card) { card = h('article', { class: 'pv-provider' }); cards.set(p.id, card); list.append(card); }
    const isOpen = opened.has(p.id);
    const active = p.keys.find(k => k.id === p.active) ?? p.keys[0];
    const usable = p.keys.filter(k => !k.missing);
    const okN = usable.filter(k => k.status?.code === 'ok').length;
    const st = active?.status ? STATUS_S[active.status.code] : null;
    const mainId = active ? Object.entries(p.models[active.id]?.use ?? {}).find(([, r]) => r === 'main')?.[0] : undefined;
    const head = h('button', { class: 'pv-provider-head', type: 'button', 'aria-expanded': String(isOpen) },
      h('div', { class: 'pv-provider-summary' },
        h('span', { class: 'pv-provider-name' }, p.name),
        h('div', { class: 'pv-provider-meta' },
          h('span', { class: 'pv-provider-status ' + (st ? st[1] : '') }, h('span', { class: 'pv-dot ' + (st ? st[1] : '') }), st ? st[0] : t('не проверялся')),
          sep(), h('span', { title: t('Риск держать второй ключ или аккаунт') }, RISK[p.risk].slice(0, 2)),
          sep(), h('span', {}, t('рабочих {a} из {b}', { a: okN, b: usable.length })),
          mainId ? sep() : null, mainId ? h('span', { class: 'pv-provider-model', title: mainId }, mainId) : null)),
      ico(isOpen ? SV.up : SV.down, 'pv-chev'));
    head.addEventListener('click', () => { if (opened.has(p.id)) opened.delete(p.id); else opened.add(p.id); renderCard(p); });
    if (!isOpen) { card.replaceChildren(head); return; }

    const rotAck = p.keys.length > 1 && p.risk !== 'low' ? (() => {
      const cb = h('input', { type: 'checkbox', checked: !!p.rotOk });
      cb.addEventListener('change', () => { p.rotOk = cb.checked; save(); renderAgents(); });
      return h('div', { class: 'pv-warn' }, (p.risk === 'high' ? '🔴 ' : '🟡 ') + t('Автоматическая ротация между ключами этого провайдера рискованна.'),
        h('label', { class: 'icb' }, cb, t('Понимаю риск, разрешить ротацию')));
    })() : null;
    const keys = h('div', { class: 'pv-keys' }, ...p.keys.map(k => keyRow(p, k)), rotAck ?? '');

    // first entry is visible (a plain field) so a typo can be seen; afterwards only the hint is shown
    const d = draft.get(p.id) ?? { label: '', key: '' }; draft.set(p.id, d);
    const lab = h('input', { class: 'pin pv-label', spellcheck: false, placeholder: t('метка (например, рабочий)'), value: d.label, 'data-fid': 'lab' });
    lab.addEventListener('input', () => { d.label = lab.value; });
    const kin = h('input', { class: 'pin', spellcheck: false, autocomplete: 'off', placeholder: t('вставьте ключ'), value: d.key, 'data-fid': 'kin' });
    kin.addEventListener('input', () => { d.key = kin.value; });
    const allowed = canAdd(p);
    const add = h('div', { class: 'pv-add-row' },
      h('div', { class: 'pv-add-key' }, field(t('Метка ключа'), lab), field(t('Новый API-ключ'), kin), pb(t('Сохранить ключ'), () => void addKey(p), '', 'pv-btn-primary')));
    if (!allowed) {
      const ack = h('input', { type: 'checkbox', checked: p.multiOk });
      ack.addEventListener('change', () => { p.multiOk = ack.checked; save(); renderCard(p); });
      add.replaceChildren(h('div', { class: 'pv-warn' }, (p.risk === 'high' ? '🔴 ' : '🟡 ') + t('Второй ключ или аккаунт у этого провайдера рискован: возможна блокировка. Решение за вами.'),
        h('label', { class: 'icb' }, ack, t('Понимаю риск, разрешить несколько ключей'))));
    }

    const settings = h('div', { class: 'pv-api' }, h('div', { class: 'pv-field-label' }, t('Настройки API (если провайдер что-то изменил)')),
      field(t('Base URL'), input(p.baseUrl, v => { p.baseUrl = v; save(); for (const k of p.keys) void api.invoke('key_unbind', { id: k.id }).catch(() => {}); })),
      field(t('Заголовок с ключом'), input(p.header, v => { p.header = v; save(); })),
      field(t('Текст перед ключом (например, «Bearer »)'), (() => { const i = h('input', { class: 'pin', spellcheck: false, value: p.scheme }); i.addEventListener('change', () => { p.scheme = i.value; save(); }); return i; })()),
      field(t('Путь проверки ключа'), input(p.checkPath, v => { p.checkPath = v; save(); })),
      field(t('Путь списка моделей'), input(p.modelsPath, v => { p.modelsPath = v; save(); })),
      field(t('Формат списка моделей'), pick<Fmt>(p.fmt, [['openai', 'OpenAI (data[].id)'], ['google', 'Google (models[].name)']], v => { p.fmt = v; save(); })),
      field(t('Переменная окружения для агента'), input(p.env, v => { p.env = v; save(); })),
      field(t('Риск второго ключа/аккаунта'), pick<Risk>(p.risk, [['low', RISK.low], ['mid', RISK.mid], ['high', RISK.high]], v => { p.risk = v; save(); renderCard(p); })),
      field(t('Обучаются ли на ваших запросах (бесплатный тариф)'), pick<Train>(p.train, [['yes', TRAIN.yes], ['no', TRAIN.no], ['?', TRAIN['?']]], v => { p.train = v; save(); renderCard(p); })),
      p.preset !== CUSTOM ? btn(t('Вернуть значения по умолчанию'), () => {
        const pr = PRESETS.find(x => x.id === p.preset); if (!pr) return;
        const keep = { keys: p.keys, active: p.active, models: p.models, multiOk: p.multiOk };
        Object.assign(p, fromPreset(pr), keep); save(); for (const k of p.keys) void api.invoke('key_unbind', { id: k.id }).catch(() => {}); renderCard(p);
      }) : null,
      twoClick(t('Удалить провайдера'), t('Точно удалить вместе с ключами?'), () => removeProvider(p)));

    const info = h('div', { class: 'ifield' },
      p.note ? h('div', {}, t(p.note)) : null,
      p.limits ? h('div', {}, '⏱ ' + t(p.limits)) : null,
      h('div', {}, t('Обучение на ваших запросах: {v}', { v: TRAIN[p.train] }) + (p.env ? ` · ${p.env}` : '')));
    const tab = tabOf.get(p.id) ?? (realKeys(p).length ? 'models' : 'keys');
    const mset = active ? p.models[active.id] : undefined;
    const tabBtn = (id: 'keys' | 'models' | 'api', label: string) => {
      const b = h('button', { class: 'pv-tab' + (tab === id ? ' is-active' : ''), type: 'button', role: 'tab', 'aria-selected': String(tab === id) }, label);
      b.addEventListener('click', () => { tabOf.set(p.id, id); renderCard(p); }); return b;
    };
    const tabs = h('div', { class: 'pv-tabs', role: 'tablist' }, tabBtn('keys', `${t('Ключи')} ${realKeys(p).length}`), tabBtn('models', `${t('Модели')}${mset ? ' ' + mset.ids.length : ''}`), tabBtn('api', 'API'));
    // a rebuild must not move what the user is doing: keep the focused field (with the caret) and the scroll positions
    const act = document.activeElement as HTMLInputElement | null;
    const fid = act && card.contains(act) ? act.dataset.fid : undefined;
    const caret = fid ? act!.selectionStart : null;
    const mlist = card.querySelector('.pv-mlist') as HTMLElement | null;
    const mscroll = mlist ? mlist.scrollTop : 0;
    let sp: HTMLElement | null = card;
    while (sp && !(sp.scrollHeight > sp.clientHeight && /auto|scroll/.test(getComputedStyle(sp).overflowY))) sp = sp.parentElement;
    const pscroll = sp ? sp.scrollTop : 0;
    const panel = tab === 'keys' ? [info, keys, add] : tab === 'models' ? [modelsBox(p)] : [settings];
    card.replaceChildren(head, tabs, h('div', { class: 'pv-tab-panel', role: 'tabpanel' }, ...panel));
    if (sp) sp.scrollTop = pscroll;
    const ml2 = card.querySelector('.pv-mlist') as HTMLElement | null;
    if (ml2) ml2.scrollTop = mscroll;
    if (fid) { const el = card.querySelector(`[data-fid="${fid}"]`) as HTMLInputElement | null; if (el) { el.focus({ preventScroll: true }); try { if (caret != null) el.setSelectionRange(caret, caret); } catch { /* not a text field */ } } }
  }

  function renderTop() {
    provTitle.textContent = `${t('Провайдеры')} (${cfg.providers.length})`;
    const have = new Set(cfg.providers.map(p => p.preset));
    const opts: [string, string][] = [...PRESETS.filter(x => !have.has(x.id)).map(x => [x.id, x.name] as [string, string]), [CUSTOM, t('Свой провайдер (OpenAI-совместимый)')]];
    const sel = pick<string>(opts[0][0], opts, () => { /* read on click */ }); sel.classList.add('pv-filter-select');
    const importBox = !imp.open ? null : (() => {
      const pin = h('input', { class: 'pin', spellcheck: false, placeholder: t('путь к .env или auth.json'), value: imp.path });
      pin.addEventListener('input', () => { imp.path = pin.value.trim(); });
      pin.addEventListener('keydown', e => { if (e.key === 'Enter') void scanFile(); });
      const opts: [string, string][] = [['', t('— пропустить —')], ...PRESETS.map(x => [x.id, x.name] as [string, string])];
      const rows = imp.rows.map(r => {
        const cb = h('input', { type: 'checkbox', checked: r.on }); cb.addEventListener('change', () => { r.on = cb.checked; });
        return h('div', { class: 'pv-keyline' }, cb, h('code', { class: 'pv-hint' }, r.name), h('code', { class: 'pv-hint' }, r.hint),
          pick<string>(r.target, opts, v => { r.target = v; r.on = !!v; renderTop(); }));
      });
      return h('div', { class: 'pv-keys' },
        h('div', { class: 'prow' }, pin, btn(t('Найти ключи'), () => void scanFile())),
        h('div', { class: 'ifield' }, t('Значения ключей в окно не попадают: видны только имена и начало/конец. Провайдер подобран по имени, его можно сменить.')),
        ...rows,
        imp.msg ? h('div', { class: 'ilog err' }, imp.msg) : null,
        rows.length ? btn(t('Загрузить отмеченные'), () => void importRows()) : null);
    })();

    const xpBox = !xp.mode ? null : (() => {
      const exp = xp.mode === 'exp';
      const pin = h('input', { class: 'pin', spellcheck: false, placeholder: exp ? t('куда сохранить: C:\\…\\keys.mtkeys') : t('путь к файлу .mtkeys'), value: xp.path });
      pin.addEventListener('input', () => { xp.path = pin.value.trim(); });
      const pw = h('input', { class: 'pin', type: 'password', autocomplete: 'off', placeholder: exp ? t('пароль (от 8 символов)') : t('пароль'), value: xp.pw });
      const same = h('div', { class: 'ifield' });
      const chk = () => {
        if (!exp) return;
        let msg = '', ok = false;
        if (xp.pw && xp.pw.length < 8) msg = t('Пароль короче 8 символов: сейчас {n}.', { n: String(xp.pw.length) });
        else if (xp.pw2) { ok = xp.pw === xp.pw2; msg = ok ? t('Пароли совпадают.') : t('Пароли не совпадают.'); }
        same.textContent = msg; same.style.color = ok ? 'var(--ok, #3fb950)' : 'var(--danger, #f85149)';
      };
      pw.addEventListener('input', () => { xp.pw = pw.value; chk(); });
      const pw2 = h('input', { class: 'pin', type: 'password', autocomplete: 'off', placeholder: t('пароль ещё раз'), value: xp.pw2 });
      pw2.addEventListener('input', () => { xp.pw2 = pw2.value; chk(); });
      chk();
      for (const el of exp ? [pin, pw, pw2] : [pin, pw]) el.addEventListener('keydown', e => { if (e.key === 'Enter' && !xp.busy) void (exp ? doExport() : doImport()); });
      return h('div', { class: 'pv-keys' },
        h('div', { class: 'ifield' }, exp
          ? t('Все ключи и настройки (провайдеры, агенты, какой ключ у какого агента) уходят в один файл, зашифрованный паролем (AES-256). Без пароля файл прочитать нельзя. Выберите пароль из нескольких слов и передайте его отдельно от файла.')
          : t('Выберите файл, сохранённый на другом компьютере, и введите его пароль. Ключи запишутся в диспетчер учётных данных этого компьютера, ключи с совпадающим именем не перезаписываются.')),
        h('div', { class: 'prow' }, pin), h('div', { class: 'prow' }, pw), exp ? h('div', { class: 'prow' }, pw2) : null, exp ? same : null,
        h('div', { class: 'prow' }, btn(exp ? t('Зашифровать и сохранить') : t('Загрузить из файла'), () => { if (!xp.busy) void (exp ? doExport() : doImport()); })),
        xp.msg ? h('div', { class: 'ilog' + (xp.err ? ' err' : '') }, xp.msg) : null,
        xp.done ? btn(t('Открыть папку с файлом'), () => { void api.invoke('open_default', { path: xp.done.replace(/[\\/][^\\/]*$/, '') }); }) : null);
    })();
    const menuPanel = !menu.open ? null : h('div', { class: 'pv-menu' },
      pb(t('Импорт ключей из файла'), () => { menu.open = false; imp.open = !imp.open; if (!imp.path) imp.path = cfg.importPath ?? ''; renderTop(); }, t('Загрузить ключи из .env или auth.json')),
      pb(t('Экспорт ключей в файл'), () => { menu.open = false; void openXp('exp'); }, t('Зашифрованный файл для переноса на другой компьютер')),
      pb(t('Импорт из зашифрованного файла'), () => { menu.open = false; void openXp('imp'); }, t('Файл .mtkeys, сохранённый на другом компьютере')));
    top.replaceChildren(
      h('div', { class: 'pv-topbar-main' },
        h('div', { class: 'pv-title-wrap' }, h('h2', { class: 'pv-title' }, t('Провайдеры и ключи')), h('span', { class: 'pv-subtitle' }, t('ключи хранятся в диспетчере учётных данных Windows'))),
        h('div', { class: 'pv-topbar-actions' },
          (() => { const b = pb(newAg.open ? t('Отмена') : t('Агент'), () => { newAg.open = !newAg.open; if (!newAg.prov) newAg.prov = (cfg.providers.find(x => x.keys.length) ?? cfg.providers[0])?.id ?? ''; renderTop(); }, '', 'pv-btn-primary'); if (!newAg.open) b.prepend(ico(SV.plus)); return b; })(),
          (() => { const b = pb(t('Проверить все'), () => void checkAll(), t('По одному лёгкому запросу на ключ: ничего не расходуется')); b.prepend(ico(SV.refresh)); return b; })(),
          ibtn(SV.dots, () => { menu.open = !menu.open; renderTop(); }, t('Меню'), 'pv-btn-icon pv-btn-icon-bordered'))),
      menuPanel ?? '',
      importBox ?? '',
      xpBox ?? '',
      h('div', { class: 'pv-filter-row' }, sel, pb(t('+ Добавить провайдера'), () => {
        const id = sel.value;
        const pr = PRESETS.find(x => x.id === id);
        const p: Prov = pr ? fromPreset(pr) : { ...fromPreset({ id: CUSTOM, name: '', baseUrl: 'https://', header: 'Authorization', scheme: 'Bearer ', checkPath: '/models', modelsPath: '/models', fmt: 'openai', env: '', risk: 'mid', train: '?', note: '' }), id: 'custom-' + Date.now().toString(36), name: t('Свой провайдер'), preset: CUSTOM };
        cfg.providers.push(p); opened.add(p.id); save(); renderCard(p); renderTop();
      })));
    renderAgents();
  }

  // ---------- configured agents: a command + which provider key it gets; launched in a new tab with the key as an environment variable ----------
  const MODE: Record<Mode, string> = { fixed: t('один выбранный ключ'), next: t('по кругу (следующий ключ при каждом запуске)'), first: t('первый рабочий (остальные про запас)') };
  const rotAllowed = (p: Prov) => p.risk === 'low' || !!p.rotOk;
  const agentOpen = new Set<string>();

  /** Picks the key for a launch: a pinged key that answers wins; a dead or exhausted one is skipped (rotation modes only). */
  async function pickKey(a: Agent, p: Prov, forceNext = false): Promise<{ k?: KeyRec; why?: string }> {
    const usable = p.keys.filter(k => !k.missing);
    if (!usable.length) return { why: t('У провайдера «{p}» нет ключей.', { p: p.name }) };
    let order: KeyRec[];
    if (a.mode === 'fixed' && !forceNext) {
      const k = usable.find(x => x.id === (a.keyId || p.active)) ?? usable[0];
      order = [k];
    } else {
      if (!rotAllowed(p)) return { why: t('Ротация у «{p}» не разрешена: отметьте «Понимаю риск» в карточке провайдера.', { p: p.name }) };
      const pool = a.keyIds ? usable.filter(k => a.keyIds!.includes(k.id)) : usable.filter(k => k.rot !== false);
      if (!pool.length) return { why: t('Ни один ключ «{p}» не отмечен «в ротации».', { p: p.name }) };
      const start = a.mode === 'next' || forceNext ? Math.max(0, pool.findIndex(k => k.id === a.last) + 1) % pool.length : 0;
      order = pool.slice(start).concat(pool.slice(0, start));
    }
    const tried: string[] = [];
    for (const k of order) {
      await checkKey(p, k);                       // a real ping now: never start an agent on a dead key
      if (k.status?.code === 'ok') return { k };
      tried.push(`${k.label}: ${k.status ? STATUS[k.status.code] : '—'}`);
    }
    return { why: t('Нет рабочего ключа у «{p}»:', { p: p.name }) + '\n' + tried.join('\n') };
  }

  /** Which model goes into {model}: the key's main one, or (rotate) the main and the other ● ones in turn. Only models known to be free. */
  /** Models in the order they are tried: main + rotation first (rotated after the last used one in "rotate" mode), reserve ▽ only after them. */
  function modelOrder(a: Agent, p: Prov, k: KeyRec): { ids: string[]; why?: string } {
    const ms = p.models[k.id];
    const used = Object.entries(ms?.use ?? {});
    if (!used.length) return { ids: [], why: t('У ключа «{k}» не выбрана модель: отметьте ★ основную в списке моделей карточки «{p}».', { k: k.label, p: p.name }) };
    const ok = (id: string) => safeId(p, id, ms?.free);
    const main = used.find(([, r]) => r === 'main')?.[0];
    const on = used.filter(([, r]) => r === 'on').map(([id]) => id);
    let prim = [...(main ? [main] : []), ...on].filter(ok);
    const low = used.filter(([, r]) => r === 'low').map(([id]) => id).filter(ok);
    if (!prim.length && !low.length) return { ids: [], why: t('У «{p}» выбранные модели не из списка бесплатных.', { p: p.name }) };
    if ((a.models ?? 'main') === 'rotate' && prim.length > 1) {
      const at = prim.indexOf(a.lastModel ?? ''); const n = (at + 1) % prim.length; prim = [...prim.slice(n), ...prim.slice(0, n)];
    }
    return { ids: [...prim, ...low] };
  }
  function pickModel(a: Agent, p: Prov, k: KeyRec): { id?: string; why?: string } {
    const o = modelOrder(a, p, k); return o.ids.length ? { id: o.ids[0] } : { why: o.why };
  }
  /** The first model of the order that really answers: a fresh result is trusted, otherwise one tiny test request is made. */
  async function pickModelLive(a: Agent, p: Prov, k: KeyRec): Promise<{ id?: string; why?: string; skipped: string[] }> {
    const o = modelOrder(a, p, k); const skipped: string[] = [];
    if (!o.ids.length) return { why: o.why, skipped };
    const now = Date.now();
    for (const id of o.ids) {
      let tr = p.models[k.id]?.tested?.[id];
      if (tr && tr.kind !== 'ok' && now - tr.at < 30 * 60e3) { skipped.push(id); continue; }
      if (!(tr && tr.kind === 'ok' && now - tr.at < 10 * 60e3) && !p.client) {
        say(t('Проверяю модель {m}…', { m: id }));
        await runTest(p, k, id); tr = p.models[k.id]?.tested?.[id];
        if (tr && tr.kind !== 'ok') { skipped.push(id); continue; }
      }
      return { id, skipped };
    }
    return { why: t('Ни одна из выбранных моделей «{p}» сейчас не отвечает ({l}).', { p: p.name, l: skipped.join(', ') }), skipped };
  }

  async function launchAgent(a: Agent, switchKey = false) {
    const p = cfg.providers.find(x => x.id === a.provider);
    if (!p) { say(t('Провайдер агента «{n}» не найден.', { n: a.name }), true); return; }
    say(t('Проверяю ключ…'));
    const r = await pickKey(a, p, switchKey);
    if (!r.k) { say(r.why ?? '?', true); return; }
    const key = r.k;
    let command = a.command;
    if (/\{model\}/.test(command)) {
      const m = await pickModelLive(a, p, key);
      if (!m.id) { say(m.why ?? '?', true); return; }
      command = command.replace(/\{model\}/g, m.id); a.lastModel = m.id;
      if (m.skipped.length) say(t('Пропущены неработающие: {l}. Взята {m}.', { l: m.skipped.join(', '), m: m.id }));
    }
    // OpenCode's interactive client has no -m flag: the starting model goes in through its config variable
    const extra: { var: string; key_id: string; value: string }[] = [];
    let modelNote = '';
    if (a.type === 'opencode' && !/\s-m\s/.test(command)) {
      if (!OC_KNOWN.has(ocId(p))) modelNote = t('Модель не передана: OpenCode не знает провайдера «{p}», выберите её в нём командой /models.', { p: p.name });
      else {
        const m = await pickModelLive(a, p, key);
        if (m.skipped.length && m.id) say(t('Пропущены неработающие: {l}. Взята {m}.', { l: m.skipped.join(', '), m: m.id }));
        if (!m.id) modelNote = (m.why ?? '') + ' ' + t('Запускаю без выбора модели.');
        else { extra.push({ var: 'OPENCODE_CONFIG_CONTENT', key_id: '', value: JSON.stringify({ model: `${ocId(p)}/${m.id}` }) }); a.lastModel = m.id; modelNote = t('Модель: {m}', { m: m.id }); }
      }
    }
    if ((a.cont || switchKey) && !/\s(-c|--continue)(\s|$)/.test(' ' + command + ' ')) command += ' --continue';   // back to the last conversation
    const envName = (a.env || p.env).trim();
    if (!key.nokey && !envName) { say(t('Не задана переменная окружения для ключа (поле у агента или у провайдера).'), true); return; }
    a.last = key.id; save(); renderAgents();
    const keyTxt = key.nokey ? t('без ключа') : `${key.label} ${key.hint}`;
    try {
      const lo = { cwd: a.cwd || undefined, command, tag: a.id, env: [...(key.nokey ? [] : [{ var: envName, key_id: key.id }]), ...extra], label: `${a.name}${a.name.includes(p.name) ? '' : ' · ' + p.name} · ${keyTxt}${a.lastModel && extra.length ? ' · ' + a.lastModel : ''}` };
      if (switchKey && await api.relaunch(lo)) { say(t('Ключ сменён в той же вкладке: {k}. Беседа продолжена (--continue).', { k: keyTxt })); return; }
      await api.launch(lo);
      if (modelNote && !extra.length) say(modelNote, true);
      say(key.nokey
        ? t('Запущено в новой вкладке: «{n}» · {p} · без ключа. Команда: {c}', { n: a.name, p: p.name, c: command })
        : t('Запущено в новой вкладке: «{n}» · {p} · ключ «{k}» ({h}). Ключ передан как {v}, в терминал и историю он не попадает. Команда: {c}', { n: a.name, p: p.name, k: key.label, h: key.hint, v: envName, c: command }));
    } catch (e) { say(tErr(String(e)), true); }
  }

  // providers OpenCode knows by this id (others would need its own config)
  const OC_KNOWN = new Set(['nvidia', 'groq', 'openrouter', 'google', 'zai', 'mistral', 'xai', 'cerebras', 'huggingface', 'cohere', 'opencode', 'kilo']);
  const AG_TYPES: [string, string, string][] = [
    ['opencode', t('OpenCode (модель берётся из ★ провайдера)'), 'opencode --standalone'], ['claude', 'Claude Code', 'claude'], ['codex', 'Codex', 'codex'], ['gemini', 'Gemini CLI', 'gemini'],
    ['custom', t('Своя команда (впишете сами)'), ''], ['shell', t('Без агента: просто PowerShell (только проверить, что ключ виден)'), 'pwsh'],
  ];
  const genCmd = (type: string | undefined, p: Prov) => {
    const ty = AG_TYPES.find(x => x[0] === type); if (!ty || type === 'custom') return undefined;
    return (type === 'opencode' && p.agentCmd ? p.agentCmd : ty[2]).replace('{oc}', ocId(p));
  };
  let helpOpen = false;
  const newAg = { open: false, prov: '', type: 'opencode', mode: 'fixed' as Mode };
  const ocId = (p: Prov) => (p.preset === CUSTOM ? p.id : p.preset);
  function newAgentForm() {
    const p = cfg.providers.find(x => x.id === newAg.prov) ?? cfg.providers[0];
    if (!p) return h('div', { class: 'ifield' }, t('Сначала добавьте провайдера и ключ.'));
    const ty = AG_TYPES.find(x => x[0] === newAg.type) ?? AG_TYPES[0];
    const cmd = genCmd(newAg.type, p) ?? '';
    const re = () => renderAgents();
    const step = (n: number, label: string, el: HTMLElement) => h('label', { class: 'pv-field' }, h('span', { class: 'pv-field-label' }, h('span', { class: 'pv-step-num' }, String(n)), label), el);
    return h('section', { class: 'pv-form' },
      h('div', { class: 'pv-form-steps' },
        step(1, t('Провайдер (откуда ключ и модель)'), pick<string>(p.id, cfg.providers.map(x => [x.id, `${x.name} · ${t('ключей: {n}', { n: x.keys.length })}`] as [string, string]), v => { newAg.prov = v; re(); })),
        step(2, t('Какой агент запускать'), pick<string>(newAg.type, AG_TYPES.map(x => [x[0], x[1]] as [string, string]), v => { newAg.type = v; re(); })),
        step(3, t('Как брать ключ'), pick<Mode>(newAg.mode, [['fixed', MODE.fixed], ['next', MODE.next], ['first', MODE.first]], v => { newAg.mode = v; re(); }))),
      h('div', { class: 'pv-summary' }, cmd
        ? t('Получится: команда {c}; ключ уйдёт агенту в переменную {v}. Если агент ждёт другую переменную, поменяете в его настройках.', { c: cmd, v: p.env || '—' })
        : t('Команду впишете в настройках агента после создания.')),
      h('div', { class: 'pv-form-actions' },
        pb(t('Создать агента'), () => {
          const a: Agent = { id: 'a' + Date.now().toString(36), name: `${ty[1].split(' (')[0]} · ${p.name}`, command: cmd, provider: p.id, env: p.env, mode: newAg.mode, models: 'main', type: newAg.type };
          cfg.agents.push(a); if (!cmd) agentOpen.add(a.id);
          newAg.open = false; save(); renderTop();
        }, '', 'pv-btn-primary'),
        pb(t('Отмена'), () => { newAg.open = false; renderTop(); })));
  }

  const MODE_S: Record<Mode, string> = { fixed: t('один ключ'), next: t('по кругу'), first: t('первый рабочий') };
  function renderAgents() {
    const rows = cfg.agents.map(a => {
      const p = cfg.providers.find(x => x.id === a.provider);
      const set = () => { save(); renderAgents(); };
      const txt = (label: string, v: string, on: (v: string) => void, ph = '') => field(label, input(v, on, ph));
      const keyOpts: [string, string][] = (p?.keys ?? []).map(k => [k.id, k.nokey ? t('без ключа') : `${k.label} (${k.hint})`]);
      const keyNow = a.keyId && keyOpts.some(([id]) => id === a.keyId) ? a.keyId : (p?.active ?? '');
      const rotInfo = p && a.mode !== 'fixed'
        ? h('div', { class: rotAllowed(p) ? 'ifield' : 'pv-warn' },
            rotAllowed(p) ? t('В ротации: {n} из {m} ключей. Отметка «в ротации» стоит у каждого ключа в карточке провайдера.', { n: p.keys.filter(k => !k.missing && k.rot !== false).length, m: p.keys.length })
              : (p.risk === 'high' ? '🔴 ' : '🟡 ') + t('Ротация у «{p}» не разрешена: отметьте «Понимаю риск» в карточке провайдера.', { p: p.name }))
        : null;
      const modelNow = a.type === 'opencode' && p ? (() => { try { return pickModel(a, p, p.keys.find(k => k.id === a.keyId) ?? p.keys[0] ?? ({ id: p.id + '.nokey' } as KeyRec)).id; } catch { return undefined; } })() : undefined;
      const group = (title: string, ...fields: (HTMLElement | null)[]) => h('div', { class: 'pv-agent-group' }, h('h4', { class: 'pv-group-title' }, title), h('div', { class: 'pv-group-fields' }, ...fields.filter(Boolean) as HTMLElement[]));
      const contCb = (() => { const cb = h('input', { type: 'checkbox', checked: !!a.cont }); cb.addEventListener('change', () => { a.cont = cb.checked; save(); }); return cb; })();
      const keyChecks = p && p.keys.length > 1 ? field(t('Ключи для ротации и «🔄 Сменить ключ» (отметьте нужные)'), h('div', { class: 'pv-keyscb' }, ...p.keys.filter(k => !k.missing).map(k => {
        const cb = h('input', { type: 'checkbox', checked: a.keyIds ? a.keyIds.includes(k.id) : k.rot !== false });
        cb.addEventListener('change', () => { const cur = new Set(a.keyIds ?? p.keys.filter(x => !x.missing && x.rot !== false).map(x => x.id)); if (cb.checked) cur.add(k.id); else cur.delete(k.id); a.keyIds = [...cur]; save(); renderAgents(); });
        return h('label', { class: 'icb' }, cb, ' ' + (k.nokey ? t('без ключа') : `${k.label} (${k.hint})`));
      }))) : null;
      const det = h('details', { class: 'pv-adv pv-agent-details' }, h('summary', {}, t('Настройки агента')),
        h('div', { class: 'pv-agent-settings' },
          group(t('Запуск'),
            txt(t('Название'), a.name, v => { a.name = v || a.name; set(); }),
            txt(t('Команда запуска (печатается в новой вкладке)'), a.command, v => { a.command = v; set(); }, 'opencode'),
            field(t('Какой агент'), pick<string>(a.type ?? 'custom', AG_TYPES.map(x => [x[0], x[1]] as [string, string]), v => { a.type = v; const g = genCmd(v, p ?? cfg.providers[0]); if (g !== undefined) a.command = g; set(); })),
            txt(t('Папка запуска (пусто: как у текущей вкладки)'), a.cwd ?? '', v => { a.cwd = v || undefined; save(); }),
            h('label', { class: 'icb pv-check', title: t('Добавляет --continue: агент (opencode, claude и др.) откроет последний разговор в этой папке, а не новый. Для opencode это то же, что opencode -c.') }, contCb, h('span', {}, t('Продолжить последний разговор (--continue)')))),
          group(t('Ключи'),
            field(t('Провайдер'), pick<string>(a.provider, cfg.providers.map(x => [x.id, x.name] as [string, string]), v => {
              const np = cfg.providers.find(x => x.id === v); const old = p;
              a.provider = v; a.keyId = undefined; a.last = undefined; a.lastModel = undefined;
              if (np) { a.env = np.env; const g = genCmd(a.type, np); if (g !== undefined) a.command = g; if (old && a.name.endsWith(old.name)) a.name = a.name.slice(0, -old.name.length) + np.name; }
              set(); })),
            txt(t('Переменная окружения для ключа'), a.env, v => { a.env = v; set(); }, p?.env ?? ''),
            field(t('Какой ключ'), pick<Mode>(a.mode, [['fixed', MODE.fixed], ['next', MODE.next], ['first', MODE.first]], v => { a.mode = v; set(); })),
            a.mode === 'fixed' && keyOpts.length ? field(t('Ключ'), pick<string>(keyNow, keyOpts, v => { a.keyId = v; set(); })) : null,
            rotInfo, keyChecks),
          group(t('Модель'),
            field(t('Какая модель ({model} в команде)'), pick<'main' | 'rotate'>(a.models ?? 'main', [['main', t('только основная ★')], ['rotate', t('основная и по кругу ● (следующая при каждом запуске)')]], v => { a.models = v; set(); })),
            modelNow ? h('div', { class: 'pv-field' }, h('span', { class: 'pv-field-label' }, t('Текущая модель')), h('code', { class: 'pv-mono pv-model-id' }, modelNow)) : null),
          h('div', { class: 'pv-agent-foot' }, h('span', { class: 'pv-section-meta' }, t('Изменения сохраняются автоматически.')),
            (() => { const d = twoClick(t('Удалить агента'), t('Точно удалить?'), () => { cfg.agents = cfg.agents.filter(x => x !== a); save(); renderAgents(); }); d.classList.add('pv-danger-text'); return d; })())));
      if (agentOpen.has(a.id)) det.setAttribute('open', '');
      det.addEventListener('toggle', () => { if (det.hasAttribute('open')) agentOpen.add(a.id); else agentOpen.delete(a.id); });
      return h('article', { class: 'pv-agent-card' },
        h('div', { class: 'pv-agent-main' },
          h('div', { class: 'pv-agent-info' },
            h('div', { class: 'pv-agent-name' }, a.name),
            h('div', { class: 'pv-meta-line' }, h('span', {}, p ? p.name : '⚠ ' + t('провайдер не найден')), sep(), h('span', {}, MODE_S[a.mode]),
              a.type === 'opencode' ? sep() : null, a.type === 'opencode' ? h('span', { class: 'pv-mono', title: t('Модель, с которой стартует агент (★ в карточке провайдера)') }, modelNow ?? t('не выбрана (★)')) : null),
            h('div', { class: 'pv-agent-cmd' }, a.command)),
          h('div', { class: 'pv-agent-actions' },
            (() => { const b = pb(t('Запустить'), () => void launchAgent(a), t('Проверит ключ и откроет новую вкладку: ключ уходит в переменную окружения этой вкладки'), 'pv-btn-primary'); b.prepend(ico(SV.play)); return b; })(),
            ibtn(SV.swap, () => void launchAgent(a, true), t('Сменить ключ: тот же агент перезапустится в своей вкладке со следующим ключом и продолжит беседу (--continue)'), 'pv-btn-icon pv-btn-icon-bordered'))),
        det);
    });
    agentsBox.replaceChildren(
      h('div', { class: 'pv-section-head' }, h('h3', { class: 'pv-section-title' }, t('Настроенные агенты')),
        h('span', { class: 'pv-section-meta pv-pool', title: t('В таком окне наверху слева постоянно написано: «Пул провайдеров: агент · провайдер · ключ»') }, ico(SV.keyRound), t('запуск из пула провайдеров'))),
      newAg.open ? newAgentForm() : '',
      (() => { const d = h('details', { class: 'pv-adv pv-help' }, h('summary', {}, t('Инструкция: как запускать агентов')),
          h('div', { class: 'ifield' }, t('Что делает пул. Он ничего не заменяет: открывает новую вкладку, кладёт ключ в переменную окружения и печатает команду запуска. Сам агент (OpenCode, Kilo Code, Claude Code, Gemini CLI, Cline, Codex) это отдельная программа на вашем компьютере.')),
          h('div', { class: 'ifield' }, t('Нужно ли ставить программу. Да, один раз. Если её нет, во вкладке будет «команда не найдена». Проверка: в обычной вкладке введите, например, kilo --version или cline --version. Как установить, написано на сайте программы (обычно npm install -g …). Пул устанавливать ничего не умеет.')),
          h('div', { class: 'ifield' }, t('Какой тип выбрать. «OpenCode» это готовая команда: модель берётся из ★ карточки провайдера. Для остальных программ (Kilo Code, Cline, Gemini и др.) выберите «Своя команда», создайте агента и впишите в его настройках имя программы, например kilo.')),
          h('div', { class: 'ifield' }, t('Переменная с ключом. Какую переменную читает программа, пул не знает. Если агент «не видит» ключ, поменяйте имя переменной в его настройках (у каждой программы своё, смотрите её документацию) или войдите в программе её собственной командой (например kilo auth).')),
          h('div', { class: 'ifield' }, t('Лимиты. Их считает провайдер по ключу (без ключа по IP), а не по программе. С одним ключом OpenCode и Kilo Code тратят одну и ту же квоту. Отдельная квота будет только у другого ключа.')),
          h('div', { class: 'ifield' }, t('Проверить, что ключ дошёл. Создайте агента «Без агента: просто PowerShell», запустите и введите $env:ИМЯ_ПЕРЕМЕННОЙ.Length: число длины ключа значит, что он есть в окружении. Сам ключ на экране не виден.')));
        if (helpOpen) d.setAttribute('open', ''); d.addEventListener('toggle', () => { helpOpen = d.hasAttribute('open'); }); return d; })(),
      ...(rows.length ? rows : [h('div', { class: 'ifield' }, t('Агентов пока нет. «+ Агент» создаёт запуск: команда + провайдер + ключ (один или ротация). В новой вкладке окно будет помечено «Пул провайдеров».'))]));
  }

  // ---------- import of keys from a .env / auth.json (read on the Rust side: the values never reach the page) ----------
  const imp = { open: false, path: '', rows: [] as { name: string; hint: string; target: string; on: boolean }[], msg: '' };
  async function scanFile() {
    cfg.importPath = imp.path; save();
    try {
      const es = await api.invoke<{ name: string; hint: string }[]>('key_scan_file', { path: imp.path });
      imp.rows = es.map(e => { const g = guessProvider(e.name); return { ...e, target: g, on: !!g }; });
      imp.msg = es.length ? '' : t('В файле не найдено ключей.');
    } catch (e) { imp.rows = []; imp.msg = tErr(String(e)); }
    renderTop();
  }
  async function importRows() {
    const res: string[] = []; let n = 0;
    for (const r of imp.rows) {
      if (!r.on || !r.target) continue;
      const pr = PRESETS.find(x => x.id === r.target); if (!pr) continue;
      let p = cfg.providers.find(x => x.preset === r.target);
      if (!p) { p = fromPreset(pr); cfg.providers.push(p); }
      if (p.keys.some(k => k.hint === r.hint)) { res.push(`${r.name}: ${t('уже есть у «{p}»', { p: p.name })}`); continue; }
      if (!canAdd(p)) { res.push(`${r.name}: ${t('пропущен: второй ключ у «{p}» не разрешён настройкой риска', { p: p.name })}`); continue; }
      const id = `${p.id}.${(Date.now() + n++).toString(36)}`;
      try {
        const hint = await api.invoke<string>('key_import_file', { path: imp.path, name: r.name, id });
        const rec: KeyRec = { id, label: r.name, hint };
        p.keys.push(rec); if (!p.active) p.active = id;
        renderCard(p); void checkKey(p, rec);
        res.push(`${r.name} → ${p.name}`);
      } catch (e) { res.push(`${r.name}: ${tErr(String(e))}`); }
    }
    save(); imp.open = false; imp.rows = []; renderTop(); renderCardsOrder(); say(res.join('\n'));
  }
  const renderCardsOrder = () => { for (const p of cfg.providers) renderCard(p); };

  // ---------- encrypted export / import of keys between computers (.mtkeys); encryption and the secrets stay on the Rust side ----------
  const xp = { mode: '' as '' | 'exp' | 'imp', path: '', pw: '', pw2: '', busy: false, msg: '', err: false, done: '' };
  async function openXp(mode: 'exp' | 'imp') {
    xp.mode = xp.mode === mode ? '' : mode; xp.done = ''; xp.pw = ''; xp.pw2 = ''; xp.msg = ''; xp.err = false;
    if (xp.mode === 'exp' && !xp.path) { try { xp.path = (await api.invoke<string>('downloads_dir')).replace(/[\\/]+$/, '') + '\\miniterm-keys.mtkeys'; } catch { /* typed by hand */ } }
    renderTop();
  }
  async function doExport() {
    if (xp.pw.length < 8) { xp.msg = t('Пароль короче 8 символов.'); xp.err = true; renderTop(); return; }
    if (xp.pw !== xp.pw2) { xp.msg = t('Пароли не совпадают.'); xp.err = true; renderTop(); return; }
    xp.busy = true; xp.done = ''; xp.msg = t('Шифрую…'); xp.err = false; renderTop();
    try {
      const ids = cfg.providers.flatMap(p => p.keys.filter(k => !k.nokey && !k.missing).map(k => k.id));
      const meta = JSON.stringify({ providers: cfg.providers.map(p => ({ ...p, keys: p.keys.map(k => ({ ...k, status: undefined })) })), agents: cfg.agents });
      const r = await api.invoke<{ n: number; path: string }>('keys_export', { ids, password: xp.pw, path: xp.path, meta }); const n = r.n; xp.path = r.path;
      xp.msg = t('Готово: {n} ключей в файле. Передайте файл, а пароль другим способом. После импорта удалите файл.', { n: String(n) }) + '\n' + t('Файл: {f}', { f: xp.path }); xp.done = xp.path; xp.err = false; xp.pw = ''; xp.pw2 = '';
    } catch (e) { xp.msg = tErr(String(e)); xp.err = true; }
    xp.busy = false; renderTop();
  }
  async function doImport() {
    xp.busy = true; xp.msg = t('Расшифровываю…'); xp.err = false; renderTop();
    try {
      const r = await api.invoke<{ meta: string; added: [string, string][]; kept: string[] }>('keys_import', { password: xp.pw, path: xp.path });
      const m = JSON.parse(r.meta || '{}') as { providers?: Prov[]; agents?: Agent[] };
      const hints = new Map(r.added); let addedP = 0, addedA = 0, skipped = 0;
      const cmds: string[] = [];
      for (const ip of Array.isArray(m.providers) ? m.providers : []) {
        if (!ip || typeof ip.id !== 'string' || !Array.isArray(ip.keys)) { skipped++; continue; }
        let p = cfg.providers.find(x => x.id === ip.id);
        if (!p) {
          // a card is built from OUR preset when the file names one: address, header and scheme (where a key is sent) never come from the file
          const pr = PRESETS.find(x => x.id === ip.preset);
          if (pr) p = { ...fromPreset(pr), id: ip.id, name: String(ip.name ?? pr.name), multiOk: !!ip.multiOk, rotOk: !!ip.rotOk, keys: pr.keyless ? [noKeyRec(ip.id)] : [] };
          else if (typeof ip.baseUrl === 'string' && /^https:\/\/[^\s@]+$/.test(ip.baseUrl) && !/[\r\n]/.test(String(ip.header) + String(ip.scheme))) p = { ...ip, keys: [], models: {}, active: '' };
          else { skipped++; continue; }
          if (!p.id.match(/^[A-Za-z0-9._-]{1,64}$/)) { skipped++; continue; }
          cfg.providers.push(p); addedP++;
        }
        for (const k of ip.keys) {
          if (!k || typeof k.id !== 'string' || p.keys.some(x => x.id === k.id)) continue;
          if (k.nokey) continue;
          const hint = hints.get(k.id);
          if (!hint) continue;     // only keys that were really written from this file join a card; a key that was already here stays where it was
          p.keys.push({ id: k.id, label: String(k.label ?? ''), hint, missing: false, rot: k.rot });
          if (ip.models?.[k.id]) p.models[k.id] = ip.models[k.id];
        }
        if (!p.active || !p.keys.some(k => k.id === p.active)) p.active = p.keys.find(k => k.id === ip.active)?.id ?? p.keys[0]?.id ?? '';
      }
      for (const a of Array.isArray(m.agents) ? m.agents : []) {
        if (!a || typeof a.id !== 'string' || typeof a.command !== 'string' || a.command.length > 500 || cfg.agents.some(x => x.id === a.id)) continue;
        if (a.env && !/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(String(a.env))) { skipped++; continue; }
        cfg.agents.push(a); addedA++; cmds.push(a.command);
      }
      save(); for (const p of cfg.providers) renderCard(p);
      xp.msg = t('Загружено: ключей {n}, провайдеров {p}, агентов {a}. Уже были и не тронуты: {k}. Теперь можно удалить файл.', { n: String(r.added.length), p: String(addedP), a: String(addedA), k: String(r.kept.length) })
        + (skipped ? '\n' + t('Пропущено записей с неверным видом: {s}.', { s: String(skipped) }) : '') + (cmds.length ? '\n' + t('Загружены команды агентов, проверьте их: {c}', { c: cmds.join(' | ') }) : '');
      xp.err = false; xp.pw = '';
      void checkAll();
    } catch (e) { xp.msg = tErr(String(e)); xp.err = true; }
    xp.busy = false; renderTop();
  }

  async function checkAll() {
    await Promise.all(cfg.providers.map(async p => { for (const k of p.keys) await checkKey(p, k); }));
  }

  void (async () => {
    try {
      const txt = await api.invoke<string>('store_read', { name: STORE });
      if (txt) { const j = JSON.parse(txt) as { providers: Prov[]; agents?: Agent[]; importPath?: string }; cfg.providers = j.providers ?? []; cfg.agents = j.agents ?? []; cfg.importPath = j.importPath; }
    } catch { /* first run */ }
    // newer preset facts (no-key mode, approved models, limits) reach cards saved earlier; nothing the owner typed is overwritten
    for (const p of cfg.providers) {
      const pr = PRESETS.find(x => x.id === p.preset); if (!pr) continue;
      // facts about the provider (not typed by the owner) follow the preset, so a corrected list reaches saved cards
      p.keyless = pr.keyless; p.client = pr.client; p.pref = pr.pref; p.guard = pr.guard; p.limits = pr.limits; p.agentCmd = pr.agentCmd; p.note = pr.note;
      if (pr.keyless && !p.keys.some(k => k.nokey)) { p.keys.unshift(noKeyRec(p.id)); if (!p.active) p.active = p.id + '.nokey'; }
    }
    // this OpenCode version has no -m for the interactive client (only `opencode run -m`): older agents get the plain command
    for (const a of cfg.agents) if (/^opencode -m \S*\{model\}$/.test(a.command.trim())) { a.command = 'opencode --standalone'; a.type = a.type ?? 'opencode'; }
    // the background OpenCode service ignores the variables of a new client (key and model): its own private server takes them
    for (const a of cfg.agents) if (a.command.trim() === 'opencode') { a.command = 'opencode --standalone'; a.type = a.type ?? 'opencode'; }
    // the secret is the truth: a key deleted from the Windows store outside MiniTerm shows as missing
    // all lookups at once (they are independent reads of the Windows store) instead of one after another
    await Promise.all(cfg.providers.flatMap(p => p.keys.filter(k => !k.nokey).map(async k => {
      const hint = await api.invoke<string | null>('key_hint', { id: k.id }).catch(() => null);
      if (hint) { k.hint = hint; k.missing = false; } else k.missing = true;
    })));
    for (const p of cfg.providers) renderCard(p);
    renderTop();
    void checkAll();     // a quiet ping on opening: which keys work right now
  })();
}
