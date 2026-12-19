const flake = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5v19M3.8 7.25l16.4 9.5M3.8 16.75l16.4-9.5"/><path d="M10 4.3L12 6.2l2-1.9M10 19.7L12 17.8l2 1.9M19.7 9.9L17 9.1l.7-2.7M4.3 9.9L7 9.1l-.7-2.7M19.7 14.1L17 14.9l.7 2.7M4.3 14.1L7 14.9l-.7 2.7"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/></svg>`;
const star = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5Q12 12 20.5 12Q12 12 12 21.5Q12 12 3.5 12Q12 12 12 2.5Z"/><circle cx="18.5" cy="5.5" r="0.9" fill="currentColor" stroke="none"/><circle cx="5.5" cy="18.5" r="0.7" fill="currentColor" stroke="none"/></svg>`;
const bell = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M10.6 4.8a1.4 1.4 0 0 1 2.8 0"/><path d="M7 12.2C7 8.4 9.2 5.4 12 5.4s5 3 5 6.8c0 2.3 1 3.9 2.2 5H4.8c1.2-1.1 2.2-2.7 2.2-5z"/><path d="M9.4 11c.2-1.5.7-2.6 1.5-3.2"/><path d="M10.1 17.2a1.9 1.9 0 0 0 3.8 0"/></svg>`;
const tree = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 1.6v3.2M10.4 3.2h3.2"/><path d="M12 5.2L15.4 9.6H13.3L17.4 14.2H15.1L19.4 18.6H4.6L8.9 14.2H6.6L10.7 9.6H8.6Z"/><path d="M10.8 18.6v2.8M13.2 18.6v2.8M9.5 21.4h5"/><circle cx="11.2" cy="11.5" r="0.85" fill="currentColor" stroke="none"/><circle cx="14.2" cy="15.2" r="0.85" fill="currentColor" stroke="none"/><circle cx="9" cy="16.8" r="0.85" fill="currentColor" stroke="none"/></svg>`;

export default {
  kind: 'decor',
  id: 'winter-holidays',
  title: 'Рождество и Новый год',
  dates: { from: '12-20', to: '01-10' },
  strings: { 'Рождество и Новый год': { uk: 'Різдво та Новий рік', en: 'Christmas and New Year' } },
  items: [
    { svg: flake, zone: 'sides', count: 8, size: [14, 28], motion: 'fall', speed: 18 },
    { svg: star, zone: 'edges', count: 6, size: [12, 20], motion: 'twinkle', speed: 3.5 },
    { svg: bell, zone: 'top', count: 3, size: [16, 24], motion: 'sway', speed: 4.5 },
    { svg: tree, zone: 'corners', count: 2, size: [30, 44], motion: 'none' },
  ],
};
