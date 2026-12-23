const mapleLeaf = `<svg class="decor-leaf-tumble" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M24 43v-9.5"/><path d="M24 33.5l-9 2.5 2-5.2-9-5 4.2-2.2-2.4-6.8 6.8 2 2.4-6.8 4.2 4.2L24 5l.8 11.2 4.2-4.2 2.4 6.8 6.8-2-2.4 6.8 4.2 2.2-9 5 2 5.2z"/><path d="M24 14v19.5M24 27l-8.5-5M24 27l8.5-5M24 22l-5-4M24 22l5-4" stroke-width="1.1"/></svg>`;
const oakLeaf = `<svg class="decor-leaf-tumble" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M24 44v-7"/><path d="M24 37c-4.5 0-7.5-2-7.8-4.5-2.5-.2-4.2-2-3.5-4.4-2.8-1-4-3.8-2.2-6.2-2.6-1.8-2.8-5.4-.2-7.2-.8-2.8 1.2-5.4 4.2-5 .8-3 4.2-4.6 7-3.2C22.4 4.8 25.6 4.8 26.5 6.5c2.8-1.4 6.2.2 7 3.2 3-.4 5 2.2 4.2 5 2.6 1.8 2.4 5.4-.2 7.2 1.8 2.4.6 5.2-2.2 6.2.7 2.4-1 4.2-3.5 4.4-.3 2.5-3.3 4.5-7.8 4.5z"/><path d="M24 11v26M24 31l-6.5-3M24 31l6.5-3M24 24l-8-4M24 24l8-4M24 17l-5.5-3M24 17l5.5-3" stroke-width="1.05"/></svg>`;
const birchLeaf = `<svg class="decor-leaf-tumble" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M24 43v-6.5"/><path d="M24 36.5c-8.5-.5-13.5-6.2-12.5-13.5C12.5 16 17.5 10.5 24 6c6.5 4.5 11.5 10 12.5 17 1 7.3-4 13-12.5 13.5z"/><path d="M24 10v26.5M24 31l-6.5-4.5M24 31l6.5-4.5M24 24l-7.5-4.5M24 24l7.5-4.5M24 17.5l-4.5-3M24 17.5l4.5-3" stroke-width="1.05"/></svg>`;
const rowanLeaf = `<svg class="decor-leaf-tumble" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><path d="M24 44V11"/><path d="M24 11c-2.5-3.5-2.5-6 0-7.5 2.5 1.5 2.5 4 0 7.5z"/><path d="M24 18c-4.5-2.8-8.5-2.5-11 0 3 2.5 7 2.5 11 0zM24 18c4.5-2.8 8.5-2.5 11 0-3 2.5-7 2.5-11 0z"/><path d="M24 26.5c-5-3-9.5-2.5-12 .4 3.4 2.8 7.8 2.6 12-.4zM24 26.5c5-3 9.5-2.5 12 .4-3.4 2.8-7.8 2.6-12-.4z"/><path d="M24 35c-4.2-2.6-8-2.2-10 .5 2.8 2.5 6.6 2.2 10-.5zM24 35c4.2-2.6 8-2.2 10 .5-2.8 2.5-6.6 2.2-10-.5z"/></svg>`;

export default {
  kind: 'decor',
  id: 'autumn',
  title: 'Осень',
  dates: { from: '09-15', to: '11-15' },
  strings: { 'Осень': { uk: 'Осінь', en: 'Autumn' } },
  items: [
    { svg: mapleLeaf, zone: 'sides', count: 3, size: [18, 28], motion: 'fall', speed: 22, slots: [{l: '4%'}, {l: '12%'}, {l: '20%'}], wind: true },
    { svg: oakLeaf, zone: 'sides', count: 3, size: [16, 26], motion: 'fall', speed: 14, slots: [{l: '78%'}, {l: '86%'}, {l: '92%'}], wind: true },
    { svg: birchLeaf, zone: 'sides', count: 4, size: [13, 21], motion: 'fall', speed: 17, slots: [{l: '28%'}, {l: '70%'}, {l: '8%'}, {l: '82%'}], wind: true },
    { svg: rowanLeaf, zone: 'sides', count: 2, size: [18, 28], motion: 'fall', speed: 20, slots: [{l: '16%'}, {l: '88%'}], wind: true },
  ],
};
