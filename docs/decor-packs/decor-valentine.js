const heart = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M24 39s-13.5-8.2-13.5-18.2a7.5 7.5 0 0 1 13.5-4.5 7.5 7.5 0 0 1 13.5 4.5C37.5 30.8 24 39 24 39z"/></svg>`;
const heartBig = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M24 41S9.5 31.8 9.5 20.6a8.2 8.2 0 0 1 14.5-5.2 8.2 8.2 0 0 1 14.5 5.2C38.5 31.8 24 41 24 41z"/><path d="M14.5 20.5a4.5 4.5 0 0 1 4.2-4.8" stroke-width="1.2"/><path class="glow" d="M35.5 10l3.5-3.5M38 14h3.5M33 7.5V4" stroke-width="1.2"/><circle class="glow" cx="19" cy="21" r="1.4" fill="currentColor" stroke="none"/></svg>`;
const envelope = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="13" width="36" height="24" rx="2.5"/><path d="M6.8 14.5L24 27.5l17.2-13M6.8 35.5l11.5-10M41.2 35.5l-11.5-10" stroke-width="1.2"/><path class="glow" d="M24 28.5s-4-2.4-4-5a2.2 2.2 0 0 1 4-1.3 2.2 2.2 0 0 1 4 1.3c0 2.6-4 5-4 5z" fill="currentColor" stroke="none"/></svg>`;
const rose = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M24 22.5v22M24 33c-5.5-.5-8.5-3.5-9.5-7 4.2-.2 7.5 1.8 9.5 7zM24 30.2c5.2-.5 8.2-3.2 9-6.5-4-.2-7.2 1.6-9 6.5z"/><path d="M16.5 15.2a7.5 7.5 0 0 0 15 0c0-4.2-3-7.8-7.5-9.2-4.5 1.4-7.5 5-7.5 9.2z"/><path d="M19.5 14.2c1.2 2.8 7.8 2.8 9 0-1.2-2.6-7.8-2.6-9 0zM22 14.2a2 2 0 0 0 4 0" stroke-width="1.2"/></svg>`;

export default {
  kind: 'decor',
  id: 'valentine',
  title: 'День Святого Валентина',
  dates: { from: '02-10', to: '02-15' },
  strings: { 'День Святого Валентина': { uk: 'День Святого Валентина', en: 'Valentine's Day' } },
  items: [
    { svg: heart, zone: 'sides', count: 6, size: [14, 22], motion: 'rise', speed: 17 },
    { svg: heartBig, zone: 'edges', count: 3, size: [26, 38], motion: 'pulse', speed: 4.2 },
    { svg: envelope, zone: 'edges', count: 2, size: [26, 34], motion: 'float', speed: 6.5 },
    { svg: rose, zone: 'bottom', count: 2, size: [32, 42], motion: 'sway', speed: 7 },
  ],
};
