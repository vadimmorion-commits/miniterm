const peak = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2 42L17.5 14 28 31l6.5-10L46 42H2z"/><path d="M12.5 23l5 3 4.8-3.2M17.5 14l2.5 14-5 14M34.5 21l2.2 10.5M30.5 27.2l4 2.2 3.8-2" stroke-width="1.1"/></svg>`;
const cloud = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 32h23.5a6.5 6.5 0 0 0 .8-13A9 9 0 0 0 18.8 17a7 7 0 0 0-6.8 15z"/></svg>`;
const cloudLong = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><path d="M6 31h35a4.5 4.5 0 0 0 .6-8.9A6 6 0 0 0 31 19a7.5 7.5 0 0 0-13.5 1.5A5.4 5.4 0 0 0 6 31z"/></svg>`;
const cloudPuff = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M14 33h19a5 5 0 0 0 1-9.9 6.5 6.5 0 0 0-11-3.5 5.5 5.5 0 0 0-9 5.5A4.2 4.2 0 0 0 14 33z"/></svg>`;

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
  ],
};
