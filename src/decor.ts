// Decorations ("holiday packs"): monochrome line drawings that float along the window edges, above the interface and never in the way.
// A pack is a plugin file (`*.js` in the plugins folder) whose default export has `kind: 'decor'` (format: docs/DECOR_PACKS_SPEC.md).
// Packs only DRAW (SVG, stroke = currentColor); the motion comes from the presets below, so a pack needs no code.
// "Static" is the same drawing with the animation paused at a random phase: one asset, two variants.
import { invoke } from '@tauri-apps/api/core';
import { t } from './i18n';

export type Motion = 'fall' | 'rise' | 'drift' | 'float' | 'sway' | 'twinkle' | 'pulse' | 'wave' | 'spin' | 'none';
export type Zone = 'top' | 'bottom' | 'left' | 'right' | 'sides' | 'edges' | 'corners';
export interface DecorItem {
  /** One <svg> (viewBox required), drawn with stroke="currentColor" / fill="none" or fill="currentColor" so it takes the theme colour. */
  svg: string;
  zone?: Zone;           // where it lives (default 'edges')
  count?: number;        // how many copies at normal density (default 6)
  size?: [number, number]; // px, min..max (default [18, 34])
  motion?: Motion;       // default 'float'
  speed?: number;        // seconds for one cycle (default depends on the motion)
}
export interface DecorPack {
  kind: 'decor';
  id: string;
  title: string;
  /** Holiday packs: active automatically between these dates ("MM-DD", may wrap over the new year, e.g. 12-20 .. 01-10). */
  dates?: { from: string; to: string };
  items: DecorItem[];
  strings?: Record<string, { uk: string; en: string }>;
}
type Mode = 'auto' | 'off' | 'static' | 'move';
interface Settings { opacity: number; color: 'accent' | 'text'; density: 0.5 | 1 | 2; speed: number; modes: Record<string, Mode> }

const KEY = 'miniterm.decor.v1';
const set: Settings = { opacity: 0.35, color: 'accent', density: 1, speed: 1, modes: {} };
try { Object.assign(set, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* ignore */ }
set.speed = Math.min(3, Math.max(0.25, Number(set.speed) || 1));
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(set)); } catch { /* ignore */ } };

const packs: DecorPack[] = [];
export function registerDecorPack(p: DecorPack) { if (!packs.some(x => x.id === p.id)) { packs.push(p); render(); } }
export function isDecorPack(p: unknown): p is DecorPack {
  const q = p as DecorPack | null;
  return !!q && q.kind === 'decor' && typeof q.id === 'string' && typeof q.title === 'string' && Array.isArray(q.items);
}

const KEYFRAMES = `
@keyframes dc-fall { from { transform: translateY(-12vh) } to { transform: translateY(112vh) } }
@keyframes dc-fall-a { 0% { transform: translateY(-12vh) } 35% { transform: translateY(22vh) } 70% { transform: translateY(78vh) } 100% { transform: translateY(112vh) } }
@keyframes dc-fall-b { 0% { transform: translateY(-12vh) } 25% { transform: translateY(40vh) } 60% { transform: translateY(58vh) } 100% { transform: translateY(112vh) } }
@keyframes dc-fall-c { 0% { transform: translateY(-12vh) } 50% { transform: translateY(30vh) } 80% { transform: translateY(92vh) } 100% { transform: translateY(112vh) } }
@keyframes dc-sx { from { transform: translateX(calc(var(--dx, 12px) * -1)) } to { transform: translateX(var(--dx, 12px)) } }
@keyframes dc-glow { 0%,100% { opacity: .12 } 45%,60% { opacity: 1 } }
@keyframes dc-rise { from { transform: translateY(112vh) translateX(0) } 50% { transform: translateY(50vh) translateX(-10px) } to { transform: translateY(-12vh) translateX(0) } }
@keyframes dc-drift { from { transform: translateX(-12vw) } to { transform: translateX(112vw) } }
@keyframes dc-float { 0%,100% { transform: translate(0,0) } 50% { transform: translate(4px,-9px) } }
@keyframes dc-sway { 0%,100% { transform: rotate(-5deg) } 50% { transform: rotate(5deg) } }
@keyframes dc-twinkle { 0%,100% { opacity: .15; transform: scale(.8) } 50% { opacity: 1; transform: scale(1.1) } }
@keyframes dc-pulse { 0%,100% { transform: scale(1) } 50% { transform: scale(1.14) } }
@keyframes dc-wave { 0%,100% { transform: translate(-10px,0) } 50% { transform: translate(10px,-4px) } }
@keyframes dc-spin { to { transform: rotate(360deg) } }
#decor { position: fixed; inset: 0; z-index: 100; pointer-events: none; overflow: hidden; color: var(--decor-color, var(--accent)); opacity: var(--decor-opacity, .35); }
#decor.paused *, #decor.still * { animation-play-state: paused !important; }
#decor .m-sway { transform-origin: 50% 0; }
#decor .dcx, #decor .dci { width: 100%; height: 100%; }
#decor .dc { position: absolute; will-change: transform; }
#decor .dc svg { width: 100%; height: 100%; display: block; overflow: visible; }
`;
const DEFAULT_SPEED: Record<Motion, number> = { fall: 16, rise: 18, drift: 60, float: 6, sway: 5, twinkle: 3.5, pulse: 3, wave: 7, spin: 20, none: 0 };

// where the drawings may sit, as fractions of the window: [x0, x1, y0, y1] in percent. The centre stays free.
const RECTS: Record<Exclude<Zone, 'sides' | 'edges' | 'corners'>, [number, number, number, number]> = {
  top: [0, 100, 0, 5], bottom: [0, 100, 94, 100], left: [0, 3, 6, 94], right: [97, 100, 6, 94],
};
const CORNERS: [number, number, number, number][] = [[0, 6, 0, 8], [94, 100, 0, 8], [0, 6, 92, 100], [94, 100, 92, 100]];
function rectFor(z: Zone): [number, number, number, number] {
  const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
  if (z === 'sides') return RECTS[pick(['left', 'right'] as const)];
  if (z === 'edges') return RECTS[pick(['top', 'bottom', 'left', 'right'] as const)];
  if (z === 'corners') return pick(CORNERS);
  return RECTS[z];
}

function cleanSvg(src: string): SVGElement | null {
  // a pack's <svg> has no xmlns: without it the XML parser puts it in no namespace and the browser draws nothing
  const xml = /\sxmlns\s*=/.test(src.slice(0, 200)) ? src : src.replace(/^\s*<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  const doc = new DOMParser().parseFromString(xml, 'image/svg+xml');
  const svg = doc.documentElement;
  if (!svg || svg.nodeName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) return null;
  svg.querySelectorAll('script, foreignObject, image, use').forEach(n => n.remove());
  svg.querySelectorAll('*').forEach(n => { for (const a of Array.from(n.attributes)) if (/^on/i.test(a.name) || /javascript:/i.test(a.value)) n.removeAttribute(a.name); });
  if (!svg.getAttribute('viewBox')) return null;
  return document.importNode(svg, true) as unknown as SVGElement;
}

function inDates(d?: { from: string; to: string }): boolean {
  if (!d) return false;
  const now = new Date(), cur = (now.getMonth() + 1) * 100 + now.getDate();
  const n = (s: string) => { const m = /^(\d{1,2})-(\d{1,2})$/.exec(s); return m ? Number(m[1]) * 100 + Number(m[2]) : -1; };
  const a = n(d.from), b = n(d.to);
  if (a < 0 || b < 0) return false;
  return a <= b ? cur >= a && cur <= b : cur >= a || cur <= b; // wraps over the new year
}
/** What a pack does right now: 'move' | 'static' | 'off'. */
function effective(p: DecorPack): 'move' | 'static' | 'off' {
  const m = set.modes[p.id] ?? (p.dates ? 'auto' : 'off');
  const eff = m === 'auto' ? (inDates(p.dates) ? 'move' : 'off') : m;
  if (eff === 'move' && matchMedia('(prefers-reduced-motion: reduce)').matches) return 'static';
  return eff;
}

let layer: HTMLElement | null = null;
let styleEl: HTMLStyleElement | null = null;
function ensureLayer(): HTMLElement {
  if (!styleEl) { styleEl = document.createElement('style'); styleEl.textContent = KEYFRAMES; document.head.append(styleEl); }
  if (!layer) { layer = document.createElement('div'); layer.id = 'decor'; layer.setAttribute('aria-hidden', 'true'); document.body.append(layer); }
  return layer;
}

export function render() {
  const active = packs.map(p => ({ p, m: effective(p) })).filter(x => x.m !== 'off');
  if (!active.length) { layer?.replaceChildren(); return; }
  const host = ensureLayer();
  host.style.setProperty('--decor-opacity', String(set.opacity));
  host.style.setProperty('--decor-color', set.color === 'accent' ? 'var(--accent)' : 'var(--text-secondary)');
  host.classList.toggle('paused', document.hidden);
  const kids: HTMLElement[] = [];
  for (const { p, m } of active) {
    for (const it of p.items) {
      const motion = it.motion ?? 'float', zone = it.zone ?? 'edges', [s0, s1] = it.size ?? [18, 34];
      const n = Math.max(1, Math.round((it.count ?? 6) * set.density));
      const dur = (it.speed ?? DEFAULT_SPEED[motion]) || 1;
      for (let i = 0; i < n; i++) {
        const svg = cleanSvg(it.svg); if (!svg) break;
        const el = document.createElement('div'); el.className = 'dc m-' + motion;
        const sz = s0 + Math.random() * Math.max(0, s1 - s0), [x0, x1, y0, y1] = rectFor(zone);
        const long = motion === 'fall' || motion === 'rise' || motion === 'drift';
        el.style.width = el.style.height = sz.toFixed(0) + 'px';
        el.style.left = `calc(${(x0 + Math.random() * (x1 - x0)).toFixed(1)}% - ${(sz / 2).toFixed(0)}px)`;
        // falling / rising things travel the whole window height inside their strip; drifting ones cross the width inside theirs
        el.style.top = long && motion !== 'drift' ? '0' : `calc(${(y0 + Math.random() * (y1 - y0)).toFixed(1)}% - ${(sz / 2).toFixed(0)}px)`;
        if (motion === 'drift') el.style.left = '0';
        const frozen = m === 'static';
        const run = (node: HTMLElement, name: string, d0: number, ease: string, extra = '') => {
          const d = d0 / set.speed; // the user's speed setting: 2 = twice as fast
          node.style.animation = `${name} ${d.toFixed(1)}s ${ease} ${(-Math.random() * d).toFixed(1)}s infinite ${extra}`;
          if (frozen) node.style.animationPlayState = 'paused';
        };
        let inner: HTMLElement = el;
        if (motion !== 'none') {
          if (motion === 'fall') {
            // every flake is a bit different: its own speed, uneven pace (3 variants), a sideways sway of its own width, and some of them turn
            const d = dur * (0.55 + Math.random() * 1.1);
            run(el, ['dc-fall', 'dc-fall-a', 'dc-fall-b', 'dc-fall-c'][Math.floor(Math.random() * 4)], d, 'linear');
            const sx = document.createElement('div'); sx.className = 'dcx';
            sx.style.setProperty('--dx', (6 + Math.random() * 20).toFixed(0) + 'px');
            run(sx, 'dc-sx', 2.5 + Math.random() * 4.5, 'ease-in-out', 'alternate');
            el.append(sx); inner = sx;
            if (Math.random() < 0.4) {
              const sp = document.createElement('div'); sp.className = 'dci';
              run(sp, 'dc-spin', 6 + Math.random() * 10, 'linear', Math.random() < 0.5 ? 'reverse' : '');
              sx.append(sp); inner = sp;
            }
          } else {
            const d = dur * (0.7 + Math.random() * 0.7);
            run(el, `dc-${motion}`, d, long || motion === 'spin' ? 'linear' : 'ease-in-out');
          }
        }
        // parts of a drawing marked class="glow" (tree toys, candle flames) light up and fade one by one; not on tiny copies
        if (sz >= 26) svg.querySelectorAll<SVGElement>('.glow').forEach(g => {
          g.style.animation = `dc-glow ${((1.6 + Math.random() * 2.6) / set.speed).toFixed(1)}s ease-in-out ${(-Math.random() * 4).toFixed(1)}s infinite`;
          if (frozen) g.style.animationPlayState = 'paused';
        });
        inner.append(svg); kids.push(el);
      }
    }
  }
  host.replaceChildren(...kids);
}
document.addEventListener('visibilitychange', () => layer?.classList.toggle('paused', document.hidden));

// ---------- settings block ----------
export function decorSettings(): HTMLElement {
  const box = document.createElement('div'); box.className = 'decorbox';
  const h = document.createElement('div'); h.className = 'themecat'; h.textContent = t('Оформление и праздники'); box.append(h);
  const openDir = document.createElement('button'); openDir.className = 'field'; openDir.textContent = t('Открыть папку плагинов');
  openDir.onclick = () => { void invoke<string>('plugins_dir').then(d => invoke('open_default', { path: d })).catch(() => { /* the OS reports it */ }); };
  if (!packs.length) {
    // no pack plugins installed: show the (empty) list and say what to do
    const row = document.createElement('label'); row.className = 'gamrow';
    const nm = document.createElement('span'); nm.textContent = t('Набор'); nm.style.minWidth = '130px';
    const sel = document.createElement('select'); sel.className = 'field'; sel.disabled = true;
    const o = document.createElement('option'); o.textContent = t('— нет установленных наборов —'); sel.append(o);
    row.append(nm, sel);
    const d = document.createElement('div'); d.className = 'dimtxt';
    d.textContent = t('Наборы декораций — это плагины. Скачайте плагин-набор (.js), положите его в папку плагинов и перезапустите MiniTerm.');
    box.append(row, d, openDir); return box;
  }
  const again = () => { save(); render(); };
  // one compact pair instead of a row per pack: pick a pack in the list (its current mode is shown next to the name), then set its mode
  const ordered = [...packs].sort((a, b) => Number(!!b.dates) - Number(!!a.dates)); // holidays first
  const modeLabel = (m: Mode) => ({ auto: t('Авто по датам'), off: t('Выкл'), static: t('Статика'), move: t('Движение') }[m]);
  const modeOf = (p: DecorPack): Mode => set.modes[p.id] ?? (p.dates ? 'auto' : 'off');
  const optText = (p: DecorPack) => `${t(p.title)} — ${modeLabel(modeOf(p))}`;
  const packRow = document.createElement('label'); packRow.className = 'gamrow';
  const packTxt = document.createElement('span'); packTxt.textContent = t('Набор'); packTxt.style.minWidth = '130px';
  const packSel = document.createElement('select'); packSel.className = 'field';
  for (const p of ordered) { const o = document.createElement('option'); o.value = p.id; o.textContent = optText(p); packSel.append(o); }
  packSel.value = (ordered.find(p => modeOf(p) !== 'off') ?? ordered[0]).id;
  packRow.append(packTxt, packSel);
  const modeRow = document.createElement('label'); modeRow.className = 'gamrow';
  const modeTxt = document.createElement('span'); modeTxt.textContent = t('Режим'); modeTxt.style.minWidth = '130px';
  const modeSel = document.createElement('select'); modeSel.className = 'field';
  modeRow.append(modeTxt, modeSel);
  const cur = () => ordered.find(p => p.id === packSel.value)!;
  const fillModes = () => {
    const p = cur();
    modeSel.replaceChildren();
    const opts: Mode[] = [...(p.dates ? ['auto' as Mode] : []), 'off', 'static', 'move'];
    for (const v of opts) { const o = document.createElement('option'); o.value = v; o.textContent = modeLabel(v); modeSel.append(o); }
    modeSel.value = modeOf(p);
  };
  packSel.onchange = fillModes;
  modeSel.onchange = () => {
    const p = cur(); set.modes[p.id] = modeSel.value as Mode;
    const o = [...packSel.options].find(x => x.value === p.id); if (o) o.textContent = optText(p);
    again();
  };
  fillModes();
  box.append(packRow, modeRow);
  const mk = (label: string, ctl: HTMLElement) => { const r = document.createElement('label'); r.className = 'gamrow'; const s = document.createElement('span'); s.textContent = label; r.append(s, ctl); box.append(r); };
  const op = document.createElement('input'); op.type = 'range'; op.min = '10'; op.max = '80'; op.step = '5'; op.value = String(Math.round(set.opacity * 100));
  op.oninput = () => { set.opacity = Number(op.value) / 100; again(); };
  mk(t('Прозрачность'), op);
  const sp = document.createElement('input'); sp.type = 'range'; sp.min = '25'; sp.max = '300'; sp.step = '5'; sp.value = String(Math.round(set.speed * 100));
  const spv = document.createElement('span'); spv.textContent = '×' + set.speed.toFixed(2).replace(/0$/, '');
  sp.oninput = () => { set.speed = Number(sp.value) / 100; spv.textContent = '×' + set.speed.toFixed(2).replace(/0$/, ''); again(); };
  const spw = document.createElement('div'); spw.style.cssText = 'display:flex;gap:8px;align-items:center;flex:1'; sp.style.flex = '1'; spw.append(sp, spv);
  mk(t('Скорость анимации'), spw);
  const dn = document.createElement('select'); dn.className = 'field';
  for (const [v, l] of [[0.5, t('Реже')], [1, t('Обычно')], [2, t('Чаще')]] as [number, string][]) { const o = document.createElement('option'); o.value = String(v); o.textContent = l; dn.append(o); }
  dn.value = String(set.density); dn.onchange = () => { set.density = Number(dn.value) as Settings['density']; again(); };
  mk(t('Плотность'), dn);
  const cl = document.createElement('select'); cl.className = 'field';
  for (const [v, l] of [['accent', t('Цвет акцента темы')], ['text', t('Цвет текста темы')]] as [string, string][]) { const o = document.createElement('option'); o.value = v; o.textContent = l; cl.append(o); }
  cl.value = set.color; cl.onchange = () => { set.color = cl.value as Settings['color']; again(); };
  mk(t('Цвет'), cl);
  box.append(openDir);
  return box;
}
