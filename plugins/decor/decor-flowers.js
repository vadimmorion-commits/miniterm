const daisy = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M24 24.5V44M24 38c-4.5 0-7.2-2.5-7.5-5.5 3.6.4 6.4 2.2 7.5 5.5zM24 35c4.2 0 6.8-2.2 7.2-5-3.4.3-6 2-7.2 5z"/><circle class="glow" cx="24" cy="16.5" r="3.8"/><path d="M24 12.7c-2.2-6.5 2.2-6.5 0 0zM24 20.3c-2.2 6.5 2.2 6.5 0 0zM20.2 16.5c-6.5-2.2-6.5 2.2 0 0zM27.8 16.5c6.5-2.2 6.5 2.2 0 0zM21.3 13.8c-5.8-3.8-3.5-6.1 0 0zM26.7 13.8c3.8-5.8 6.1-3.5 0 0zM21.3 19.2c-3.8 5.8-6.1 3.5 0 0zM26.7 19.2c5.8 3.8 3.5 6.1 0 0z"/></svg>`;
const wildflower = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M24 44c0-13-3-22-9.5-28.5"/><path d="M14.5 15.5c2-4.2 6.5-5.5 11-2.5-3.5 3.8-7.5 4.8-11 2.5z"/><path d="M23.5 28c4-1.2 7.2-3.5 8-7-3.8-.4-6.6 1.8-8 7zM23 36c-4-.6-7-2.6-8.2-5.6 3.6-.6 6.8 1.2 8.2 5.6z"/></svg>`;
const blossom = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="24" cy="14" r="5"/><circle cx="33.5" cy="20.8" r="5"/><circle cx="29.8" cy="32" r="5"/><circle cx="18.2" cy="32" r="5"/><circle cx="14.5" cy="20.8" r="5"/><circle class="glow" cx="24" cy="24" r="2.6" fill="currentColor" stroke="none"/></svg>`;

export default {
  kind: 'decor',
  id: 'flowers',
  title: 'Цветы',
  strings: { 'Цветы': { uk: 'Квіти', en: 'Flowers' } },
  items: [
    { svg: daisy, zone: 'bottom', count: 3, size: [28, 42], motion: 'sway', speed: 7.5 },
    { svg: wildflower, zone: 'bottom', count: 3, size: [26, 38], motion: 'none' },
    { svg: blossom, zone: 'sides', count: 4, size: [14, 24], motion: 'fall', speed: 22 },
  ],
};
