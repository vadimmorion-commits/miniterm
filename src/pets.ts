// Decoration "pets": a cat, a dog or a spider that lives along the window edge (one at a time).
// Line drawings in the theme colour (stroke = currentColor), no pointer events, so they never get in the way.
// The drawings and their animation classes (pet-*) come from the AI Studio design; the behaviour is a tiny state machine.

export type PetKind = 'cat' | 'dog' | 'spider';
/** auto = the pet decides (walks, stops, scratches, barks, washes, eats, drinks); walk = only moves; rest = sits / hangs still;
 *  prop = dog gnaws a bone, cat drinks milk, spider sits in a corner web and catches flies. */
export type PetAction = 'auto' | 'walk' | 'rest' | 'prop';
type Pose = 'walk' | 'sit' | 'scratch' | 'bark' | 'lick' | 'eat' | 'drink';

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
@keyframes pet-chew-head { 0%,100% { transform: rotate(0) translateY(0) } 45% { transform: rotate(10deg) translateY(2.2px) } }
@keyframes pet-cat-lap { 0%,100% { transform: rotate(6deg) translateY(0) } 50% { transform: rotate(22deg) translateY(3px) } }
@keyframes pet-milk-ripple { 0%,100% { transform: scaleX(.65); opacity: .3 } 50% { transform: scaleX(1.1); opacity: .95 } }
@keyframes pet-crumb-pop { 0% { opacity: 0; transform: translateY(0) scale(.4) } 40% { opacity: 1; transform: translateY(-4px) scale(1) } 100% { opacity: 0; transform: translateY(-9px) scale(.5) } }
@keyframes pet-fly-wing { 0%,100% { transform: rotate(-28deg) scaleY(1) } 50% { transform: rotate(28deg) scaleY(.45) } }
@keyframes pet-web-weave { from { stroke-dashoffset: 100 } to { stroke-dashoffset: 0 } }
@keyframes pet-web-jiggle { 0%,100% { transform: scale(1) } 25% { transform: scale(1.03,.98) } 55% { transform: scale(.98,1.02) } }
#decor-pet .pet-chew-head { animation: pet-chew-head .42s ease-in-out infinite }
#decor-pet .pet-cat-lap { animation: pet-cat-lap .54s ease-in-out infinite }
#decor-pet .pet-milk-ripple { transform-box: fill-box; transform-origin: center; animation: pet-milk-ripple .54s ease-in-out infinite }
#decor-pet .pet-crumb { transform-box: fill-box; transform-origin: center; animation: pet-crumb-pop .58s ease-out infinite }
#decor-pet .pet-fly-wing { transform-box: fill-box; transform-origin: bottom center; animation: pet-fly-wing .09s linear infinite }
#decor-pet .pet-web-weave { stroke-dasharray: 100; stroke-dashoffset: 100; animation: pet-web-weave .9s cubic-bezier(.25,.7,.35,1) forwards }
#decor-pet .pet-web-spiral { stroke-dasharray: 100; stroke-dashoffset: 100; animation: pet-web-weave 1.35s cubic-bezier(.22,.68,.35,1) .45s forwards }
#decor-pet .pet-web-jiggle { transform-origin: top right; animation: pet-web-jiggle .42s ease-in-out 2 }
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


function dogEat(w: number): string {
  const h = Math.round(w * 48 / 64);
  return SVG('0 0 64 48', 1.65, w, h,
    G('pet-dog-tail-fast', '16px 32px', '<path d="M16 32c-4.5-2-6.5-6-5.5-10.5"/>') +
    '<path d="M16 32c4-3 14-3 22-1 2.2.5 3.8 1.5 5 3"/><path d="M16 32c-2 2.5-1 7 2 8.5 4 1.8 12.5 2 18 1.5"/><path d="M20 40l-2 3h4M37 40l2.5 3h3.5"/>' +
    G('pet-chew-head', '41px 29px',
      '<path d="M40 27.5c1.5-4.2 5.5-6.2 9.5-4.8 3.2 1 4.5 3.5 4.8 6l3.2 2c.8.6.5 2-.6 2.5l-3.6 1c-2.2.6-5.2.2-8-1"/>' +
      '<path class="pet-ear" style="transform-origin:44px 25px" d="M44 25c-2.8 1.8-3.8 5.2-2.2 7.5 1.5.5 3-1 3.5-3.2"/>' + dot(49.5, 27.5, 1.2) + dot(57.2, 31.5, 1.3)) +
    dot(42, 34.5, 1.4, 'glow'));
}
function catDrink(w: number): string {
  const h = Math.round(w * 48 / 64);
  return SVG('0 0 64 48', 1.55, w, h,
    G('pet-cat-tail', '16px 26px', '<path d="M16 26c-5-2-8-6-6.5-11 1-3 3.8-4.2 5.2-2.8"/>') +
    '<path d="M16 26c6-3 15-3 22 0 2 1 3.5 2.5 4.8 4.2"/><path d="M16 26c-1.5 2.8-.8 6.5 2.5 7.5 4.5 1.2 12 1.2 17.5.2"/><path d="M19 33v10h2.4M23.5 33.5l.5 9.5h2.2M36 33.5v9.5h2.5"/>' +
    G('pet-cat-lap', '41px 28px',
      '<path d="M41 27.5c1.2-2.2 3-3.5 5.2-3.5l2.2-4 2.4 4.2c1.2.4 2.2 1.2 2.8 2.2l1.8-3.8 1.5 4.2c1 1.6.6 4-1 5.2-1.8 1.4-4.5 1.8-7 1.2"/>' +
      dot(52.2, 28.8, 1) + dot(55.6, 31.2, .9) + '<path d="M55.8 32l4-.4M55.5 33.2l3.8 1" stroke-width="1"/>') +
    dot(42.5, 31.5, 1.15, 'glow'));
}
const boneSvg = (w: number) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${Math.round(w * 0.6)}" viewBox="0 0 32 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 7h14M9 11h14"/><path d="M9 7a3 3 0 1 1-2.5-3.2A3 3 0 1 1 5 9a3 3 0 1 1 1.5 5.2A3 3 0 1 1 9 11"/><path d="M23 7a3 3 0 1 0 2.5-3.2A3 3 0 1 0 27 9a3 3 0 1 0-1.5 5.2A3 3 0 1 0 23 11"/><g class="pet-crumb"><circle cx="15" cy="3" r="1" fill="currentColor" stroke="none"/><circle cx="19" cy="2" r=".8" fill="currentColor" stroke="none"/></g></svg>`;
const bowlSvg = (w: number) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${Math.round(w * 0.58)}" viewBox="0 0 36 20" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="18" cy="7.5" rx="12.5" ry="3.4"/><path d="M5.5 7.5l2.5 8.2c.5 1.6 4.5 2.8 10 2.8s9.5-1.2 10-2.8l2.5-8.2"/><ellipse class="pet-milk-ripple" cx="18" cy="7.5" rx="6.2" ry="1.5" stroke-width="1.1"/><circle class="glow" cx="18" cy="14" r="1.2" fill="currentColor" stroke="none"/></svg>`;
const flySvg = (w: number) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><ellipse class="pet-fly-wing" cx="9.5" cy="8" rx="4.2" ry="2.2" transform="rotate(-24 9.5 8)"/><ellipse class="pet-fly-wing" cx="14.5" cy="8" rx="4.2" ry="2.2" transform="rotate(24 14.5 8)"/><ellipse cx="12" cy="13.5" rx="2.6" ry="3.6" fill="currentColor" stroke="none"/><circle cx="12" cy="9.6" r="1.5" fill="currentColor" stroke="none"/></svg>`;

/** The corner web (10 spokes, scalloped rings) from the AI Studio drawing; hub at (132,46) of a 180 box. */
const HUB = { x: 132, y: 46 };
function webSvg(size: number, weave: boolean): string {
  const angles = [15, 52, 86, 118, 148, 178, 210, 244, 286, 330], rings = [15, 27, 41, 57, 75, 96, 120];
  const clip = (dx: number, dy: number, maxR: number) => {
    let t = maxR;
    if (dx > 0.001) t = Math.min(t, (180 - HUB.x) / dx); if (dx < -0.001) t = Math.min(t, -HUB.x / dx);
    if (dy > 0.001) t = Math.min(t, (180 - HUB.y) / dy); if (dy < -0.001) t = Math.min(t, -HUB.y / dy);
    return Math.max(0, t);
  };
  const sp = angles.map((deg, i) => { const r = deg * Math.PI / 180, dx = Math.cos(r), dy = Math.sin(r), d = clip(dx, dy, i % 2 === 0 ? 132 : 122); return { dx, dy, d, ex: HUB.x + dx * d, ey: HUB.y + dy * d }; });
  const wv = (cls: string, delay: number) => weave ? ` pathLength="100" class="${cls}" style="animation-delay:${delay.toFixed(2)}s"` : '';
  let out = `<g stroke-width=".95" opacity=".72"><path${wv('pet-web-weave', 0)} d="M${HUB.x} ${HUB.y}L180 0M${HUB.x} ${HUB.y}L118 0M${HUB.x} ${HUB.y}L180 74"/></g><g stroke-width=".9" opacity=".82">`;
  sp.forEach((s, i) => { out += `<path${wv('pet-web-weave', i * 0.045)} d="M${HUB.x} ${HUB.y}L${s.ex.toFixed(1)} ${s.ey.toFixed(1)}"/>`; });
  out += '</g><g stroke-width=".75">';
  let n = 0;
  rings.forEach((r, ri) => {
    const prev = ri === 0 ? r * 0.85 : r;
    sp.forEach((a, i) => {
      const b = sp[(i + 1) % sp.length], ra = r * (i % 3 === 0 ? 0.96 : 1.01), rb = prev * ((i + 1) % 3 === 0 ? 0.97 : 1);
      if (a.d < ra * 0.9 || b.d < rb * 0.9) return;
      const ax = HUB.x + a.dx * ra, ay = HUB.y + a.dy * ra, bx = HUB.x + b.dx * rb, by = HUB.y + b.dy * rb;
      if ([ax, ay, bx, by].some(v => v < -1 || v > 181)) return;
      const cx = HUB.x + ((ax + bx) / 2 - HUB.x) * 0.8, cy = HUB.y + ((ay + by) / 2 - HUB.y) * 0.8;
      const op = ri === 0 ? 0.72 : Math.max(0.42, 0.88 - ri * 0.06);
      out += `<path opacity="${op.toFixed(2)}"${wv('pet-web-spiral', 0.32 + n++ * 0.018)} d="M${ax.toFixed(1)} ${ay.toFixed(1)}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}"/>`;
    });
  });
  out += '</g>';
  [[4, 41], [5, 75], [3, 57], [2, 75]].forEach(([si, r], i) => { out += dot(+(HUB.x + sp[si].dx * r).toFixed(1), +(HUB.y + sp[si].dy * r).toFixed(1), i % 2 === 0 ? 1.45 : 1.15, 'glow'); });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 180 180" fill="none" stroke="currentColor" stroke-linecap="round" opacity=".65">${out}</svg>`;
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
  stop = kind === 'spider' ? (action === 'prop' ? runWeb(host, still) : runSpider(host, action, still)) : runWalker(host, kind, action, still);
}

function runWalker(parent: HTMLElement, kind: 'cat' | 'dog', action: PetAction, still: boolean): () => void {
  const w = kind === 'dog' ? 60 : 56, h = Math.round(w * 48 / 64), speed = kind === 'dog' ? 46 : 32;
  const wrap = document.createElement('div'); wrap.className = 'pet'; wrap.style.cssText = `left:0;bottom:2px;width:${w}px;height:${h}px`;
  const body = document.createElement('div'); wrap.append(body); parent.append(wrap);
  let x = rnd(0, Math.max(1, innerWidth - w)), dir = Math.random() < 0.5 ? 1 : -1, pose: Pose = 'walk', until = 0, last = performance.now(), raf = 0;
  body.style.cssText = `position:relative;width:${w}px;height:${h}px`;
  const show = (p: Pose) => {
    pose = p;
    if (p === 'eat' || p === 'drink') {
      // the bone / bowl lies in front of the nose; turn the other way if it would not fit inside the window
      const pw = kind === 'dog' ? 26 : 30, at = (kind === 'dog' ? 0.63 : 0.57) * w;
      if (dir > 0 && x + at + pw > innerWidth) dir = -1; else if (dir < 0 && x + w - at - pw < 0) dir = 1;
      const prop = kind === 'dog' ? boneSvg(pw) : bowlSvg(pw);
      body.innerHTML = (kind === 'dog' ? dogEat(w) : catDrink(w)) + `<div style="position:absolute;left:${at.toFixed(0)}px;bottom:${kind === 'dog' ? -3 : -2}px">${prop}</div>`;
    } else body.innerHTML = kind === 'dog' ? dogSvg(p, w) : catSvg(p, w);
  };
  const next = (now: number) => {
    if (still || action === 'rest') { show('sit'); until = now + 1e9; return; }
    if (action === 'prop') { show(kind === 'dog' ? 'eat' : 'drink'); until = now + 1e9; return; }
    if (action === 'walk' || pose !== 'walk') { show('walk'); until = now + rnd(6, 14) * 1000; if (Math.random() < 0.3) dir = -dir; return; }
    const specials: Pose[] = kind === 'dog' ? ['sit', 'scratch', 'bark', 'eat'] : ['sit', 'lick', 'drink'];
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

/** Spider in a corner web: the web is woven, a fly lands in it, the spider runs to it, eats it and goes back to the hub. */
function runWeb(parent: HTMLElement, still: boolean): () => void {
  const S = 150, k = S / 180, hx = HUB.x * k, hy = HUB.y * k, sw = 26, sh = Math.round(sw * 48 / 56);
  const box = document.createElement('div'); box.className = 'pet'; box.style.cssText = `right:0;top:0;width:${S}px;height:${S}px`;
  const webEl = document.createElement('div'); webEl.style.cssText = `position:absolute;inset:0;transform-origin:top right`;
  webEl.innerHTML = webSvg(S, !still);
  const spider = document.createElement('div'); spider.style.cssText = `position:absolute;left:0;top:0;width:${sw}px;height:${sh}px;opacity:0;transition:transform .9s ease-in-out,opacity .6s`;
  box.append(webEl, spider); parent.append(box);
  let cancelled = false, ang = 0; const timers = new Set<number>();
  const sleep = (ms: number) => new Promise<void>(r => { const t = window.setTimeout(() => { timers.delete(t); r(); }, ms); timers.add(t); });
  const draw = (m: boolean) => { spider.innerHTML = spiderSvg(m, sw); };
  const put = (cx: number, cy: number, a: number) => {
    ang += ((a - ang + 540) % 360) - 180; // shortest turn
    spider.style.transform = `translate(${(cx - sw / 2).toFixed(1)}px,${(cy - sh / 2).toFixed(1)}px) rotate(${ang.toFixed(0)}deg)`;
  };
  const toward = (dx: number, dy: number) => Math.atan2(-dx, dy) * 180 / Math.PI; // the head (down in the drawing) looks at the target
  draw(false); put(hx, hy, 0);
  (async () => {
    await sleep(still ? 50 : 1900); if (cancelled) return;
    spider.style.opacity = '1';
    if (still) return;
    while (!cancelled) {
      await sleep(rnd(4000, 9000));
      const a = rnd(100, 170) * Math.PI / 180, r = rnd(0.2, 0.42) * S, tx = hx + Math.cos(a) * r, ty = hy + Math.sin(a) * r;
      const fly = document.createElement('div'); fly.style.cssText = 'position:absolute;left:0;top:0;width:16px;height:16px'; fly.innerHTML = flySvg(16); box.append(fly);
      const frames: Keyframe[] = [], x0 = tx - 280, y0 = ty - 40;
      for (let i = 0; i <= 14; i++) { const t = i / 14; frames.push({ transform: `translate(${(x0 + (tx - x0) * t - 8).toFixed(0)}px,${(y0 + (ty - y0) * t + Math.sin(t * 17) * 16 * (1 - t) - 8).toFixed(0)}px) rotate(${(Math.sin(t * 11) * 25).toFixed(0)}deg)`, opacity: i === 0 ? 0 : 1 }); }
      fly.animate(frames, { duration: 1800, fill: 'forwards', easing: 'ease-out' });
      await sleep(1850); if (cancelled) return;
      webEl.style.animation = 'none'; void webEl.offsetWidth; webEl.style.animation = 'pet-web-jiggle .42s ease-in-out 2';
      await sleep(700); if (cancelled) return;
      const len = Math.hypot(tx - hx, ty - hy) || 1, gx = tx - (tx - hx) / len * 9, gy = ty - (ty - hy) / len * 9;
      draw(true); put(gx, gy, toward(tx - hx, ty - hy));
      await sleep(1000); if (cancelled) return;
      fly.remove(); draw(false);
      await sleep(700); if (cancelled) return;
      draw(true); put(hx, hy, toward(hx - tx, hy - ty));
      await sleep(1000); if (cancelled) return;
      draw(false); put(hx, hy, 0);
    }
  })();
  return () => { cancelled = true; timers.forEach(clearTimeout); };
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
