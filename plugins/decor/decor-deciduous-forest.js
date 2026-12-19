const oak = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M18.5 44c2.2-2.2 3.5-6 3.5-11.5 0-5-.8-9-2-12.5M29.5 44c-2.2-2.2-3.5-6-3.5-11.5 0-5 .8-9 2-12.5M14 44h20"/><g class="crown-breeze"><path d="M11 26c-4-1.5-5.5-6.5-2.5-10 1-3.5 4.5-6 8-5.5 2.2-4.5 8.5-6 13-3.5 4.5-1.5 9.5 1.5 10.2 6 3.8 2 4.5 7 1.5 10.2-2.2 3-7 4.2-10.8 2.8-3.8 2.2-9 2.2-12.8 0-2.5 1-5 .8-6.6 0z"/><path d="M15 16c2-1.8 4.8-2 7-.5M27 14c2.5-1.5 5.2-1 7 1" stroke-width="1.1"/></g></svg>`;
const oakWide = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 44c1.2-3 1.5-7 1.5-13M28 44c-1.2-3-1.5-7-1.5-13M13 44h22"/><g class="crown-breeze"><path d="M7 29c-3.5-1.5-4.5-6-1.5-9.5 1.2-4 5-6.2 9.5-5.2 2.8-4.2 9-5.5 14-2.5 4.8-1 10 1.8 10.8 6.2 3.5 2.2 3.8 7 1 10-2.8 2.8-7.5 3.8-11.5 2-4.2 2.2-9.5 2-13.5-.2-3 1-6.5.8-8.8-.8z"/></g></svg>`;
const birch = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 44c.5-9 .8-18 .2-26M29 44c-.4-8 0-16 .8-23M13 44h22"/><path d="M19 38h2.2M19.5 32h2.2M20 26h2M28.2 35h2M28.8 29h2" stroke-width="1.2"/><g class="crown-breeze"><path d="M20.2 21c-4.5-2-7.2-6-6.2-10.5 1-4.2 5-6.8 8.5-5.5 3.2-1.5 7.2 1 8 5.2.8 4.2-2 8.5-6.2 10.5"/><path d="M29.8 23c3.8-.5 6.8-3 7.5-6.5.8-4-2-7.5-5.8-8" stroke-width="1.2"/></g></svg>`;
const leaf = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M24 43v-9.5"/><path d="M24 33.5l-9 2.5 2-5.2-9-5 4.2-2.2-2.4-6.8 6.8 2 2.4-6.8 4.2 4.2L24 5l.8 11.2 4.2-4.2 2.4 6.8 6.8-2-2.4 6.8 4.2 2.2-9 5 2 5.2z"/><path d="M24 14v19.5M24 27l-8.5-5M24 27l8.5-5M24 22l-5-4M24 22l5-4" stroke-width="1.1"/></svg>`;

export default {
  kind: 'decor',
  id: 'deciduous-forest',
  title: 'Лиственный лес',
  strings: { 'Лиственный лес': { uk: 'Листяний ліс', en: 'Deciduous forest' } },
  items: [
    { svg: oak, zone: 'bottom', count: 2, size: [36, 44], motion: 'none' },
    { svg: oakWide, zone: 'bottom', count: 1, size: [32, 42], motion: 'none' },
    { svg: birch, zone: 'bottom', count: 2, size: [30, 42], motion: 'none' },
    { svg: leaf, zone: 'sides', count: 5, size: [16, 26], motion: 'fall', speed: 20 },
  ],
};
