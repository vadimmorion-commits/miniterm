const flake = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M24 5v38M7.5 14.5l33 19M7.5 33.5l33-19"/><path d="M19 9l5 5 5-5M19 39l5-5 5 5M36.5 12l-3.5 6.8 6.8 3.2M11.5 12l3.5 6.8L8.2 22M36.5 36l-3.5-6.8 6.8-3.2M11.5 36l3.5-6.8L8.2 26"/><circle class="glow" cx="24" cy="24" r="2" fill="currentColor" stroke="none"/></svg>`;
const crystal = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M24 6l15.6 9v18L24 42 8.4 33V15z"/><path d="M24 14l8.6 5v10L24 34l-8.6-5V19z"/><path d="M24 6v36M8.4 15l31.2 18M8.4 33l31.2-18"/><circle class="glow" cx="24" cy="24" r="1.8" fill="currentColor" stroke="none"/></svg>`;
const iceStar = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M24 4v40M4 24h40M10 10l28 28M38 10L10 38"/><path d="M21 11l3 3 3-3M21 37l3-3 3 3M11 21l3 3-3 3M37 21l-3 3 3 3"/><circle class="glow" cx="24" cy="24" r="2.2"/></svg>`;
const tree = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path class="glow" d="M24 2v7M20.5 5.5h7M21.8 3.3l4.4 4.4M26.2 3.3l-4.4 4.4" stroke-width="1.3"/><path d="M24 9c-1.8 4-4.5 6.8-7.5 8.5 2-.1 3.8-.5 5.2-1.1-2.5 4-6.2 6.8-10 8.5 2.4-.2 4.5-.6 6.4-1.3-3.2 4.4-7.2 7.5-11.6 9.4 4.2-.4 7.8-1.4 10.5-2.8-3.4 4.2-6.8 6.8-11 8.8h36c-4.2-2-7.6-4.6-11-8.8 2.7 1.4 6.3 2.4 10.5 2.8-4.4-1.9-8.4-5-11.6-9.4 1.9.7 4 1.1 6.4 1.3-3.8-1.7-7.5-4.5-10-8.5 1.4.6 3.2 1 5.2 1.1-3-1.7-5.7-4.5-7.5-8.5z"/><path d="M17.5 22.8c4.2 1.8 9 1.8 13.5 0M13 31.2c6.8 2.6 15.2 2.6 22 0" stroke-width="1.1"/><path d="M21.8 39v5M26.2 39v5M18 44h12"/><circle class="glow" cx="20.5" cy="19.5" r="1.5" fill="currentColor" stroke="none"/><circle class="glow" cx="28" cy="27.2" r="1.6" fill="currentColor" stroke="none"/><circle class="glow" cx="18.2" cy="35" r="1.7" fill="currentColor" stroke="none"/><circle class="glow" cx="30.5" cy="35.6" r="1.5" fill="currentColor" stroke="none"/></svg>`;

export default {
  kind: 'decor',
  id: 'winter-holidays',
  title: 'Рождество и Новый год',
  dates: { from: '12-20', to: '01-10' },
  strings: { 'Рождество и Новый год': { uk: 'Різдво та Новий рік', en: 'Christmas and New Year' } },
  items: [
    { svg: flake, zone: 'sides', count: 4, size: [16, 26], motion: 'fall', speed: 19 },
    { svg: crystal, zone: 'sides', count: 3, size: [15, 24], motion: 'fall', speed: 22 },
    { svg: iceStar, zone: 'sides', count: 3, size: [14, 22], motion: 'fall', speed: 20 },
    { svg: tree, zone: 'bottom', count: 2, size: [36, 44], motion: 'none' },
  ],
};
