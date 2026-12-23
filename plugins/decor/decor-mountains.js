const peak = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 42L17.5 14 28 31l6.5-10L46 42H2z"/><path d="M12.5 23l5 3 4.8-3.2M17.5 14l2.5 14-5 14M34.5 21l2.2 10.5M30.5 27.2l4 2.2 3.8-2" stroke-width="1.1"/></svg>`;
const cloud = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 32h23.5a6.5 6.5 0 0 0 .8-13A9 9 0 0 0 18.8 17a7 7 0 0 0-6.8 15z"/></svg>`;
const cloudLong = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><path d="M6 31h35a4.5 4.5 0 0 0 .6-8.9A6 6 0 0 0 31 19a7.5 7.5 0 0 0-13.5 1.5A5.4 5.4 0 0 0 6 31z"/></svg>`;
const cloudPuff = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M14 33h19a5 5 0 0 0 1-9.9 6.5 6.5 0 0 0-11-3.5 5.5 5.5 0 0 0-9 5.5A4.2 4.2 0 0 0 14 33z"/></svg>`;
const sun = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><g class="decor-day-sun"><circle class="glow" cx="24" cy="24" r="7.5"/><path class="glow" d="M24 6v6M24 36v6M6 24h6M36 24h6M11.3 11.3l4.2 4.2M32.5 32.5l4.2 4.2M36.7 11.3l-4.2 4.2M15.5 32.5l-4.2 4.2"/><path d="M17.2 7.4l1.5 3.6M30.8 7.4l-1.5 3.6M40.6 17.2l-3.6 1.5M40.6 30.8l-3.6-1.5M30.8 40.6l-1.5-3.6M17.2 40.6l1.5-3.6M7.4 30.8l3.6-1.5M7.4 17.2l3.6 1.5" stroke-width="1.1"/></g></svg>`;
const moon = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><g class="decor-day-night"><path d="M31.5 9A15.5 15.5 0 1 0 39 35.5 13 13 0 0 1 31.5 9z"/><circle class="glow" cx="34" cy="18" r="1.4" fill="currentColor" stroke="none"/><circle class="glow" cx="28" cy="13" r="1" fill="currentColor" stroke="none"/></g></svg>`;
const star = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><g class="decor-day-night"><path d="M24 10v28M10 24h28M16 16l16 16M32 16L16 32" stroke-width="1.1"/><circle class="glow" cx="24" cy="24" r="2.2" fill="currentColor" stroke="none"/></g></svg>`;

export default {
  kind: 'decor',
  id: 'mountains',
  title: 'Горы (день / ночь)',
  strings: { 'Горы (день / ночь)': { uk: 'Гори (день / ніч)', en: 'Mountains (day / night)' } },
  items: [
    { svg: peak, zone: 'bottom', count: 3, size: [36, 44], motion: 'none' },
    { svg: cloud, zone: 'top', count: 1, size: [28, 38], motion: 'drift', speed: 62 },
    { svg: cloudLong, zone: 'top', count: 1, size: [32, 44], motion: 'drift', speed: 78 },
    { svg: cloudPuff, zone: 'top', count: 1, size: [22, 32], motion: 'drift', speed: 54 },
    { svg: sun, zone: 'top', count: 1, size: [32, 42], motion: 'none', slots: [{r: '12%', t: '48px', w: 42}] },
    { svg: moon, zone: 'top', count: 1, size: [28, 38], motion: 'none', slots: [{r: '14%', t: '48px', w: 38}] },
    { svg: star, zone: 'top', count: 2, size: [13, 20], motion: 'none', slots: [{l: '16%', t: '56px', w: 20}, {l: '34%', t: '46px', w: 17}] },
  ],
};
