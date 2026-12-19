const palm = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M18 44c1.2-10 3.8-20 8.5-28M21.5 44c1.2-9.5 3.5-19 7.8-27M12 44c4-2.5 11-2.5 15.5 0"/><circle cx="25" cy="18.2" r="1.4" fill="currentColor" stroke="none"/><circle cx="28.2" cy="18.8" r="1.4" fill="currentColor" stroke="none"/><g class="frond-breeze"><path d="M27.5 16c-6-5-13.5-6.5-21-3.5M27.5 16c-5-8-11-11.5-18-10M27.5 16c2.5-8.5 8-12.5 15-10.5M27.5 16c7-5.5 13-5.5 17-1.5M27.5 16c6.5-1 11.5 2 14.5 7.5M27.5 16c-6.5.5-12 4.5-14.5 10.5"/></g></svg>`;
const palmTall = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M25 44c-.5-12-1.5-23-2.5-31M28 44c-.5-12-1.4-23-2.4-31M18 44h16"/><circle cx="22.8" cy="15" r="1.3" fill="currentColor" stroke="none"/><circle cx="25.8" cy="15.4" r="1.3" fill="currentColor" stroke="none"/><g class="frond-breeze" style="transform-origin:24px 13px"><path d="M24 13c-6-4-12.5-4.5-18-1.5M24 13c-5-6.5-10.5-8.5-16-7M24 13c3-7 8.5-9.5 15-7M24 13c6.5-4 12.5-3 16.5 1.5M24 13c6 1 10.5 4.5 12.5 9.5M24 13c-5.5 2-9.5 6-11 11"/></g></svg>`;
const palmLean = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M33 44c-3-8-7.5-16-14-24M30 44c-3-7.5-7-15-13-22.5M24 44h16"/><circle cx="19" cy="21" r="1.3" fill="currentColor" stroke="none"/><g class="frond-breeze" style="transform-origin:18px 19px"><path d="M18 19c-5-4-10.5-5-15-2M18 19c-2-7-6-10-11-10M18 19c4-6 10-7.5 16-4.5M18 19c7-1.5 12.5 1 15.5 6M18 19c-4.5 2.5-7.5 7-8 12"/></g></svg>`;
const rain = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"><path d="M27 6l-6 18M34 22l-5 15M18 20l-5 14"/></svg>`;

export default {
  kind: 'decor',
  id: 'jungle',
  title: 'Джунгли',
  strings: { 'Джунгли': { uk: 'Джунглі', en: 'Jungle' } },
  items: [
    { svg: palm, zone: 'bottom', count: 1, size: [36, 44], motion: 'none' },
    { svg: palmTall, zone: 'bottom', count: 1, size: [38, 44], motion: 'none' },
    { svg: palmLean, zone: 'bottom', count: 1, size: [30, 40], motion: 'none' },
    { svg: rain, zone: 'top', count: 8, size: [16, 26], motion: 'rain', speed: 9 },
  ],
};
