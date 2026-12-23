// Decorations ("holiday packs"): monochrome line drawings that float along the window edges, above the interface and never in the way.
// A pack is a plugin file (`*.js` in the plugins folder) whose default export has `kind: 'decor'` (format: docs/DECOR_PACKS_SPEC.md).
// Packs only DRAW (SVG, stroke = currentColor); the motion comes from the presets below, so a pack needs no code.
// "Static" is the same drawing with the animation paused at a random phase: one asset, two variants.
import { invoke } from '@tauri-apps/api/core';
import { addStrings, lang, t } from './i18n';
import { setPet, type PetKind, type PetAction } from './pets';

export type Motion = 'fall' | 'rise' | 'drift' | 'float' | 'sway' | 'twinkle' | 'pulse' | 'wave' | 'spin' | 'rain' | 'none';
export type Zone = 'top' | 'bottom' | 'left' | 'right' | 'sides' | 'edges' | 'corners';
export interface DecorItem {
  /** One <svg> (viewBox required), drawn with stroke="currentColor" / fill="none" or fill="currentColor" so it takes the theme colour. */
  svg: string;
  zone?: Zone;           // where it lives (default 'edges')
  count?: number;        // how many copies at normal density (default 6)
  size?: [number, number]; // px, min..max (default [18, 34])
  motion?: Motion;       // default 'float'
  speed?: number;        // seconds for one cycle (default depends on the motion)
  band?: boolean;        // a strip across the whole window width at the bottom (sea waves); size[1] = its height in px
  overlap?: boolean;     // standing things ('none' / 'sway': trees, clocks, glasses, pumpkins…) never overlap each other; true allows it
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
type Mode = 'static' | 'move';
/** One thing at a time: 'auto' (holiday packs by their dates), 'none', a pack id, or 'pet:cat' / 'pet:dog' / 'pet:spider'. */
interface Settings { opacity: number; color: 'accent' | 'text'; density: 0.5 | 1 | 2; speed: number; sel: string; mode: Mode; act: PetAction }

const KEY = 'miniterm.decor.v1';
const set: Settings = { opacity: 0.35, color: 'accent', density: 1, speed: 1, sel: 'auto', mode: 'move', act: 'auto' };
try { Object.assign(set, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* ignore */ }
set.speed = Math.min(3, Math.max(0.25, Number(set.speed) || 1));
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(set)); } catch { /* ignore */ } };

const packs: DecorPack[] = [];
export function registerDecorPack(p: DecorPack) { if (!packs.some(x => x.id === p.id)) { packs.push(p); render(); } }
/** Registers a pack from its source text (used right after a download, so no restart is needed). */
async function registerPackSource(src: string) {
  const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
  try {
    const mod = await import(/* @vite-ignore */ url) as { default?: unknown };
    if (isDecorPack(mod.default)) { if (mod.default.strings) addStrings(mod.default.strings); registerDecorPack(mod.default); }
  } finally { URL.revokeObjectURL(url); }
}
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
@keyframes dc-rain-l { 0% { transform: translate(20vh,-12vh); opacity: 0 } 8% { opacity: .95 } 90% { opacity: .9 } 100% { transform: translate(-21vh,112vh); opacity: 0 } }
@keyframes dc-rain-r { 0% { transform: translate(-20vh,-12vh); opacity: 0 } 8% { opacity: .95 } 90% { opacity: .9 } 100% { transform: translate(21vh,112vh); opacity: 0 } }
@keyframes dc-fw-shoot { 0% { stroke-dashoffset: 38; opacity: 0 } 10% { opacity: 1 } 42% { stroke-dashoffset: 0; opacity: 1 } 72% { stroke-dashoffset: 0; opacity: .7 } 100% { stroke-dashoffset: -16; opacity: 0 } }
@keyframes dc-fw-spark { 0%,24% { opacity: 0; transform: scale(.3) } 40% { opacity: 1; transform: scale(1.25) } 72% { opacity: .65; transform: scale(.95) } 100% { opacity: 0; transform: scale(.5) } }
@keyframes dc-clink-l { 0%,28%,100% { transform: rotate(0) } 44% { transform: rotate(11deg) translateX(2.2px) } 52% { transform: rotate(7deg) translateX(1.2px) } 64% { transform: rotate(-1.5deg) } }
@keyframes dc-clink-r { 0%,28%,100% { transform: rotate(0) } 44% { transform: rotate(-11deg) translateX(-2.2px) } 52% { transform: rotate(-7deg) translateX(-1.2px) } 64% { transform: rotate(1.5deg) } }
@keyframes dc-clink-s { 0%,40% { opacity: 0; transform: translateY(4px) scale(.4) } 46% { opacity: 1; transform: translateY(-2px) scale(1.1) } 72% { opacity: 0; transform: translateY(-10px) scale(.8) } 100% { opacity: 0 } }
@keyframes dc-clock-min { 0% { transform: rotate(-42deg) } 14% { transform: rotate(-35deg) } 28% { transform: rotate(-28deg) } 42% { transform: rotate(-21deg) } 56% { transform: rotate(-14deg) } 70% { transform: rotate(-7deg) } 84%,94% { transform: rotate(0) } 100% { transform: rotate(-42deg) } }
@keyframes dc-clock-mid { 0%,80%,100% { opacity: .2; transform: scale(.85) } 86%,93% { opacity: 1; transform: scale(1.3) } }
@keyframes dc-crown { 0%,100% { transform: rotate(-2.2deg) translateX(-.6px) } 50% { transform: rotate(2.4deg) translateX(.7px) } }
@keyframes dc-frond { 0%,100% { transform: rotate(-3.2deg) } 50% { transform: rotate(3.4deg) } }
@keyframes dc-bat-l { 0%,100% { transform: rotate(-18deg) } 50% { transform: rotate(16deg) } }
@keyframes dc-bat-r { 0%,100% { transform: rotate(18deg) } 50% { transform: rotate(-16deg) } }
@keyframes dc-flicker { 0%,100% { opacity: .72 } 14% { opacity: 1 } 22% { opacity: .52 } 36% { opacity: .96 } 58% { opacity: .65 } 74% { opacity: 1 } 88% { opacity: .78 } }
@keyframes dc-dangle { 0%,100% { transform: translateY(0) rotate(-3deg) } 50% { transform: translateY(3px) rotate(3deg) } }
/* special parts of a drawing (a pack just puts these classes on <g> or shapes); --ph = phase of this copy */
#decor .fw-ray, #decor .fw-ray-b, #decor .fw-ray-c { stroke-dasharray: 38; stroke-dashoffset: 38; animation: dc-fw-shoot 3.8s cubic-bezier(.18,.85,.3,1) infinite; animation-delay: var(--ph, 0s); }
#decor .fw-ray-b { animation-delay: calc(-1.3s + var(--ph, 0s)); } #decor .fw-ray-c { animation-delay: calc(-2.4s + var(--ph, 0s)); }
#decor .fw-spark, #decor .fw-spark-b, #decor .fw-spark-c { transform-box: fill-box; transform-origin: center; animation: dc-fw-spark 3.8s ease-out infinite; animation-delay: var(--ph, 0s); }
#decor .fw-spark-b { animation-delay: calc(-1.3s + var(--ph, 0s)); } #decor .fw-spark-c { animation-delay: calc(-2.4s + var(--ph, 0s)); }
#decor .clink-left { transform-origin: 14px 43px; animation: dc-clink-l 4.2s ease-in-out infinite; animation-delay: var(--ph, 0s); }
#decor .clink-right { transform-origin: 34px 43px; animation: dc-clink-r 4.2s ease-in-out infinite; animation-delay: var(--ph, 0s); }
#decor .clink-splash { transform-box: fill-box; transform-origin: center; animation: dc-clink-s 4.2s ease-out infinite; animation-delay: var(--ph, 0s); }
#decor .clock-minute { transform-origin: 24px 26px; animation: dc-clock-min 7s steps(1, end) infinite; animation-delay: var(--ph, 0s); }
#decor .clock-midnight { transform-box: fill-box; transform-origin: center; animation: dc-clock-mid 7s ease-in-out infinite; animation-delay: var(--ph, 0s); }
#decor .crown-breeze { transform-origin: 24px 24px; animation: dc-crown 7.5s ease-in-out infinite; animation-delay: var(--ph, 0s); }
#decor .pine-crown-breeze { transform-origin: 24px 22px; animation: dc-crown 9s ease-in-out infinite; animation-delay: var(--ph, 0s); }
#decor .frond-breeze { transform-origin: 27px 16px; animation: dc-frond 6.2s ease-in-out infinite; animation-delay: var(--ph, 0s); }
#decor .bat-wing-l { transform-origin: 20px 23px; animation: dc-bat-l .65s ease-in-out infinite; animation-delay: var(--ph, 0s); }
#decor .bat-wing-r { transform-origin: 28px 23px; animation: dc-bat-r .65s ease-in-out infinite; animation-delay: var(--ph, 0s); }
#decor .pumpkin-glow { animation: dc-flicker 2.8s ease-in-out infinite; animation-delay: var(--ph, 0s); }
#decor .web-spider-dangle { transform-origin: 18px 18px; animation: dc-dangle 3.2s ease-in-out infinite; animation-delay: var(--ph, 0s); }
/* 0.7.5x: parts ported from the AI Studio redesign (gulls, butterfly, autumn leaves, sea bands, firework stages) */
@keyframes decor-gull-flap-l { 0%, 100% { transform: rotate(-16deg) scaleY(1); } 45% { transform: rotate(22deg) scaleY(0.88); } }
@keyframes decor-gull-flap-r { 0%, 100% { transform: rotate(16deg) scaleY(1); } 45% { transform: rotate(-22deg) scaleY(0.88); } }
@keyframes decor-gull-bob { 0%, 100% { transform: translateY(0px); } 45% { transform: translateY(2.2px); } }
#decor .gull-wing-l { transform-origin: 24px 26px; animation: decor-gull-flap-l 1.1s ease-in-out infinite; }
#decor .gull-wing-r { transform-origin: 24px 26px; animation: decor-gull-flap-r 1.1s ease-in-out infinite; }
#decor .gull-bob { animation: decor-gull-bob 1.1s ease-in-out infinite; }
#decor .gull-far-glide { animation: decor-gull-bob 2.2s ease-in-out infinite; }
@keyframes decor-sea-scroll-slow { 0% { transform: translate3d(0, 0, 0); } 100% { transform: translate3d(-50%, 0, 0); } }
@keyframes decor-sea-scroll-mid { 0% { transform: translate3d(-50%, 0, 0); } 100% { transform: translate3d(0, 0, 0); } }
@keyframes decor-sea-swell-y { 0%, 100% { transform: translateY(0px); } 50% { transform: translateY(-2.6px); } }
@keyframes decor-sea-glint { 0%, 100% { opacity: 0.22; transform: scaleX(0.88); } 50% { opacity: 0.85; transform: scaleX(1.08); } }
#decor .sea-band-far { animation: decor-sea-scroll-slow 34s linear infinite; }
#decor .sea-band-mid { animation: decor-sea-scroll-mid 21s linear infinite; }
#decor .sea-band-near { animation: decor-sea-scroll-slow 13.5s linear infinite; }
#decor .sea-swell-a { animation: decor-sea-swell-y 5.6s ease-in-out infinite; }
#decor .sea-swell-b { animation: decor-sea-swell-y 4.2s ease-in-out infinite -1.5s; }
#decor .sea-glint-line { transform-box: fill-box; transform-origin: center; animation: decor-sea-glint 3.1s ease-in-out infinite; }
#decor .sea-glint-line:nth-of-type(2n) { animation-delay: -1.1s; }
#decor .sea-glint-line:nth-of-type(3n) { animation-delay: -2.1s; }
@keyframes decor-butterfly-l { 0%, 100% { transform: scaleX(1); } 50% { transform: scaleX(0.55); } }
#decor .butterfly-wing-l { transform-origin: 24px 24px; animation: decor-butterfly-l 0.48s ease-in-out infinite; }
#decor .butterfly-wing-r { transform-origin: 24px 24px; animation: decor-butterfly-l 0.48s ease-in-out infinite; }
@keyframes decor-leaf-tumble { 0%, 100% { transform: scaleX(1) rotate(-6deg); } 50% { transform: scaleX(0.46) rotate(8deg); } }
#decor .decor-leaf-tumble { transform-box: fill-box; transform-origin: center; animation: decor-leaf-tumble 2.6s ease-in-out infinite; }
@keyframes fw-rocket-streak { 0% { stroke-dashoffset: 100; opacity: 0; } 4% { opacity: 0.95; } 25% { stroke-dashoffset: 0; opacity: 0.85; } 36% { stroke-dashoffset: -45; opacity: 0; } 100% { stroke-dashoffset: -100; opacity: 0; } }
@keyframes fw-rocket-tip { 0% { transform: translateY(0px) scale(0.8); opacity: 0; } 4% { opacity: 1; } 24% { transform: translateY(-90px) scale(1.15); opacity: 1; } 28% { transform: translateY(-96px) scale(1.8); opacity: 0.95; } 34%, 100% { transform: translateY(-96px) scale(0.2); opacity: 0; } }
@keyframes fw-apex-flash { 0%, 24% { opacity: 0; transform: scale(0.2); } 28% { opacity: 1; transform: scale(1.25); } 38% { opacity: 0; transform: scale(2.2); } 100% { opacity: 0; } }
@keyframes fw-bloom-chrysanthemum { 0%, 26% { opacity: 0; transform: translateY(0px) scale(0.08); } 33% { opacity: 1; transform: translateY(0px) scale(0.72); } 58% { opacity: 0.95; transform: translateY(2px) scale(1.06); } 84% { opacity: 0.35; transform: translateY(10px) scale(1.12); } 100% { opacity: 0; transform: translateY(16px) scale(1.1); } }
@keyframes fw-bloom-inner { 0%, 29% { opacity: 0; transform: translateY(0px) scale(0.08); } 38% { opacity: 1; transform: translateY(0px) scale(0.85); } 62% { opacity: 0.82; transform: translateY(2px) scale(1.04); } 88%, 100% { opacity: 0; transform: translateY(8px) scale(1.08); } }
@keyframes fw-bloom-willow { 0%, 26% { opacity: 0; transform: translateY(0px) scale(0.12); } 38% { opacity: 1; transform: translateY(0px) scale(0.86); } 64% { opacity: 0.9; transform: translateY(8px) scale(1.06, 1.12); } 88% { opacity: 0.35; transform: translateY(22px) scale(1.04, 1.24); } 100% { opacity: 0; transform: translateY(28px) scale(1.0, 1.28); } }
@keyframes fw-ember-scatter { 0%, 30% { opacity: 0; transform: translateY(0px) scale(0.25); } 40% { opacity: 1; transform: translateY(0px) scale(1.15); } 56% { opacity: 0.55; transform: translateY(3px) scale(0.9); } 68% { opacity: 1; transform: translateY(6px) scale(1.05); } 84% { opacity: 0.4; transform: translateY(12px) scale(0.7); } 100% { opacity: 0; transform: translateY(18px) scale(0.3); } }
@keyframes fw-crossette-pop { 0%, 40% { opacity: 0; transform: translateY(0px) scale(0.1); } 48% { opacity: 1; transform: translateY(0px) scale(0.95); } 70% { opacity: 0.85; transform: translateY(4px) scale(1.1); } 90%, 100% { opacity: 0; transform: translateY(12px) scale(1.12); } }
#decor .fw-launch-trail { stroke-dasharray: 28 76; stroke-dashoffset: 100; animation: fw-rocket-streak 4.8s cubic-bezier(0.22, 0.7, 0.35, 1) infinite; }
#decor .fw-launch-head { transform-box: fill-box; transform-origin: center; animation: fw-rocket-tip 4.8s cubic-bezier(0.22, 0.7, 0.35, 1) infinite; }
#decor .fw-flash-core { transform-box: fill-box; transform-origin: center; animation: fw-apex-flash 4.8s ease-out infinite; }
#decor .fw-bloom-main { transform-box: fill-box; transform-origin: center; animation: fw-bloom-chrysanthemum 4.8s cubic-bezier(0.14, 0.84, 0.28, 1) infinite; }
#decor .fw-bloom-inner { transform-box: fill-box; transform-origin: center; animation: fw-bloom-inner 4.8s cubic-bezier(0.16, 0.8, 0.32, 1) infinite; }
#decor .fw-bloom-willow { transform-box: fill-box; transform-origin: 50% 15%; animation: fw-bloom-willow 5.6s cubic-bezier(0.18, 0.76, 0.32, 1) infinite; }
#decor .fw-ember-ring { transform-box: fill-box; transform-origin: center; animation: fw-ember-scatter 4.8s ease-out infinite; }
#decor .fw-cross-sub-a { transform-box: fill-box; transform-origin: center; animation: fw-crossette-pop 5.2s cubic-bezier(0.15, 0.82, 0.3, 1) infinite; }
#decor .fw-cross-sub-b { transform-box: fill-box; transform-origin: center; animation: fw-crossette-pop 5.2s cubic-bezier(0.15, 0.82, 0.3, 1) infinite; animation-delay: 0.22s; }
#decor .sea-band-far, #decor .sea-band-mid, #decor .sea-band-near { transform-box: fill-box; }
#decor .sea-swell-a, #decor .sea-swell-b { transform-box: view-box; }
#decor .dcband { overflow: hidden; }
#decor .fw-launch-trail, #decor .fw-launch-head, #decor .fw-flash-core, #decor .fw-bloom-main, #decor .fw-bloom-inner, #decor .fw-bloom-willow, #decor .fw-ember-ring, #decor .fw-cross-sub-a, #decor .gull-wing-l, #decor .gull-wing-r, #decor .gull-bob, #decor .gull-far-glide, #decor .butterfly-wing-l, #decor .butterfly-wing-r, #decor .decor-leaf-tumble { animation-delay: var(--ph, 0s); }
#decor .fw-cross-sub-b { animation-delay: calc(var(--ph, 0s) + .22s); }

#decor.paused *, #decor.still * { animation-play-state: paused !important; }
#decor .frz * { animation-play-state: paused !important; }
@keyframes dc-day-sun { 0%,32% { opacity: .95; transform: translateY(0) scale(1) } 48%,84% { opacity: 0; transform: translateY(16px) scale(.82) } 100% { opacity: .95; transform: translateY(0) scale(1) } }
@keyframes dc-day-night { 0%,34% { opacity: 0; transform: translateY(-6px) scale(.9) } 52%,86% { opacity: 1; transform: translateY(0) scale(1) } 100% { opacity: 0; transform: translateY(-6px) scale(.9) } }
#decor .decor-day-sun, #decor .decor-day-night { transform-box: fill-box; transform-origin: center; animation: dc-day-sun 22s ease-in-out infinite; }
#decor .decor-day-night { animation-name: dc-day-night; }
#decor { position: fixed; inset: 0; z-index: 100; pointer-events: none; overflow: hidden; color: var(--decor-color, var(--accent)); opacity: var(--decor-opacity, .35); }
#decor.paused *, #decor.still * { animation-play-state: paused !important; }
#decor .m-sway { transform-origin: 50% 0; }
#decor .dcx, #decor .dci { width: 100%; height: 100%; }
#decor .dc { position: absolute; will-change: transform; }
#decor .dc svg { width: 100%; height: 100%; display: block; overflow: visible; }
`;
const DEFAULT_SPEED: Record<Motion, number> = { fall: 16, rise: 18, drift: 60, float: 6, rain: 9, sway: 5, twinkle: 3.5, pulse: 3, wave: 7, spin: 20, none: 0 };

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
/** What a pack does right now: 'move' | 'static' | 'off'. Only the chosen pack (or, in "auto", the holiday packs in their dates) is shown. */
function effective(p: DecorPack): 'move' | 'static' | 'off' {
  const on = set.sel === 'auto' ? inDates(p.dates) : set.sel === p.id;
  if (!on) return 'off';
  const eff = set.mode;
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
  const pet = set.sel.startsWith('pet:') ? set.sel.slice(4) as PetKind : null;
  setPet(pet, set.act, Math.min(1, set.opacity + 0.4));
  const active = packs.map(p => ({ p, m: effective(p) })).filter(x => x.m !== 'off');
  if (!active.length) { layer?.replaceChildren(); return; }
  const host = ensureLayer();
  host.style.setProperty('--decor-opacity', String(set.opacity));
  host.style.setProperty('--decor-color', set.color === 'accent' ? 'var(--accent)' : 'var(--text-secondary)');
  host.classList.toggle('paused', document.hidden);
  const kids: HTMLElement[] = [];
  const wind = Math.random() < 0.5;
  const solid: { l: number; t: number; w: number; h: number }[] = [];
  for (const { p, m } of active) {
    for (const it of p.items) {
      const motion = it.motion ?? 'float', zone = it.zone ?? 'edges', [s0, s1] = it.size ?? [18, 34];
      const n = Math.max(1, Math.round((it.count ?? 6) * set.density));
      const dur = (it.speed ?? DEFAULT_SPEED[motion]) || 1;
      if (it.band) {
        const svg = cleanSvg(it.svg);
        if (svg) {
          const el = document.createElement('div'); el.className = 'dc dcband';
          el.style.cssText = 'left:0;right:0;bottom:0;width:auto;height:' + Math.round(Math.min(120, s1)) + 'px';
          svg.setAttribute('preserveAspectRatio', 'none');
          svg.style.setProperty('--ph', '0s');
          if (m === 'static') el.classList.add('frz');
          el.append(svg); kids.push(el);
        }
        continue;
      }
      for (let i = 0; i < n; i++) {
        const svg = cleanSvg(it.svg); if (!svg) break;
        const el = document.createElement('div'); el.className = 'dc m-' + motion;
        const sz = s0 + Math.random() * Math.max(0, s1 - s0), [x0, x1, y0, y1] = rectFor(zone);
        const long = motion === 'fall' || motion === 'rise' || motion === 'drift' || motion === 'rain';
        el.style.width = el.style.height = sz.toFixed(0) + 'px';
        // always inside the window: the box is clamped so that even with the motion's own swing nothing is cut off by the edge
        const mg = motion === 'none' ? 2 : motion === 'fall' || motion === 'rise' || motion === 'rain' ? 14 : 12;
        const keep = (pc: number) => `clamp(${mg}px, calc(${pc.toFixed(1)}% - ${(sz / 2).toFixed(0)}px), calc(100% - ${(sz + mg).toFixed(0)}px))`;
        const isSolid = it.overlap !== true && (motion === 'none' || motion === 'sway');
        if (isSolid) {
          // standing things take a free spot (a gap of 6px around each); if there is none, the copy is simply left out
          const W = innerWidth, H = innerHeight, cl = (v: number, hi: number) => Math.max(mg, Math.min(hi, v));
          let spot: { l: number; t: number } | null = null;
          for (let k = 0; k < 40 && !spot; k++) {
            const [a0, a1, b0, b1] = rectFor(zone);
            const l = cl((a0 + Math.random() * (a1 - a0)) / 100 * W - sz / 2, W - sz - mg), t = cl((b0 + Math.random() * (b1 - b0)) / 100 * H - sz / 2, H - sz - mg);
            if (!solid.some(r => l < r.l + r.w + 6 && l + sz + 6 > r.l && t < r.t + r.h + 6 && t + sz + 6 > r.t)) spot = { l, t };
          }
          if (!spot) continue;
          solid.push({ l: spot.l, t: spot.t, w: sz, h: sz });
          el.style.left = spot.l.toFixed(0) + 'px'; el.style.top = spot.t.toFixed(0) + 'px';
        } else {
          el.style.left = keep(x0 + Math.random() * (x1 - x0));
          // falling / rising things travel the whole window height inside their strip; drifting ones cross the width inside theirs
          el.style.top = long && motion !== 'drift' ? '0' : keep(y0 + Math.random() * (y1 - y0));
        }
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
          } else if (motion === 'rain') {
            // slanting rain: the drawing is slanted one way and falls along that same slant; one wind direction at a time
            run(el, wind ? 'dc-rain-r' : 'dc-rain-l', dur * (0.8 + Math.random() * 0.4), 'linear');
            if (wind) svg.style.transform = 'scaleX(-1)';
          } else {
            const d = dur * (0.7 + Math.random() * 0.7);
            run(el, `dc-${motion}`, d, long || motion === 'spin' ? 'linear' : 'ease-in-out');
          }
        }
        // special parts (firework rays, clinking glasses, clock hand...) get a phase of their own; frozen ones stop on their best frame
        const ph = !frozen ? -Math.random() * 10 : svg.querySelector('.fw-ray, .fw-ray-b') ? -1.6 : svg.querySelector('.fw-bloom-main, .fw-bloom-willow') ? -2.3 : svg.querySelector('.clink-left') ? -1.93 : svg.querySelector('.clock-minute') ? -6.3 : -Math.random() * 10;
        svg.style.setProperty('--ph', ph.toFixed(2) + 's');
        if (frozen) el.classList.add('frz');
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
let rsz = 0;
window.addEventListener('resize', () => { clearTimeout(rsz); rsz = window.setTimeout(render, 300); }); // standing things are placed in pixels: place them again for the new size
document.addEventListener('visibilitychange', () => layer?.classList.toggle('paused', document.hidden));

// ---------- settings block ----------
export function decorSettings(): HTMLElement {
  const box = document.createElement('div'); box.className = 'decorbox';
  const h = document.createElement('div'); h.className = 'themecat'; h.textContent = t('Оформление и праздники'); box.append(h);
  const openDir = document.createElement('button'); openDir.className = 'field'; openDir.textContent = t('Открыть папку плагинов');
  openDir.onclick = () => { void invoke<string>('plugins_dir').then(d => invoke('open_default', { path: d })).catch(() => { /* the OS reports it */ }); };
  const again = () => { save(); render(); };
  // ONE thing at a time: pick it in the list, then its mode. Switching replaces the previous one (nothing stays behind).
  const ordered = [...packs].sort((a, b) => Number(!!b.dates) - Number(!!a.dates)); // holidays first
  const row = (label: string, ctl: HTMLElement) => { const r = document.createElement('label'); r.className = 'gamrow'; const s = document.createElement('span'); s.textContent = label; s.style.minWidth = '130px'; r.append(s, ctl); return r; };
  const what = document.createElement('select'); what.className = 'field';
  const add = (parent: HTMLElement, v: string, l: string) => { const o = document.createElement('option'); o.value = v; o.textContent = l; parent.append(o); };
  add(what, 'auto', t('Авто по праздникам')); add(what, 'none', t('Ничего'));
  if (ordered.length) { const g = document.createElement('optgroup'); g.label = t('Наборы'); for (const p of ordered) add(g, p.id, t(p.title)); what.append(g); }
  const pg = document.createElement('optgroup'); pg.label = t('Питомцы');
  add(pg, 'pet:cat', t('Кошка')); add(pg, 'pet:dog', t('Собака')); add(pg, 'pet:spider', t('Паучок')); what.append(pg);
  what.value = [...what.options].some(o => o.value === set.sel) ? set.sel : 'auto';
  const modeSel = document.createElement('select'); modeSel.className = 'field';
  const modeRow = row(t('Режим'), modeSel);
  const fillMode = () => {
    const pet = what.value.startsWith('pet:');
    modeRow.style.display = what.value === 'none' ? 'none' : '';
    modeSel.replaceChildren();
    if (pet) {
      const sp = what.value === 'pet:spider';
      add(modeSel, 'auto', t('Сам решает')); add(modeSel, 'walk', sp ? t('Спускается и поднимается') : t('Только ходит')); add(modeSel, 'rest', sp ? t('Висит') : t('Сидит'));
      add(modeSel, 'prop', sp ? t('Сидит в паутине, ловит мух') : what.value === 'pet:dog' ? t('Грызёт косточку') : t('Пьёт молоко'));
      modeSel.value = set.act;
    } else {
      add(modeSel, 'move', t('Движение')); add(modeSel, 'static', t('Статика'));
      modeSel.value = set.mode;
    }
  };
  what.onchange = () => { set.sel = what.value; fillMode(); again(); };
  modeSel.onchange = () => {
    if (what.value.startsWith('pet:')) set.act = modeSel.value as PetAction;
    else set.mode = modeSel.value as Mode; // one mode for every pack: switching packs keeps it
    again();
  };
  fillMode();
  box.append(row(t('Показывать'), what), modeRow);
  if (!packs.length) {
    const d = document.createElement('div'); d.className = 'dimtxt';
    d.textContent = t('Наборы декораций — это плагины. Нажмите «Скачать наборы…» или положите файл набора (.js) в папку плагинов и перезапустите MiniTerm.');
    box.append(d);
  }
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
  const dl = document.createElement('button'); dl.className = 'field'; dl.textContent = t('Скачать наборы…');
  const panel = document.createElement('div'); panel.className = 'decordl'; panel.hidden = true;
  dl.onclick = () => { panel.hidden = !panel.hidden; if (!panel.hidden) void fillCatalog(panel, () => box.replaceWith(decorSettings())); };
  const btns = document.createElement('div'); btns.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin-top:6px'; btns.append(dl, openDir);
  box.append(btns, panel);
  return box;
}

interface CatEntry { file: string; kind: string; id: string; title: string; uk: string; en: string; holiday: boolean }
/** The "Download" list: packs from the public repository that are not installed yet, tick and download. */
async function fillCatalog(panel: HTMLElement, done: () => void) {
  panel.replaceChildren(Object.assign(document.createElement('div'), { className: 'dimtxt', textContent: t('Загрузка списка…') }));
  let list: CatEntry[] = [];
  try { list = (JSON.parse(await invoke<string>('plugins_catalog')) as { plugins: CatEntry[] }).plugins.filter(p => p.kind === 'decor'); }
  catch (e) { panel.replaceChildren(Object.assign(document.createElement('div'), { className: 'dimtxt', textContent: t('Не удалось получить список') + ': ' + String(e) })); return; }
  const name = (p: CatEntry) => lang === 'uk' ? p.uk : lang === 'en' ? p.en : p.title;
  const fresh = list.filter(p => !packs.some(x => x.id === p.id));
  panel.replaceChildren();
  if (!fresh.length) { panel.append(Object.assign(document.createElement('div'), { className: 'dimtxt', textContent: t('Все наборы из каталога уже установлены') })); return; }
  const checks: [HTMLInputElement, CatEntry][] = [];
  for (const p of fresh) {
    const l = document.createElement('label'); l.className = 'gamrow';
    const c = document.createElement('input'); c.type = 'checkbox'; c.checked = true; checks.push([c, p]);
    const sp = document.createElement('span'); sp.textContent = name(p) + (p.holiday ? ' 🎉' : '');
    l.append(c, sp); panel.append(l);
  }
  const go = document.createElement('button'); go.className = 'field'; go.textContent = t('Скачать выбранные');
  const msg = document.createElement('div'); msg.className = 'dimtxt';
  go.onclick = async () => {
    go.disabled = true; let ok = 0; const bad: string[] = [];
    for (const [c, p] of checks) {
      if (!c.checked) continue;
      msg.textContent = t('Скачиваю') + ' ' + name(p) + '…';
      try { await registerPackSource(await invoke<string>('plugin_install', { file: p.file })); ok++; } catch (e) { bad.push(name(p) + ': ' + String(e)); }
    }
    if (bad.length) { msg.textContent = t('Скачано') + ': ' + ok + '. ' + bad.join('; '); go.disabled = false; }
    else done();
  };
  panel.append(go, msg);
}

// pets need no pack plugin: draw whatever is selected as soon as the page exists
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => render()); else render();
