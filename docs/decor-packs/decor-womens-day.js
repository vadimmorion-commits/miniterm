const petal = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M24 8c7.5 5.8 10.5 14.5 7.2 23-2 4.8-5 7.5-7.2 8.2-2.2-.7-5.2-3.4-7.2-8.2C13.5 22.5 16.5 13.8 24 8z"/><path d="M24 14v21M24 22l-4-3M24 26l4-3" stroke-width="1.1"/></svg>`;
const butterfly = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M24 15v18M22 13l-3-4.5M26 13l3-4.5"/><path d="M24 20.5C18.5 12.5 7 11.5 7.5 20.5c.4 5.8 6.8 7.5 16.5 4.2M24 20.5c5.5-8 17-9 16.5 0-.4 5.8-6.8 7.5-16.5 4.2"/><path d="M24 25c-5.5 2-10.5 6.8-8.5 11.5 1.8 4 7.5 1.8 8.5-4.8M24 25c5.5 2 10.5 6.8 8.5 11.5-1.8 4-7.5 1.8-8.5-4.8"/><circle cx="14" cy="19" r="1.8" stroke-width="1.1"/><circle cx="34" cy="19" r="1.8" stroke-width="1.1"/></svg>`;
const tulip = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M24 24.5V44"/><path d="M24 41.5c-5.5-2.2-9-6.8-9.5-12.5 4.8.6 8 4.4 9.5 8.8M24 41.5c5.5-2.2 9-6.8 9.5-12.5-4.8.6-8 4.4-9.5 8.8"/><path d="M16 14.5c0 5.5 3.6 9.8 8 9.8s8-4.3 8-9.8V8.5l-4.5 3.8L24 5.5l-3.5 6.8L16 8.5z"/></svg>`;
const mimosa = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M24 44c0-10 2.5-19.5 8.5-30M25.5 33l-9.5-6M27.8 25l8-3.5M26.5 29l-6-4"/><circle class="glow" cx="32.5" cy="12" r="2.8"/><circle class="glow" cx="25.5" cy="15" r="2.4"/><circle cx="16.5" cy="24.5" r="2.6"/><circle class="glow" cx="36" cy="20" r="2.3"/><circle cx="20.5" cy="20.8" r="2.2"/><circle cx="12.5" cy="28" r="2"/></svg>`;

export default {
  kind: 'decor',
  id: 'womens-day',
  title: '8 Марта',
  dates: { from: '03-05', to: '03-09' },
  strings: { '8 Марта': { uk: '8 Березня', en: '8 March' } },
  items: [
    { svg: petal, zone: 'sides', count: 6, size: [14, 24], motion: 'fall', speed: 18 },
    { svg: butterfly, zone: 'edges', count: 3, size: [20, 30], motion: 'float', speed: 6 },
    { svg: tulip, zone: 'bottom', count: 3, size: [30, 42], motion: 'sway', speed: 6.8 },
    { svg: mimosa, zone: 'bottom', count: 2, size: [32, 42], motion: 'none' },
  ],
};
