const ribbon = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M24 14.5C18.5 7 9 7.5 8.5 14c-.4 5.2 6.5 7.2 15.5 3.5M24 14.5c5.5-7.5 15-7 15.5-.5.4 5.2-6.5 7.2-15.5 3.5"/><path d="M11.5 13.8c3-.8 6.5 0 9.5 1.8M36.5 13.8c-3-.8-6.5 0-9.5 1.8" stroke-width="1.1"/><rect x="21" y="13" width="6" height="6" rx="2"/><path d="M22.2 19c-2 7-6 14-10.2 21l5.2-1.8 2.4 4.8c2.2-7 3.8-15 4.4-24M25.8 19c2 7 6 14 10.2 21l-5.2-1.8-2.4 4.8c-2.2-7-3.8-15-4.4-24"/><path class="glow" d="M11 28l1.6-2 1.6 2-1.6 2zM35 26l1.4-1.8 1.4 1.8-1.4 1.8z" stroke-width="1.1"/></svg>`;
const streamer = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M10 8c9 1 13 6 9 11s-10 4-6 10 12 4 21 7l-3.5 3.5"/><path d="M14 5.5c9 1 13 6 9 11s-10 4-6 10 12 4 21 7l-3.5 3.5"/><path d="M10 8l4-2.5M19 19l4-2.5M13 29l4-2.5M34 36l4-2.5" stroke-width="1.1"/><path class="glow" d="M34 11l2-2 2 2-2 2zM8 36l1.5-1.5L11 36l-1.5 1.5z" stroke-width="1.1"/></svg>`;
const curl = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 16c6-7 13-6 14 2s-6 11-10 7c-3-3 1-8 7-8 8 0 11 10 21 10 3 0 5-2 4-4"/><path d="M10 25c4 3 10-1 10-7"/><path class="glow" d="M25 23l1.5-2 1.5 2-1.5 2zM39 16l2 2M41 16l-2 2" stroke-width="1.1"/></svg>`;

export default {
  kind: 'decor',
  id: 'ribbons',
  title: 'Ленточки',
  strings: { 'Ленточки': { uk: 'Стрічки', en: 'Ribbons' } },
  items: [
    { svg: ribbon, zone: 'top', count: 3, size: [28, 40], motion: 'sway', speed: 6.5 },
    { svg: streamer, zone: 'sides', count: 4, size: [20, 32], motion: 'fall', speed: 20 },
    { svg: curl, zone: 'edges', count: 3, size: [18, 28], motion: 'float', speed: 7.5 },
  ],
};
