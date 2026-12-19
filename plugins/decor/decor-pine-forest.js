const pine = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M23.5 44V10M24.5 44V10M17 44h14"/><g class="pine-crown-breeze"><path d="M24 6c-1.5 4-4.2 7.2-6.8 9 2.2-.3 4.5-1.2 6.8-2.4 2.3 1.2 4.6 2.1 6.8 2.4-2.6-1.8-5.3-5-6.8-9zM24 14c-3.5 4-7.5 6.8-10.8 8.2 3.6-.2 7.2-1.2 10.8-2.8 3.6 1.6 7.2 2.6 10.8 2.8-3.3-1.4-7.3-4.2-10.8-8.2zM24 22.5c-4.5 4.2-9.5 7.4-13.5 9 4.5-.2 9-1.4 13.5-3.4 4.5 2 9 3.2 13.5 3.4-4-1.6-9-4.8-13.5-9zM24 31.2c-5 4.2-11 7.2-15.5 8.8 5.2-.3 10.5-1.6 15.5-3.8 5 2.2 10.3 3.5 15.5 3.8-4.5-1.6-10.5-4.6-15.5-8.8z"/></g></svg>`;
const pineTall = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M23.5 44V6M24.5 44V6M19 44h10"/><g class="pine-crown-breeze"><path d="M24 4c-1.8 3.8-4 6.5-5.5 7.8 2-.2 3.8-.9 5.5-1.8 1.7.9 3.5 1.6 5.5 1.8-1.5-1.3-3.7-4-5.5-7.8zM24 12c-2.8 4-5.8 6.8-8.2 8 3-.2 5.7-1 8.2-2.2 2.5 1.2 5.2 2 8.2 2.2-2.4-1.2-5.4-4-8.2-8zM24 20.5c-3.5 4.2-7.2 7.2-10.5 8.4 3.8-.2 7.2-1.2 10.5-2.6 3.3 1.4 6.7 2.4 10.5 2.6-3.3-1.2-7-4.2-10.5-8.4zM24 29c-4.2 4.2-8.5 7-12 8.2 4.4-.2 8.4-1.2 12-2.8 3.6 1.6 7.6 2.6 12 2.8-3.5-1.2-7.8-4-12-8.2z"/></g></svg>`;
const pineSmall = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M24 44V20M18 44h12"/><g class="pine-crown-breeze"><path d="M24 16c-3 5-6.5 8.2-9.5 9.8 3.5-.3 6.6-1.4 9.5-3 2.9 1.6 6 2.7 9.5 3-3-1.6-6.5-4.8-9.5-9.8zM24 26c-4.5 5-9.2 8.5-13 10.2 4.8-.3 9-1.6 13-3.5 4 1.9 8.2 3.2 13 3.5-3.8-1.7-8.5-5.2-13-10.2z"/></g></svg>`;
const snow = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M24 6l15.6 9v18L24 42 8.4 33V15z"/><path d="M24 14l8.6 5v10L24 34l-8.6-5V19z"/><path d="M24 6v36M8.4 15l31.2 18M8.4 33l31.2-18"/><circle class="glow" cx="24" cy="24" r="1.8" fill="currentColor" stroke="none"/></svg>`;

export default {
  kind: 'decor',
  id: 'pine-forest',
  title: 'Хвойный лес',
  strings: { 'Хвойный лес': { uk: 'Хвойний ліс', en: 'Pine forest' } },
  items: [
    { svg: pine, zone: 'bottom', count: 2, size: [32, 44], motion: 'none' },
    { svg: pineTall, zone: 'bottom', count: 2, size: [34, 44], motion: 'none' },
    { svg: pineSmall, zone: 'bottom', count: 2, size: [20, 30], motion: 'none' },
    { svg: snow, zone: 'sides', count: 5, size: [12, 20], motion: 'fall', speed: 22 },
  ],
};
