// Decoration "pets": a cat, a dog or a spider that lives along the window edge (one at a time).
// Line drawings in the theme colour (stroke = currentColor), no pointer events, so they never get in the way.
// The drawings and their animation classes (pet-*) come from the AI Studio design; the behaviour is a tiny state machine.

export type PetKind = 'cat' | 'dog' | 'spider';
/** auto = the pet decides (walks, stops, scratches, barks, washes); walk = only moves; rest = sits / hangs still. */
export type PetAction = 'auto' | 'walk' | 'rest';
type Pose = 'walk' | 'sit' | 'scratch' | 'bark' | 'lick';

export const PET_CSS = `
@keyframes dc-glow { 0%,100% { opacity: .12 } 45%,60% { opacity: 1 } }
@keyframes pet-leg-a { 0%,100% { transform: rotate(-22deg) } 50% { transform: rotate(22deg) } }
@keyframes pet-leg-b { 0%,100% { transform: rotate(22deg) } 50% { transform: rotate(-22deg) } }
@keyframes pet-cat-leg-a { 0%,100% { transform: rotate(-16deg) } 50% { transform: rotate(16deg) } }
@keyframes pet-cat-leg-b { 0%,100% { transform: rotate(16deg) } 50% { transform: rotate(-16deg) } }
@keyframes pet-body-trot { 0%,100% { transform: translateY(0) } 25% { transform: translateY(-1.8px) } 50% { transform: translateY(0) } 75% { transform: translateY(-1.4px) } }
@keyframes pet-body-glide { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-1px) } }
@keyframes pet-tail-wag { 0%,100% { transform: rotate(-24deg) } 50% { transform: rotate(28deg) } }
@keyframes pet-cat-tail { 0%,100% { transform: rotate(-12deg) } 50% { transform: rotate(14deg) } }
@keyframes pet-ear-bob { 0%,100% { transform: rotate(-6deg) } 50% { transform: rotate(6deg) } }
@keyframes pet-blink { 0%,92%,100% { transform: scaleY(1) } 95%,97% { transform: scaleY(.12) } }
@keyframes pet-spider-a { 0%,100% { transform: rotate(-12deg) } 50% { transform: rotate(12deg) } }
@keyframes pet-spider-b { 0%,100% { transform: rotate(12deg) } 50% { transform: rotate(-12deg) } }
@keyframes pet-pendulum { 0%,100% { transform: rotate(-3.5deg) } 50% { transform: rotate(3.5deg) } }
@keyframes pet-scratch-leg { 0%,100% { transform: rotate(-18deg) } 50% { transform: rotate(16deg) } }
@keyframes pet-scratch-ear { 0%,100% { transform: rotate(-14deg) } 50% { transform: rotate(10deg) } }
@keyframes pet-bark-head { 0%,100% { transform: rotate(0) } 35%,60% { transform: rotate(-14deg) translateY(-1px) } }
@keyframes pet-bark-arc { 0% { opacity: 0; transform: translateX(-2px) scale(.7) } 35% { opacity: 1; transform: translateX(1px) scale(1) } 100% { opacity: 0; transform: translateX(6px) scale(1.25) } }
@keyframes pet-lick-paw { 0%,100% { transform: rotate(-16deg) translateY(0) } 50% { transform: rotate(-34deg) translateY(-2px) } }
@keyframes pet-lick-head { 0%,100% { transform: rotate(0) translateY(0) } 50% { transform: rotate(11deg) translateY(1.8px) } }
#decor-pet { position: fixed; inset: 0; z-index: 101; pointer-events: none; overflow: hidden; color: var(--decor-color, var(--accent)); }
#decor-pet.still * { animation-play-state: paused !important; }
#decor-pet .pet { position: absolute; will-change: transform; }
#decor-pet svg { display: block; overflow: visible; }
#decor-pet .pet-dog-leg-a { animation: pet-leg-a .56s ease-in-out infinite }
#decor-pet .pet-dog-leg-b { animation: pet-leg-b .56s ease-in-out infinite }
#decor-pet .pet-dog-body { animation: pet-body-trot .56s ease-in-out infinite }
#decor-pet .pet-dog-tail { animation: pet-tail-wag .42s ease-in-out infinite }
#decor-pet .pet-dog-tail-fast { animation: pet-tail-wag .16s ease-in-out infinite }
#decor-pet .pet-ear { animation: pet-ear-bob .56s ease-in-out infinite }
#decor-pet .pet-cat-leg-a { animation: pet-cat-leg-a .88s ease-in-out infinite }
#decor-pet .pet-cat-leg-b { animation: pet-cat-leg-b .88s ease-in-out infinite }
#decor-pet .pet-cat-body { animation: pet-body-glide .88s ease-in-out infinite }
#decor-pet .pet-cat-tail { animation: pet-cat-tail 1.9s ease-in-out infinite }
#decor-pet .pet-eye { transform-box: fill-box; transform-origin: center; animation: pet-blink 4.2s linear infinite }
#decor-pet .pet-spider-a { animation: pet-spider-a .48s ease-in-out infinite }
#decor-pet .pet-spider-b { animation: pet-spider-b .48s ease-in-out infinite }
#decor-pet .pet-scratch-leg { animation: pet-scratch-leg .22s ease-in-out infinite }
#decor-pet .pet-scratch-ear { animation: pet-scratch-ear .22s ease-in-out infinite }
#decor-pet .pet-bark-head { animation: pet-bark-head .65s ease-in-out infinite }
#decor-pet .pet-bark-arc { transform-box: fill-box; transform-origin: left center; animation: pet-bark-arc .65s ease-out infinite }
#decor-pet .pet-lick-paw { animation: pet-lick-paw .72s ease-in-out infinite }
#decor-pet .pet-lick-head { animation: pet-lick-head .72s ease-in-out infinite }
#decor-pet .glow { animation: dc-glow 3s ease-in-out infinite }
`;

const G = (cls: string, origin: string, inner: string) => `<g class="${cls}" style="transform-origin:${origin}">${inner}</g>`;
const SVG = (vb: string, sw: number, w: number, h: number, inner: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${vb}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
const dot = (cx: number, cy: number, r: number, cls = '') => `<circle${cls ? ` class="${cls}"` : ''} cx="${cx}" cy="${cy}" r="${r}" fill="currentColor" stroke="none"/>`;

function dogSvg(pose: Pose, w: number): string {
  const h = Math.round(w * 48 / 64);
  if (pose === 'sit' || pose === 'scratch' || pose === 'bark') {
    const scr = pose === 'scratch', bark = pose === 'bark';
    return SVG('0 0 64 48', 1.65, w, h,
      G(bark ? 'pet-dog-tail-fast' : 'pet-dog-tail', '19px 36px', '<path d="M19 36c-5-2-7-7-5-12"/>') +
      '<path d="M22 43h14c2 0 4-1 5-3"/><path d="M35 23c-4 1-11 7-14 14-1.5 3.5 0 6 3 6h5"/>' +
      (scr ? G('pet-scratch-leg', '25px 38px', '<path d="M25 38l8-11 4.5-6.5"/><path d="M37.5 20.5l2.5 1.5" stroke-width="1.9"/>') : '<path d="M23 36c3-3 7-2 8 2 .8 2.5-.5 5-3 5"/>') +
      '<path d="M37 22c2 5 2 11 1.5 21h3.2"/><path d="M42.5 26c1.5 6 1.5 11 1 17h3"/>' +
      G(bark ? 'pet-bark-head' : '', '38px 22px',
        '<path d="M35 19c0-5 3.5-8.5 8-8.5 3.8 0 6.5 2 7.5 4.8l4.2 1.2c1.2.4 1.5 2 .5 3l-2.8 2.4c-1.8 1.5-4.5 2-7.4 1.5"/>' +
        (bark ? '<path d="M51 20.5l3.5 1.8" stroke-width="1.4"/>' : '') +
        `<path class="${scr ? 'pet-scratch-ear' : 'pet-ear'}" style="transform-origin:39px 13px" d="M39.5 13.5c-3 1.5-4.5 5.5-3.2 8.5 1.8.8 3.6-1 4.2-4"/>` +
        dot(45.8, 16.2, 1.35, 'pet-eye') + dot(54.2, 17.8, 1.4)) +
      (bark ? '<g class="pet-bark-arc" stroke-width="1.25"><path d="M57 12c2.2 2 2.2 5.2 0 7.2"/><path d="M60 9.5c3.4 3.2 3.4 8.5 0 11.8"/></g>' : '') +
      '<path d="M36 22.8c2.6 1.6 5.4 2.2 8 1.6" stroke-width="1.4"/>' + dot(42.5, 27.2, 1.6, 'glow'));
  }
  return SVG('0 0 64 48', 1.65, w, h,
    G('pet-dog-leg-b', '20px 31px', '<path d="M20 31l-1 11.5h3"/>') +
    G('pet-dog-leg-a', '38px 31px', '<path d="M38 31l-.8 11.5h3"/>') +
    G('pet-dog-body', '', G('pet-dog-tail', '17px 25px', '<path d="M17 25c-4.5-1.5-7.5-5.5-7.5-10"/>') +
      '<path d="M17 25.5c4-2 13-2 21-.8 2 .3 3.5-.2 4.5-1.5"/><path d="M17 25.5c-2.2 2-1.8 6.5 1.5 7.5 3.8 1 13.5 1.2 19.5.2 3-.5 5-2.5 5.4-5.5"/>' +
      '<path d="M39 22.8c-.8-4.8 2-9.5 6.8-9.5 3.6 0 6.2 1.9 7.2 4.5l4.2 1c1.2.3 1.4 1.8.4 2.8l-2.6 2.2c-1.8 1.5-4.4 2-7.2 1.5"/>' +
      '<path class="pet-ear" style="transform-origin:42.5px 15.5px" d="M42.8 15.5c-3 1.5-4.2 5.4-2.8 8.2 1.7.8 3.4-1 4-3.8"/>' +
      dot(48.8, 18.2, 1.35, 'pet-eye') + dot(57, 19.6, 1.4) + '<path d="M39.5 24c2.4 1.5 4.8 2 7.2 1.4" stroke-width="1.35"/>' + dot(44.8, 28, 1.5, 'glow')) +
    G('pet-dog-leg-a', '23px 31px', '<path d="M23 31v11.5h3.2"/>') +
    G('pet-dog-leg-b', '41px 31px', '<path d="M41 31v11.5h3.2"/>'));
}

function catSvg(pose: Pose, w: number): string {
  const h = Math.round(w * 48 / 64);
  if (pose === 'sit' || pose === 'lick') {
    const lick = pose === 'lick';
    return SVG('0 0 64 48', 1.55, w, h,
      G('pet-cat-tail', '24px 41px', '<path d="M24 41c-6.5 1-11.5-2.5-10.5-8.5.8-4.5 5-6 3.5-10.5"/>') +
      '<path d="M35 20.5c-5 2.5-10.5 10.5-11 18.5-.2 2.8 1.5 4 4.2 4h14.5"/><path d="M37 22c1 6 .8 12.5 0 21"/>' +
      (lick ? G('pet-lick-paw', '41px 30px', '<path d="M41 30c4.2-1.5 6.8-4.8 7.5-8.5"/><circle cx="48.8" cy="20.8" r="1.7"/>') : '<path d="M41.5 23c1.5 6 1.8 12.5 1.2 20"/>') +
      G(lick ? 'pet-lick-head' : '', '41px 21px',
        '<path d="M35 19.5c-.6-2.5-.2-4.8 1.2-6.5L37.5 7l4 4.2c1.4-.4 3-.4 4.4 0L49.5 7l1 5.8c1.5 1.8 1.5 4.8 0 6.8-1.5 2-4.4 3.2-7.5 3.2"/>' +
        (lick ? '<path d="M45 15.8c1-.8 2-.8 2.8 0" stroke-width="1.25"/>' : dot(46.2, 15.8, 1.25, 'pet-eye')) +
        dot(50.8, 17.8, 1) + '<path d="M51 18.5l5.5-.8M50.8 19.8l5 1.2" stroke-width="1.05"/>') +
      dot(41.5, 24.5, 1.2, 'glow'));
  }
  return SVG('0 0 64 48', 1.55, w, h,
    G('pet-cat-leg-b', '20px 30.5px', '<path d="M20 30.5l-1 12h2.4"/>') +
    G('pet-cat-leg-a', '37.5px 30.5px', '<path d="M37.5 30.5l-.6 12h2.4"/>') +
    G('pet-cat-body', '', G('pet-cat-tail', '18px 24px', '<path d="M18 24c-6-1-9.5-5.5-8.5-10.5.6-3.2 3.5-5 5.5-3.8"/>') +
      '<path d="M18 24.5c5.5-1.5 13-1.5 19.5-.2 2.2.4 3.8-1 4.5-3"/><path d="M18 24.5c-1.8 2.2-1 6.5 2 7.2 4.5 1 12.5 1.2 18.5.4 3.2-.5 5.2-2.8 5.2-6"/>' +
      '<path d="M41.2 21c-.4-2.4.2-4.6 1.6-6.2L44 9l3.8 4c1.4-.4 3-.4 4.4 0L55.5 9l.8 5.8c1.3 1.7 1.3 4.5-.2 6.2-1.6 1.8-4.4 2.8-7.2 2.6"/>' +
      dot(51, 17.2, 1.25, 'pet-eye') + dot(55.6, 19.2, 1) + '<path d="M55.8 19.8l5-.8M55.6 21l4.6 1.2" stroke-width="1.05"/>' + dot(44.2, 25.5, 1.2, 'glow')) +
    G('pet-cat-leg-a', '23.5px 30.5px', '<path d="M23.5 30.5v12h2.6"/>') +
    G('pet-cat-leg-b', '40.5px 30.5px', '<path d="M40.5 30.5v12h2.6"/>'));
}

function spiderSvg(moving: boolean, w: number): string {
  const h = Math.round(w * 48 / 56);
  return SVG('0 0 56 48', 1.5, w, h,
    G(moving ? 'pet-spider-a' : '', '28px 25px', '<path d="M23 23c-6-5-11-6-16-2"/><path d="M23 27c-7 2-12 5-15 11"/><path d="M33 24c7-3 12-2 17 2"/><path d="M33 29c6 4 10 8 12 14"/>') +
    G(moving ? 'pet-spider-b' : '', '28px 25px', '<path d="M23 25c-7-2-12-1-17 3"/><path d="M23 29c-6 4-10 8-12 14"/><path d="M33 22c6-5 11-6 16-2"/><path d="M33 27c7 2 12 5 15 11"/>') +
    '<ellipse cx="28" cy="18.5" rx="6.8" ry="8"/><circle cx="28" cy="29.2" r="4.6"/>' +
    '<path class="glow" d="M28 14.5l2.2 4-2.2 4-2.2-4z" fill="currentColor" stroke="none"/>' +
    dot(26.2, 30.2, 1, 'pet-eye') + dot(29.8, 30.2, 1, 'pet-eye'));
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
let host: HTMLElement | null = null;
let style: HTMLStyleElement | null = null;
let stop: (() => void) | null = null;
let current = '';

/** Show the given pet (or none). Calling it again with the same arguments does nothing; with different ones the old pet is removed first. */
export function setPet(kind: PetKind | null, action: PetAction, opacity: number) {
  if (host) host.style.opacity = String(opacity);
  const key = kind ? `${kind}:${action}` : '';
  if (key === current) return;
  stop?.(); stop = null; host?.replaceChildren(); current = key;
  if (!kind) { host?.remove(); host = null; return; }
  if (!style) { style = document.createElement('style'); style.textContent = PET_CSS; document.head.append(style); }
  if (!host) { host = document.createElement('div'); host.id = 'decor-pet'; host.setAttribute('aria-hidden', 'true'); document.body.append(host); }
  host.style.opacity = String(opacity);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  host.classList.toggle('still', still);
  stop = kind === 'spider' ? runSpider(host, action, still) : runWalker(host, kind, action, still);
}

function runWalker(parent: HTMLElement, kind: 'cat' | 'dog', action: PetAction, still: boolean): () => void {
  const w = kind === 'dog' ? 60 : 56, h = Math.round(w * 48 / 64), speed = kind === 'dog' ? 46 : 32;
  const wrap = document.createElement('div'); wrap.className = 'pet'; wrap.style.cssText = `left:0;bottom:2px;width:${w}px;height:${h}px`;
  const body = document.createElement('div'); wrap.append(body); parent.append(wrap);
  let x = rnd(0, Math.max(1, innerWidth - w)), dir = Math.random() < 0.5 ? 1 : -1, pose: Pose = 'walk', until = 0, last = performance.now(), raf = 0;
  const show = (p: Pose) => { pose = p; body.innerHTML = kind === 'dog' ? dogSvg(p, w) : catSvg(p, w); };
  const next = (now: number) => {
    if (still || action === 'rest') { show('sit'); until = now + 1e9; return; }
    if (action === 'walk' || pose !== 'walk') { show('walk'); until = now + rnd(6, 14) * 1000; if (Math.random() < 0.3) dir = -dir; return; }
    const specials: Pose[] = kind === 'dog' ? ['sit', 'scratch', 'bark'] : ['sit', 'lick'];
    show(specials[Math.floor(Math.random() * specials.length)]); until = now + rnd(2.5, 5) * 1000;
  };
  next(last);
  const tick = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    const max = Math.max(0, innerWidth - w);
    if (pose === 'walk' && !still) { x += dir * speed * dt; if (x < 0) { x = 0; dir = 1; } else if (x > max) { x = max; dir = -1; } }
    x = Math.min(x, max);
    if (now > until) next(now);
    wrap.style.transform = `translateX(${x.toFixed(1)}px)`;
    body.style.transform = dir < 0 ? 'scaleX(-1)' : '';
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(raf);
}

function runSpider(parent: HTMLElement, action: PetAction, still: boolean): () => void {
  const w = 40, h = Math.round(w * 48 / 56);
  const wrap = document.createElement('div'); wrap.className = 'pet'; wrap.style.cssText = `top:0;width:${w}px;height:0`;
  const thread = document.createElement('div'); thread.style.cssText = 'position:absolute;left:50%;top:0;width:1px;margin-left:-.5px;background:currentColor;opacity:.8';
  const bug = document.createElement('div'); bug.style.cssText = `position:absolute;left:0;width:${w}px;height:${h}px`;
  const sway = document.createElement('div'); bug.append(sway);
  // the whole thread with the spider swings like a pendulum from the window edge (the thread is what moves, the spider hangs on it)
  wrap.style.transformOrigin = '50% 0';
  wrap.style.animation = `pet-pendulum ${rnd(3.4, 4.4).toFixed(1)}s ease-in-out ${(-Math.random() * 4).toFixed(1)}s infinite`;
  wrap.append(thread, bug); parent.append(wrap);
  let len = 0, goal = 0, phase: 'down' | 'hang' | 'up' | 'wait' = 'wait', until = 0, last = performance.now(), raf = 0;
  const draw = (m: boolean) => { sway.innerHTML = spiderSvg(m, w); };
  const start = (now: number) => {
    wrap.style.left = rnd(8, Math.max(9, innerWidth - w - 8)).toFixed(0) + 'px';
    goal = rnd(50, Math.min(180, innerHeight * 0.3)); phase = 'down'; draw(true); until = now;
  };
  draw(false); start(last);
  if (still) { len = goal; phase = 'hang'; draw(false); until = 1e18; }
  const tick = (now: number) => {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (phase === 'down') { len += 20 * dt; if (len >= goal) { len = goal; phase = 'hang'; draw(false); until = now + (action === 'rest' ? 1e9 : rnd(3, 7) * 1000); } }
    else if (phase === 'hang' && now > until) { phase = 'up'; draw(true); }
    else if (phase === 'up') { len -= 26 * dt; if (len <= 0) { len = 0; phase = 'wait'; draw(false); until = now + rnd(2, 6) * 1000; } }
    else if (phase === 'wait' && now > until) start(now);
    thread.style.height = len.toFixed(1) + 'px';
    bug.style.top = (len - h * 0.22).toFixed(1) + 'px'; // the thread is tied to the abdomen (top of the drawing), not the mouth
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(raf);
}
