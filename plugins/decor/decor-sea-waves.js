const waveCrest = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M2 30c5.5-7 11-7 16.5 0s11 7 16.5 0 8-7 11-3.2"/><path d="M6 37c4.5-4.5 9-4.5 13.5 0s9 4.5 13.5 0 7-4 10-1.5" stroke-width="1.2"/></svg>`;
const sun = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle class="glow" cx="24" cy="24" r="7.5"/><path class="glow" d="M24 6v6M24 36v6M6 24h6M36 24h6M11.3 11.3l4.2 4.2M32.5 32.5l4.2 4.2M36.7 11.3l-4.2 4.2M15.5 32.5l-4.2 4.2"/><path d="M17.2 7.4l1.5 3.6M30.8 7.4l-1.5 3.6M40.6 17.2l-3.6 1.5M40.6 30.8l-3.6-1.5M30.8 40.6l-1.5-3.6M17.2 40.6l1.5-3.6M7.4 30.8l3.6-1.5M7.4 17.2l3.6 1.5" stroke-width="1.1"/></svg>`;
const gull = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 26c5-7 12-7 18 1 6-8 13-8 18-1"/></svg>`;

export default {
  kind: 'decor',
  id: 'sea-waves',
  title: 'Морские волны',
  strings: { 'Морские волны': { uk: 'Морські хвилі', en: 'Sea waves' } },
  items: [
    { svg: waveCrest, zone: 'bottom', count: 4, size: [34, 44], motion: 'wave', speed: 8 },
    { svg: sun, zone: 'top', count: 1, size: [32, 42], motion: 'twinkle', speed: 6.5 },
    { svg: gull, zone: 'top', count: 2, size: [18, 28], motion: 'drift', speed: 48 },
  ],
};
