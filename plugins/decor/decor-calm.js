const moon = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M31.5 9A15.5 15.5 0 1 0 39 35.5 13 13 0 0 1 31.5 9z"/><circle class="glow" cx="34" cy="18" r="1.4" fill="currentColor" stroke="none"/><circle class="glow" cx="28" cy="13" r="1" fill="currentColor" stroke="none"/></svg>`;
const softStar = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M24 10v28M10 24h28M16 16l16 16M32 16L16 32" stroke-width="1.1"/><circle class="glow" cx="24" cy="24" r="2.2" fill="currentColor" stroke="none"/></svg>`;
const softDot = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.4"><circle class="glow" cx="24" cy="24" r="4.5"/><circle cx="24" cy="24" r="1.5" fill="currentColor" stroke="none"/></svg>`;

export default {
  kind: 'decor',
  id: 'calm',
  title: 'Спокойное',
  strings: { 'Спокойное': { uk: 'Спокійне', en: 'Calm' } },
  items: [
    { svg: moon, zone: 'top', count: 1, size: [30, 40], motion: 'float', speed: 9.5 },
    { svg: softStar, zone: 'edges', count: 4, size: [14, 24], motion: 'twinkle', speed: 5.5 },
    { svg: softDot, zone: 'sides', count: 4, size: [12, 20], motion: 'rise', speed: 24 },
  ],
};
