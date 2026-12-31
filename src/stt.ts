// Voice input: record from the microphone (WAV 16 kHz mono), send to a speech-recognition provider, insert the text into the terminal.
// Providers: OpenAI-compatible /audio/transcriptions (Groq, OpenAI, Mistral, any local server). Several accounts per provider,
// rotation / fallback on limits. API keys live in the Windows Credential Manager (never in localStorage).
import { invoke } from '@tauri-apps/api/core';
import { t, tErr } from './i18n';
import { ic } from './icons';

export type Prov = 'local' | 'groq' | 'openai' | 'mistral' | 'cloudflare' | 'azure' | 'custom';
type Acc = { id: string; prov: Prov; label: string; model: string; base: string; on: boolean; hide?: boolean };
type Lng = 'auto' | 'uk' | 'ru' | 'en';
type Cfg = {
  accs: Acc[]; strategy: 'fallback' | 'rotate'; lang: Lng; primary: 'uk' | 'ru' | 'en';
  vocab: string; repl: string; fillers: boolean; trail: boolean; dev: string;
  hk: string; hkLang: string; hkMode: 'toggle' | 'hold'; focusStart: boolean;
};

const KEY = 'miniterm.stt.v1';
const PROVS: Record<Prov, { name: string; base: string; model: string; models: string[]; hint: string }> = {
  local: { name: 'Локально (TinyASR)', base: '', model: 'en-ru-uk', models: [], hint: 'Работает на этом компьютере: без ключа, без лимитов, звук никуда не уходит' },
  groq: { name: 'Groq', base: 'https://api.groq.com/openai/v1', model: 'whisper-large-v3', models: ['whisper-large-v3', 'whisper-large-v3-turbo'], hint: 'console.groq.com → API Keys' },
  openai: { name: 'OpenAI', base: 'https://api.openai.com/v1', model: 'whisper-1', models: ['whisper-1', 'gpt-4o-mini-transcribe', 'gpt-4o-transcribe'], hint: 'platform.openai.com → API keys' },
  mistral: { name: 'Mistral (Voxtral)', base: 'https://api.mistral.ai/v1', model: 'voxtral-mini-latest', models: ['voxtral-mini-latest'], hint: 'console.mistral.ai → API keys' },
  cloudflare: { name: 'Cloudflare Workers AI', base: '', model: '@cf/openai/whisper-large-v3-turbo', models: ['@cf/openai/whisper-large-v3-turbo', '@cf/openai/whisper'], hint: 'dash.cloudflare.com → Workers AI: Account ID + API Token (10 000 Neurons/день бесплатно)' },
  azure: { name: 'Azure AI Speech', base: '', model: 'fast-transcription', models: ['fast-transcription'], hint: 'portal.azure.com → Speech: имя ресурса (или регион) + ключ (F0: 5 ч/мес)' },
  custom: { name: 'Свой сервер (OpenAI-совместимый)', base: 'http://127.0.0.1:8080/v1', model: 'whisper-1', models: [], hint: 'whisper.cpp server, faster-whisper-server, LocalAI…' },
};
const MNOTE: Record<string, string> = {
  'whisper-large-v3': 'точнее', 'whisper-large-v3-turbo': 'быстрее, но чаще теряет слова',
  'gpt-4o-transcribe': 'точнее, платная', 'gpt-4o-mini-transcribe': 'дешевле, платная', 'whisper-1': 'классика',
};
const LNAME: Record<string, string> = { ukrainian: 'uk', russian: 'ru', english: 'en', belarusian: 'be', polish: 'pl', bulgarian: 'bg', german: 'de' };
const LCF: Record<string, string> = { uk: 'uk', ru: 'ru', en: 'en' };
const LAZ: Record<string, string> = { uk: 'uk-UA', ru: 'ru-RU', en: 'en-US' };
const LCYCLE: Lng[] = ['auto', 'uk', 'ru', 'en'];

const cfg: Cfg = { accs: [], strategy: 'fallback', lang: 'uk', primary: 'uk', vocab: '', repl: '', fillers: true, trail: true, dev: '', hk: 'Ctrl+Alt+D', hkLang: 'Ctrl+Alt+L', hkMode: 'toggle', focusStart: false };
try { Object.assign(cfg, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* ignore */ }
if (!(cfg as unknown as { m1?: boolean }).m1) { // one-time: the default Groq model became the more accurate whisper-large-v3
  for (const a of cfg.accs) if (a.prov === 'groq' && a.model === 'whisper-large-v3-turbo') a.model = 'whisper-large-v3';
  (cfg as unknown as { m1?: boolean }).m1 = true;
}
if (cfg.accs.some(a => (a.prov as string) === 'gemini')) { // Google Gemini was removed: drop its accounts and keys
  for (const a of cfg.accs) if ((a.prov as string) === 'gemini') void invoke('db_cred_del', { id: 'stt-' + a.id }).catch(() => { /* ignore */ });
  cfg.accs = cfg.accs.filter(a => (a.prov as string) !== 'gemini');
}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch { /* ignore */ } };
const uid = () => Math.random().toString(36).slice(2, 10);

// ---------- recording ----------
let stream: MediaStream | null = null, actx: AudioContext | null = null, node: ScriptProcessorNode | null = null;
let chunks: Float32Array[] = [];
let rate = 16000, startedAt = 0, tick = 0;
let state: 'idle' | 'start' | 'rec' | 'busy' = 'idle'; // start = the microphone is being opened
let holdReleased = false; // the key came up before the recording had started

async function openMic(): Promise<MediaStream> {
  if (cfg.dev) { try { return await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: cfg.dev }, channelCount: 1 } }); } catch { /* the device is gone -> default */ } }
  return navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false } }); // no playback to cancel: opens faster
}

async function startRec() {
  actx = new AudioContext({ sampleRate: 16000 }); // created inside the click, before the permission prompt (autoplay policy)
  try { stream = await openMic(); } catch (e) { void actx.close(); actx = null; throw e; }
  if (actx.state !== 'running') await actx.resume();
  rate = actx.sampleRate;
  const src = actx.createMediaStreamSource(stream);
  node = actx.createScriptProcessor(4096, 1, 1);
  chunks = [];
  node.onaudioprocess = e => { chunks.push(new Float32Array(e.inputBuffer.getChannelData(0))); };
  src.connect(node); node.connect(actx.destination); // the output stays silent (we never write to it)
  startedAt = Date.now();
}
function stopRec(): Float32Array {
  try { node?.disconnect(); } catch { /* ignore */ }
  stream?.getTracks().forEach(x => x.stop());
  void actx?.close();
  node = null; stream = null; actx = null;
  let n = 0; for (const c of chunks) n += c.length;
  const out = new Float32Array(n); let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  chunks = [];
  return out;
}
function toWav16k(pcm: Float32Array): Uint8Array {
  let d = pcm;
  if (rate !== 16000) { // linear resampling if the browser ignored the requested rate
    const k = rate / 16000, n = Math.floor(pcm.length / k); d = new Float32Array(n);
    for (let i = 0; i < n; i++) { const p = i * k, a = Math.floor(p), f = p - a; d[i] = pcm[a] * (1 - f) + (pcm[a + 1] ?? pcm[a]) * f; }
  }
  const buf = new ArrayBuffer(44 + d.length * 2), v = new DataView(buf);
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + d.length * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, d.length * 2, true);
  for (let i = 0; i < d.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i])) * 0x7fff, true);
  return new Uint8Array(buf);
}
const toB64 = (u: Uint8Array) => new Promise<string>((res, rej) => {
  const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] ?? ''); r.onerror = () => rej(r.error); r.readAsDataURL(new Blob([u as BlobPart]));
});
const rms = (a: Float32Array) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += a[i] * a[i]; return Math.sqrt(s / Math.max(1, a.length / 4)); };

// ---------- providers ----------
const cool = new Map<string, number>(); // account id -> do not use until (ms)
const lastMsg = new Map<string, string>();
const hintEls = new Map<string, HTMLElement>(); // the status line under each account card (updated live)
const hintText = (a: Acc) => PROVS[a.prov].hint + (lastMsg.get(a.id) ? ' · ' + lastMsg.get(a.id) : '');
function setMsg(a: Acc, m: string) { lastMsg.set(a.id, m); const e = hintEls.get(a.id); if (e?.isConnected) e.textContent = hintText(a); }
let rr = 0;

/** A reference, not the key: Rust puts the saved key in when it makes the request (stt_post), so the key never reaches the page. */
async function keyOf(a: Acc): Promise<string> { return (await invoke<boolean>('db_cred_has', { id: 'stt-' + a.id })) ? `{{cred:stt-${a.id}}}` : ''; }

async function candidates(): Promise<Acc[]> {
  const on: Acc[] = [];
  for (const a of cfg.accs) { // accounts without a key are skipped (a local server may need none)
    if (!a.on) continue;
    if (a.prov !== 'custom' && a.prov !== 'local' && !(await invoke<boolean>('db_cred_has', { id: 'stt-' + a.id }))) { setMsg(a, '— ' + t('нет ключа, пропущен')); continue; }
    on.push(a);
  }
  if (!on.length) return [];
  let list = on;
  if (cfg.strategy === 'rotate') { const s = rr++ % on.length; list = [...on.slice(s), ...on.slice(0, s)]; }
  const now = Date.now();
  const ok = list.filter(a => (cool.get(a.id) ?? 0) <= now);
  return ok.length ? ok : list;
}

const vocabPrompt = () => cfg.vocab.split(/\r?\n/).map(x => x.trim()).filter(Boolean).join(', ').slice(0, 800);

async function callOpenAi(a: Acc, key: string, b64: string, lang: string): Promise<{ text: string; lang: string }> {
  const base = (a.base || PROVS[a.prov].base).replace(/\/+$/, '');
  const fields: [string, string][] = [['model', a.model || PROVS[a.prov].model], ['temperature', '0']];
  if (!/gpt-4o/.test(a.model)) fields.push(['response_format', 'verbose_json']);
  if (lang) fields.push(['language', lang]);
  const p = vocabPrompt(); if (p) fields.push(['prompt', p]);
  const headers: [string, string][] = key ? [['Authorization', 'Bearer ' + key]] : [];
  const [status, body] = await invoke<[number, string]>('stt_post', { req: { url: base + '/audio/transcriptions', headers, fields, audio_b64: b64, file_name: 'speech.wav', timeout_s: 30 } });
  if (status < 200 || status >= 300) throw new Error(`HTTP ${status}: ${body.slice(0, 200)}`);
  let j: { text?: string; language?: string };
  try { j = JSON.parse(body); } catch { return { text: body, lang: '' }; }
  const l = (j.language ?? '').toLowerCase();
  return { text: j.text ?? '', lang: LNAME[l] ?? l.slice(0, 2) };
}

/** Cloudflare Workers AI: JSON with base64 audio; the Account ID is kept in `base`. */
async function callCloudflare(a: Acc, key: string, b64: string, lang: string): Promise<{ text: string; lang: string }> {
  const acct = a.base.trim();
  if (!acct) throw new Error(t('укажите Account ID'));
  const body: Record<string, string> = { audio: b64, task: 'transcribe' };
  if (lang && LCF[lang]) body.language = LCF[lang];
  const p = vocabPrompt(); if (p) body.initial_prompt = p;
  const r = await invoke<{ status: number; body: string }>('http_request', {
    req: { method: 'POST', url: `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(acct)}/ai/run/${a.model || PROVS.cloudflare.model}`, headers: [['Content-Type', 'application/json'], ['Authorization', 'Bearer ' + key]], body: JSON.stringify(body), insecure: false, follow: false, timeout_s: 30 },
  });
  if (r.status < 200 || r.status >= 300) throw new Error(`HTTP ${r.status}: ${r.body.slice(0, 200)}`);
  const j = JSON.parse(r.body) as { result?: { text?: string; transcription_info?: { language?: string } } };
  return { text: j.result?.text ?? '', lang: (j.result?.transcription_info?.language ?? '').toLowerCase().slice(0, 2) };
}

/** Azure AI Speech Fast Transcription (multipart: audio + definition); `base` = resource name, region or full host. */
async function callAzure(a: Acc, key: string, b64: string, lang: string): Promise<{ text: string; lang: string }> {
  const h = a.base.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!h) throw new Error(t('укажите имя ресурса Azure'));
  const host = h.includes('.') ? h : `${h}.cognitiveservices.azure.com`;
  const locales = lang && LAZ[lang] ? [LAZ[lang]] : [LAZ[cfg.primary], ...Object.values(LAZ).filter(x => x !== LAZ[cfg.primary])];
  const [status, body] = await invoke<[number, string]>('stt_post', { req: { url: `https://${host}/speechtotext/transcriptions:transcribe?api-version=2025-10-15`, headers: [['Ocp-Apim-Subscription-Key', key]], fields: [['definition', JSON.stringify({ locales })]], audio_b64: b64, file_name: 'speech.wav', file_field: 'audio', timeout_s: 30 } });
  if (status < 200 || status >= 300) throw new Error(`HTTP ${status}: ${body.slice(0, 200)}`);
  const j = JSON.parse(body) as { combinedPhrases?: { text?: string }[]; phrases?: { text?: string; locale?: string }[] };
  const text = (j.combinedPhrases ?? []).map(x => x.text ?? '').join(' ').trim() || (j.phrases ?? []).map(x => x.text ?? '').join(' ').trim();
  return { text, lang: '' };
}

async function callAcc(a: Acc, b64: string): Promise<string> {
  if (a.prov === 'local') { // the optional program on this computer: one language per recording, so «Auto» means the main one
    const [base, token] = await invoke<[string, string]>('local_stt_url');
    return (await callOpenAi({ ...a, base }, token, b64, cfg.lang === 'auto' ? cfg.primary : cfg.lang)).text;
  }
  const key = await keyOf(a);
  if (!key && a.prov !== 'custom') throw new Error(t('нет ключа'));
  const run = (l: string) => a.prov === 'cloudflare' ? callCloudflare(a, key, b64, l) : a.prov === 'azure' ? callAzure(a, key, b64, l) : callOpenAi(a, key, b64, l);
  if (cfg.lang !== 'auto') return (await run(cfg.lang)).text;
  const r = await run('');
  if (r.lang && !['uk', 'ru', 'en'].includes(r.lang)) return (await run(cfg.primary)).text; // detected something unexpected -> the main language
  return r.text;
}

async function recognize(b64: string): Promise<{ text: string; acc: Acc }> {
  const list = await candidates();
  if (!list.length) throw new Error(t('Нет аккаунта с ключом (⚙ → Диктовка)'));
  let last = '';
  for (const a of list) {
    try {
      const text = await callAcc(a, b64);
      setMsg(a, '✓ ' + new Date().toLocaleTimeString() + ' · ' + t('использован'));
      cool.delete(a.id);
      return { text, acc: a };
    } catch (e) {
      const m = String((e as Error)?.message ?? e);
      last = `${a.label || PROVS[a.prov].name}: ${m}`;
      setMsg(a, '✗ ' + m.slice(0, 120));
      cool.set(a.id, Date.now() + (/ 429/.test(m) ? 60000 : /HTTP 40[13]|нет ключа|no key/.test(m) ? 600000 : 15000));
    }
  }
  throw new Error(last);
}

// ---------- text post-processing ----------
const FILL = /(?<![\p{L}\p{N}])(?:э+[-–]?э*|е-е(?:-е)*|м-м(?:-м)*|эм+|ем|хм+|uh+m*|um+|hm+)(?![\p{L}\p{N}])[,.]?\s*/giu;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function post(raw: string): string {
  let s = raw.trim();
  if (cfg.fillers) s = s.replace(FILL, ' ');
  for (const line of cfg.repl.split(/\r?\n/)) {
    const m = line.split(/\s*(?:=>|->|→)\s*/);
    if (m.length < 2 || !m[0].trim()) continue;
    try { s = s.replace(new RegExp('(?<![\\p{L}\\p{N}])' + esc(m[0].trim()) + '(?![\\p{L}\\p{N}])', 'giu'), m.slice(1).join('→').trim()); } catch { /* bad line */ }
  }
  return s.replace(/[ \t]{2,}/g, ' ').trim();
}

// ---------- the header button ----------
export type SttDeps = { insert: (text: string) => void; focus: () => void };
let deps: SttDeps; let $btn: HTMLButtonElement; let flash = '';

/** The button's parts are created once and only updated: replacing them on every tick swallowed clicks
 *  (the pressed element was gone before the mouse button came up). */
let $lang: HTMLElement, $time: HTMLElement, $flash: HTMLElement;
function build() {
  $btn.innerHTML = ic('mic', 14);
  const part = (cls: string) => { const x = document.createElement('span'); x.className = cls; $btn.append(x); return x; };
  $lang = part('k'); $time = part('m'); $flash = part('m');
  $lang.onclick = ev => { ev.stopPropagation(); cycleLang(); };
  $lang.onmousedown = ev => { ev.preventDefault(); ev.stopPropagation(); };
}
function draw() {
  $lang.textContent = cfg.lang === 'auto' ? 'AUTO' : cfg.lang.toUpperCase();
  $lang.title = t('Язык диктовки — клик переключит') + (cfg.hkLang ? ` (${cfg.hkLang})` : '');
  const part = (x: HTMLElement, text: string) => { if (x.textContent !== text) x.textContent = text; x.style.display = text ? '' : 'none'; };
  const s = state === 'rec' ? Math.floor((Date.now() - startedAt) / 1000) : state === 'busy' ? Math.floor((Date.now() - busyAt) / 1000) : 0;
  part($time, state === 'rec' ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : state === 'idle' ? '' : s >= 3 ? `… ${s} ${t('с')}` : '…');
  part($flash, flash);
  $btn.classList.toggle('on', state === 'rec');
  $btn.classList.toggle('busy', state === 'busy' || state === 'start');
  $btn.classList.toggle('err', !!flash && flash.startsWith('⚠'));
  const hk = cfg.hk ? ` (${cfg.hk})` : '';
  $btn.title = state === 'rec' ? t('Идёт запись — клик остановит и распознает (Esc — отмена)') : state === 'busy' ? t('Распознаю… (Esc после 3 секунд — отменить)') : state === 'start' ? t('Открываю микрофон — говорите, когда кнопка загорится') : t('Голосовой ввод') + hk + ': ' + t('клик — запись, второй клик — вставить текст');
  if (flash) $btn.title = flash;
}
function say(msg: string, ms = 4000) { flash = msg; draw(); window.setTimeout(() => { if (flash === msg) { flash = ''; draw(); } }, ms); }
function cycleLang() { cfg.lang = LCYCLE[(LCYCLE.indexOf(cfg.lang) + 1) % LCYCLE.length]; save(); draw(); }

/** Recognition in progress: since when, and its number (a cancelled one is ignored when its answer arrives). */
let busyAt = 0, job = 0;
/** Dictation steps and how long they took go to hang.log: the evidence when it "does not react". Never text or keys. */
const note = (s: string) => { void invoke('js_beat', { note: 'dictation: ' + s }).catch(() => {}); };
function giveUp() {
  note(`cancelled after ${Date.now() - busyAt} ms of recognition`);
  job++; clearInterval(tick); state = 'idle'; say(t('Распознавание отменено')); deps.focus();
}

async function toggle() {
  if (state === 'busy' || state === 'start') return;
  if (state === 'idle') {
    if (!cfg.accs.some(x => x.on)) { say('⚠ ' + t('Не добавлен ни один аккаунт (⚙ → Диктовка)'), 8000); return; }
    if (cfg.focusStart) deps.focus();
    state = 'start'; draw(); // instant feedback: opening the microphone takes a moment
    const t0 = Date.now();
    try { await startRec(); note(`microphone opened in ${Date.now() - t0} ms`); state = 'rec'; flash = ''; tick = window.setInterval(draw, 500); draw(); if (holdReleased && cfg.hkMode === 'hold') { holdReleased = false; void toggle(); } }
    catch (e) { note(`microphone failed after ${Date.now() - t0} ms`); state = 'idle'; say('⚠ ' + t('нет доступа к микрофону') + ': ' + String((e as Error)?.message ?? e), 6000); }
    return;
  }
  clearInterval(tick);
  const pcm = stopRec();
  state = 'busy'; busyAt = Date.now(); tick = window.setInterval(draw, 500); draw();
  const mine = ++job;
  note(`stopped, ${(pcm.length / rate).toFixed(1)} s of sound`);
  try {
    const lv = rms(pcm), secs = pcm.length / rate;
    if (secs < 0.4 || lv < 0.0008) { say(t('Тишина — ничего не записано') + ` (${secs.toFixed(1)} с, ${lv.toFixed(4)})`, 8000); return; }
    const b64 = await toB64(toWav16k(pcm));
    const { text, acc } = await recognize(b64);
    if (mine !== job) return;
    note(`recognized in ${Date.now() - busyAt} ms (${acc.prov})`);
    const out = post(text);
    if (!out) { say(t('Речь не распознана')); return; }
    deps.insert(out + (cfg.trail ? ' ' : ''));
    say('✓ ' + (acc.label || PROVS[acc.prov].name), 2500);
  } catch (e) { if (mine === job) { note(`failed after ${Date.now() - busyAt} ms`); say('⚠ ' + tErr(e), 8000); } }
  finally { if (mine === job) { clearInterval(tick); state = 'idle'; draw(); deps.focus(); } }
}
function cancel() { if (state !== 'rec') return; clearInterval(tick); stopRec(); state = 'idle'; draw(); }

// hotkeys: "Ctrl+Alt+D", "F9", ... (matched by physical key, so they work in any keyboard layout)
const keyName = (e: KeyboardEvent) => e.code.startsWith('Key') ? e.code.slice(3) : e.code.startsWith('Digit') ? e.code.slice(5) : e.code;
const isMod = (c: string) => /^(Control|Alt|Shift|Meta|OS)(Left|Right)?$/.test(c);
function comboOf(e: KeyboardEvent): string {
  return [e.ctrlKey ? 'Ctrl' : '', e.altKey ? 'Alt' : '', e.shiftKey ? 'Shift' : '', e.metaKey ? 'Win' : '', keyName(e)].filter(Boolean).join('+');
}
function hit(e: KeyboardEvent, combo: string): boolean {
  if (!combo || isMod(e.code)) return false;
  return comboOf(e) === combo;
}
const mainKey = (combo: string) => combo.split('+').pop() ?? '';

export function initStt(d: SttDeps) {
  deps = d;
  $btn = document.getElementById('btnStt') as HTMLButtonElement;
  $btn.onmousedown = ev => ev.preventDefault();
  $btn.onclick = () => void toggle();
  build();
  window.addEventListener('keydown', e => {
    if ((e.target as HTMLElement | null)?.dataset?.sttKey) return; // a hotkey field is being edited
    if (hit(e, cfg.hk)) {
      e.preventDefault(); e.stopPropagation();
      if (e.repeat) return;
      if (cfg.hkMode === 'hold') { if (state === 'idle') { holdReleased = false; void toggle(); } } else void toggle();
    } else if (hit(e, cfg.hkLang)) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) cycleLang(); }
    else if (e.key === 'Escape' && state === 'rec') { e.preventDefault(); e.stopPropagation(); cancel(); }
    // a slow server: after 3 s Esc gives up waiting (earlier it stays the terminal's own Esc)
    else if (e.key === 'Escape' && state === 'busy' && Date.now() - busyAt > 3000) { e.preventDefault(); e.stopPropagation(); giveUp(); }
  }, true);
  window.addEventListener('keyup', e => {
    if (cfg.hkMode === 'hold' && keyName(e) === mainKey(cfg.hk)) { e.preventDefault(); e.stopPropagation(); if (state === 'rec') void toggle(); else holdReleased = true; }
  }, true);
  draw();
}

// ---------- settings tab ----------
function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e;
}
function lab(title: string, ctl: HTMLElement, note = ''): HTMLElement {
  const l = el('label'); l.append(el('span', 'lbl2', title), ctl); if (note) l.append(el('span', 'dimtxt', note)); return l;
}

export function mountSttSettings(host: HTMLElement) {
  const draw2 = () => {
    host.replaceChildren();
    host.append(micTest());
    host.append(el('div', 'dimtxt', t('Нажмите кнопку микрофона в шапке (или Ctrl+Alt+D), говорите, нажмите ещё раз — текст вставится в терминал. Ключи хранятся в диспетчере учётных данных Windows. Если у одного провайдера несколько аккаунтов, при лимите (429) включается следующий.')));

    const list = el('div'); list.style.cssText = 'display:flex;flex-direction:column;gap:8px';
    for (const a of cfg.accs) {
      const card = el('div', 'card'); card.style.cssText = 'flex-direction:column;align-items:stretch;gap:6px';
      const top = el('div', 'row2');
      const on = el('input'); on.type = 'checkbox'; on.checked = a.on; on.onchange = () => { a.on = on.checked; save(); };
      const name = el('input', 'field'); name.value = a.label; name.placeholder = t('Название (например, Groq · личный)'); name.oninput = () => { a.label = name.value; save(); };
      const del = el('button', 'btn', '✕'); del.title = t('Удалить аккаунт'); del.onclick = () => { void invoke('db_cred_del', { id: 'stt-' + a.id }); cfg.accs = cfg.accs.filter(x => x !== a); save(); draw2(); };
      const folded = a.hide ?? cfg.accs.length > 3; // never toggled by hand: collapsed automatically when there are more than 3 accounts
      const fold = el('button', 'btn', folded ? '▸' : '▾'); fold.title = t('Свернуть / развернуть настройки аккаунта');
      fold.onclick = () => { a.hide = !folded; save(); draw2(); };
      top.append(fold, on, el('b', '', PROVS[a.prov].name), name, del);
      if (!a.on) card.style.opacity = '0.6';
      const g = el('div', 'grid2');
      const presets = PROVS[a.prov].models;
      const model = el('input', 'field mono'); model.value = a.model; model.oninput = () => { a.model = model.value.trim(); save(); };
      const sel = el('select', 'field mono');
      for (const m of presets) { const o = el('option'); o.value = m; o.textContent = m + (MNOTE[m] ? ' — ' + t(MNOTE[m]) : ''); sel.append(o); }
      { const o = el('option'); o.value = '__other'; o.textContent = t('Другая модель…'); sel.append(o); }
      const mbox = el('div'); mbox.style.cssText = 'display:flex;flex-direction:column;gap:4px;min-width:0';
      const syncModel = () => { const inList = presets.includes(a.model); sel.value = inList ? a.model : '__other'; model.hidden = inList && presets.length > 0; model.value = a.model; };
      sel.onchange = () => { if (sel.value === '__other') { model.hidden = false; model.focus(); } else { a.model = sel.value; save(); syncModel(); } };
      if (presets.length) mbox.append(sel);
      mbox.append(model); syncModel();
      const key = el('input', 'field mono'); key.type = 'password'; key.autocomplete = 'off'; key.placeholder = a.prov === 'custom' ? t('ключ (если нужен)') : t('API-ключ');
      void invoke<boolean>('db_cred_has', { id: 'stt-' + a.id }).then(h => { if (h) key.placeholder = '•••••••• ' + t('сохранён'); });
      key.onchange = () => { void invoke('key_unbind', { id: 'stt-' + a.id }).catch(() => {}); void invoke('db_cred_set', { id: 'stt-' + a.id, secret: key.value.trim() }).then(() => { key.value = ''; key.placeholder = '•••••••• ' + t('сохранён'); cool.delete(a.id); }).catch(e => { key.placeholder = tErr(e); }); };
      g.append(lab(t('Модель'), mbox), lab(t('Ключ'), key));
      if (a.prov === 'local') g.replaceChildren(); // nothing to set up: no key, one model
      card.prepend(top, g);
      if (a.prov === 'custom' || a.prov === 'cloudflare' || a.prov === 'azure') {
        const b = el('input', 'field mono'); b.value = a.base; b.oninput = () => { a.base = b.value.trim(); save(); void invoke('key_unbind', { id: 'stt-' + a.id }).catch(() => {}); };
        if (a.prov === 'cloudflare') b.placeholder = '32-символьный Account ID'; else if (a.prov === 'azure') b.placeholder = 'my-speech или westeurope';
        let bw: HTMLElement = b;
        if (a.prov === 'cloudflare') { // the Account ID is semi-secret: hidden until the eye is pressed
          b.type = 'password'; b.autocomplete = 'off';
          const eye = el('button', 'btn', '👁'); eye.title = t('Показать / скрыть');
          eye.onclick = () => { b.type = b.type === 'password' ? 'text' : 'password'; };
          const w = el('div', 'row2'); w.append(b, eye); bw = w;
        }
        card.append(lab(t(a.prov === 'custom' ? 'Адрес API' : a.prov === 'cloudflare' ? 'Account ID' : 'Имя ресурса / регион'), bw));
      }
      const hint = el('div', 'dimtxt', hintText(a)); hintEls.set(a.id, hint); card.append(hint);
      if (folded) for (const c of Array.from(card.children)) if (c !== top) (c as HTMLElement).style.display = 'none'; // not `hidden`: .grid2 / .card set display and override the attribute
      list.append(card);
    }
    host.append(list);
    host.append(localBox(draw2));

    const add = el('div', 'row2');
    const sel = el('select', 'field'); for (const [id, p] of Object.entries(PROVS)) { if (id === 'local') continue; const o = el('option'); o.value = id; o.textContent = t(p.name); sel.append(o); }
    const addBtn = el('button', 'btn primary', t('+ Добавить аккаунт'));
    addBtn.onclick = () => {
      const prov = sel.value as Prov, n = cfg.accs.filter(x => x.prov === prov).length + 1;
      cfg.accs.push({ id: uid(), prov, label: `${PROVS[prov].name.split(' ')[0]} ${n}`, model: PROVS[prov].model, base: prov === 'custom' ? PROVS.custom.base : '', on: true, hide: false }); // a just-added account stays open save(); draw2();
    };
    add.append(sel, addBtn); host.append(add);

    const strat = el('select', 'field');
    for (const [v, l] of [['fallback', 'По порядку: следующий аккаунт — только при ошибке или лимите'], ['rotate', 'По кругу: каждая диктовка идёт с очередного аккаунта']] as const) { const o = el('option'); o.value = v; o.textContent = t(l); strat.append(o); }
    strat.value = cfg.strategy; strat.onchange = () => { cfg.strategy = strat.value as Cfg['strategy']; save(); };
    host.append(lab(t('Несколько аккаунтов'), strat));

    const lg = el('div', 'grid2');
    const ls = el('select', 'field'); for (const [v, l] of [['uk', 'Українська'], ['ru', 'Русский'], ['en', 'English'], ['auto', 'Авто']]) { const o = el('option'); o.value = v; o.textContent = l === 'Авто' ? t('Авто (определять язык)') : l; ls.append(o); }
    ls.value = cfg.lang; ls.onchange = () => { cfg.lang = ls.value as Lng; save(); draw(); };
    const ps = el('select', 'field'); for (const [v, l] of [['uk', 'Українська'], ['ru', 'Русский'], ['en', 'English']]) { const o = el('option'); o.value = v; o.textContent = l; ps.append(o); }
    ps.value = cfg.primary; ps.onchange = () => { cfg.primary = ps.value as Cfg['primary']; save(); };
    lg.append(lab(t('Говорю'), ls, t('Явный язык работает точнее «Авто»; переключать — Ctrl+Alt+L или клик по метке языка на кнопке')), lab(t('Основной язык'), ps, t('В режиме «Авто»: если распознан посторонний язык, фраза переделывается на основном')));
    host.append(lg);

    const voc = el('textarea', 'field mono'); voc.rows = 4; voc.style.height = 'auto'; voc.style.padding = '6px 8px'; voc.value = cfg.vocab; voc.placeholder = 'MiniTerm\nRemarks\nкубернетес'; voc.oninput = () => { cfg.vocab = voc.value; save(); };
    host.append(lab(t('Словарь'), voc, t('Слова и названия, которые нужно писать правильно — по одному в строке. Передаются распознаванию как подсказка (до ~800 символов).')));
    const rep = el('textarea', 'field mono'); rep.rows = 4; rep.style.height = 'auto'; rep.style.padding = '6px 8px'; rep.value = cfg.repl; rep.placeholder = 'мини терм => MiniTerm\nсловечко =>'; rep.oninput = () => { cfg.repl = rep.value; save(); };
    host.append(lab(t('Замены'), rep, t('«что распознано => как должно быть», по одной в строке. Только целые слова, регистр не важен. Пустая правая часть — удалить слово.')));

    const hkSel = el('select', 'field'); for (const [v, l] of [['toggle', 'Нажал — пишет, нажал ещё раз — вставил'], ['hold', 'Держу клавишу — пишет, отпустил — вставил']] as const) { const o = el('option'); o.value = v; o.textContent = t(l); hkSel.append(o); }
    hkSel.value = cfg.hkMode; hkSel.onchange = () => { cfg.hkMode = hkSel.value as Cfg['hkMode']; save(); };
    const hg = el('div', 'grid2');
    hg.append(lab(t('Клавиша записи'), keyField('hk', 'Ctrl+Alt+D'), t('Кликните в поле и нажмите нужные клавиши. Backspace — снять.')), lab(t('Режим клавиши'), hkSel));
    host.append(hg, lab(t('Клавиша смены языка'), keyField('hkLang', 'Ctrl+Alt+L'), t('Вместо встроенной диктовки можно пользоваться внешней программой распознавания речи — у неё своя горячая клавиша, MiniTerm ей не мешает. Локальную модель можно подключить как «Свой сервер».')));
    const c0 = el('label', 'icb'); const fs = el('input'); fs.type = 'checkbox'; fs.checked = cfg.focusStart; fs.onchange = () => { cfg.focusStart = fs.checked; save(); }; c0.append(fs, el('span', '', t('При начале записи ставить фокус в строку терминала')));
    host.append(c0);
    const c1 = el('label', 'icb'); const f = el('input'); f.type = 'checkbox'; f.checked = cfg.fillers; f.onchange = () => { cfg.fillers = f.checked; save(); }; c1.append(f, el('span', '', t('Убирать слова-паразиты («э-э», «е-е», «um»)')));
    const c2 = el('label', 'icb'); const tr = el('input'); tr.type = 'checkbox'; tr.checked = cfg.trail; tr.onchange = () => { cfg.trail = tr.checked; save(); }; c2.append(tr, el('span', '', t('Добавлять пробел после вставленного текста')));
    host.append(c1, c2);
  };
  draw2();
}

/** Install / remove the optional local recognition. Nothing is downloaded before the button is pressed. */
function localBox(redraw: () => void): HTMLElement {
  const box = el('div', 'card'); box.id = 'sttLocal'; box.style.cssText = 'flex-direction:column;align-items:stretch;gap:6px';
  const row = el('div', 'row2'), btn = el('button', 'btn', '…'), msg = el('div', 'dimtxt');
  btn.disabled = true;
  row.append(el('b', '', t('Локальное распознавание')), btn);
  box.append(row, el('div', 'dimtxt', t('Модель TinyASR (русский, украинский, английский) работает на этом компьютере: без ключей и лимитов. Скачивается около 37 МБ, при работе занимает около 100 МБ памяти. Отдельная программа под лицензией GPL-3.0.')), msg);
  let installed = false;
  const show = () => { btn.disabled = false; btn.textContent = installed ? t('Удалить') : t('Установить'); btn.classList.toggle('primary', !installed); };
  void invoke<boolean>('local_stt_status').then(x => { installed = x === true; show(); }).catch(() => show());
  btn.onclick = async () => {
    btn.disabled = true; msg.textContent = installed ? t('Удаляю…') : t('Скачиваю…');
    try {
      if (installed) {
        await invoke('local_stt_remove');
        cfg.accs = cfg.accs.filter(a => a.prov !== 'local');
      } else {
        await invoke('local_stt_install');
        // first in the list: it is used first, the accounts added before stay as a fallback
        if (!cfg.accs.some(a => a.prov === 'local')) cfg.accs.unshift({ id: uid(), prov: 'local', label: '', model: PROVS.local.model, base: '', on: true, hide: false });
      }
      save(); redraw();
    } catch (e) { msg.textContent = '✗ ' + tErr(e); show(); }
  };
  return box;
}

// Windows takes a noticeable fraction of a second to list the devices: the last list is shown while it is asked again
let mics: MediaDeviceInfo[] = [];

// microphone check: permission, device list, live level for 5 seconds
function micTest(): HTMLElement {
  const box = el('div', 'card'); box.style.cssText = 'flex-direction:column;align-items:stretch;gap:6px';
  const top = el('div', 'row2');
  const dev = el('select', 'field'); dev.title = t('Микрофон');
  const go = el('button', 'btn primary', t('Проверить микрофон'));
  top.append(dev, go);
  const bar = el('div'); bar.style.cssText = 'height:8px;border-radius:4px;background:var(--bg-hover);overflow:hidden';
  const fill = el('div'); fill.style.cssText = 'height:100%;width:0;background:var(--accent);transition:width .08s'; bar.append(fill);
  const msg = el('div', 'dimtxt'); msg.style.minHeight = '1.4em'; // its text comes a moment later
  box.append(top, bar, msg);
  const showDevs = (list: MediaDeviceInfo[]) => {
    dev.replaceChildren();
    const d0 = el('option', '', t('Устройство по умолчанию')); d0.value = ''; dev.append(d0);
    for (const d of list) { if (d.deviceId === 'default' || d.deviceId === 'communications') continue; const o = el('option', '', d.label || t('Микрофон') + ' ' + d.deviceId.slice(0, 6)); o.value = d.deviceId; dev.append(o); }
    dev.value = cfg.dev; if (dev.value !== cfg.dev) dev.value = '';
  };
  const fillDevs = async () => {
    try { mics = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput'); } catch { /* ignore */ }
    showDevs(mics);
  };
  showDevs(mics);
  dev.onchange = () => { cfg.dev = dev.value; save(); };
  void fillDevs();
  void (async () => {
    try { const p = await navigator.permissions.query({ name: 'microphone' as PermissionName }); msg.textContent = t('Разрешение на микрофон') + ': ' + (p.state === 'granted' ? t('есть') : p.state === 'denied' ? t('запрещено (разрешите в настройках WebView / Windows)') : t('ещё не запрошено')); }
    catch { msg.textContent = t('Нажмите «Проверить микрофон» и скажите что-нибудь'); }
  })();
  go.onclick = async () => {
    if (state !== 'idle') { msg.textContent = t('Сначала закончите запись'); return; }
    go.disabled = true; let peak = 0, ac: AudioContext | null = null, st: MediaStream | null = null;
    try {
      ac = new AudioContext(); st = await openMic(); if (ac.state !== 'running') await ac.resume();
      const an = ac.createAnalyser(); an.fftSize = 1024; ac.createMediaStreamSource(st).connect(an);
      const track = st.getAudioTracks()[0];
      msg.textContent = t('Микрофон открыт') + ': ' + (track?.label || '?') + ' — ' + t('скажите что-нибудь (5 с)…');
      const buf = new Float32Array(an.fftSize);
      const t0 = Date.now();
      while (Date.now() - t0 < 5000) {
        await new Promise(r => setTimeout(r, 80));
        an.getFloatTimeDomainData(buf);
        let m = 0; for (const x of buf) m = Math.max(m, Math.abs(x));
        peak = Math.max(peak, m); fill.style.width = Math.min(100, m * 250) + '%';
      }
      msg.textContent = peak > 0.02 ? '✓ ' + t('Микрофон работает') + ` (${t('пик')} ${peak.toFixed(3)}). ` + t('Разрешение есть.')
        : '⚠ ' + t('Микрофон открыт, но звука нет') + ` (${t('пик')} ${peak.toFixed(4)}). ` + t('Проверьте, что в Windows выбран нужный микрофон и он не выключен (Параметры → Система → Звук → Ввод), или выберите устройство в списке выше.');
    } catch (e) {
      msg.textContent = '✗ ' + t('Не удалось открыть микрофон') + ': ' + String((e as Error)?.name ?? '') + ' ' + String((e as Error)?.message ?? e);
    } finally {
      st?.getTracks().forEach(x => x.stop()); void ac?.close(); fill.style.width = '0'; go.disabled = false; void fillDevs();
    }
  };
  return box;
}

/** A field that records the pressed key combination. Backspace clears it. */
function keyField(prop: 'hk' | 'hkLang', fallback: string): HTMLInputElement {
  const f = el('input', 'field mono'); f.readOnly = true; f.dataset.sttKey = '1'; f.value = cfg[prop] || t('не задана'); f.placeholder = fallback;
  f.onkeydown = e => {
    e.preventDefault(); e.stopPropagation();
    if (isMod(e.code)) return;
    if (e.key === 'Backspace' && !e.ctrlKey && !e.altKey && !e.shiftKey) { cfg[prop] = ''; save(); f.value = t('не задана'); draw(); return; }
    const noMod = !e.ctrlKey && !e.altKey && !e.metaKey;
    if (noMod && /^(Key|Digit|Space|Enter|Tab|Escape|Backspace|Arrow|Numpad|Comma|Period|Slash|Semicolon|Quote|Bracket|Backslash|Minus|Equal|Backquote)/.test(e.code)) { f.value = t('нужен Ctrl или Alt (или F-клавиша)'); return; }
    cfg[prop] = comboOf(e); save(); f.value = cfg[prop]; draw();
  };
  return f;
}
