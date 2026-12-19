const firework = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"><path d="M24 24l-2-17M24 24l11-12M24 24l17-2M24 24l13 12M24 24l2 18M24 24l-12 13M24 24l-17 1M24 24l-13-11"/><path d="M11 11l-1-6M11 11l6-1M11 11l5 5M11 11l-5 4"/><path d="M36 14l2-7M36 14l7-1M36 14l5 5M36 14l-5 5"/><circle class="glow" cx="22" cy="7" r="1.4" fill="currentColor" stroke="none"/><circle class="glow" cx="35" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle class="glow" cx="41" cy="22" r="1.3" fill="currentColor" stroke="none"/><circle class="glow" cx="37" cy="36" r="1.4" fill="currentColor" stroke="none"/><circle class="glow" cx="26" cy="42" r="1.2" fill="currentColor" stroke="none"/><circle class="glow" cx="12" cy="37" r="1.3" fill="currentColor" stroke="none"/><circle class="glow" cx="7" cy="25" r="1.3" fill="currentColor" stroke="none"/><circle class="glow" cx="11" cy="13" r="1.4" fill="currentColor" stroke="none"/></svg>`;
const bubbles = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><circle cx="24" cy="16" r="5.5"/><path d="M21.5 13.5a3.5 3.5 0 0 1 2.8-1" stroke-width="1.1"/><circle cx="15" cy="29" r="3.6"/><circle class="glow" cx="31" cy="27" r="2.2"/><circle cx="23" cy="37" r="2.8"/><circle class="glow" cx="30" cy="10" r="1.3" fill="currentColor" stroke="none"/></svg>`;
const champagne = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M16 14l-3.2 11.5a4.6 4.6 0 0 0 8.9 2.4L24.8 16.4M17.2 31.3L14.2 42M9.5 41l8.6 2.3"/><path d="M32 14l3.2 11.5a4.6 4.6 0 0 1-8.9 2.4L23.2 16.4M30.8 31.3l3 10.7M38.5 41l-8.6 2.3"/><path d="M13.5 23.2c2.5.8 5.2.8 7.6 0M26.9 23.2c2.5.8 5.2.8 7.6 0" stroke-width="1.1"/><circle class="glow" cx="22.5" cy="9.5" r="1.3" fill="currentColor" stroke="none"/><circle class="glow" cx="26.5" cy="6.5" r="1.1" fill="currentColor" stroke="none"/><path class="glow" d="M24 10V4M20.5 11.5l-2.5-3M27.5 11.5l2.5-3" stroke-width="1.2"/></svg>`;
const clock = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="24" cy="26" r="16.5"/><circle cx="24" cy="26" r="13.5" stroke-width="1.1"/><path d="M20 7.5h8M24 7.5v2M14 41.5l-2.5 3.5M34 41.5l2.5 3.5"/><path d="M24 14.5v2M24 35.5v2M12.5 26h2M33.5 26h2M18.3 16l1 1.7M29.7 16l-1 1.7M18.3 36l1-1.7M29.7 36l-1-1.7"/><path d="M24 26v-9.5" stroke-width="1.8"/><path d="M24 26l-5-7.5" stroke-width="1.6"/><circle class="glow" cx="24" cy="26" r="1.6" fill="currentColor" stroke="none"/><circle class="glow" cx="24" cy="7.5" r="1.5" fill="currentColor" stroke="none"/></svg>`;

export default {
  kind: 'decor',
  id: 'new-year',
  title: 'Новый год',
  dates: { from: '12-25', to: '01-10' },
  strings: { 'Новый год': { uk: 'Новий рік', en: 'New Year' } },
  items: [
    { svg: firework, zone: 'top', count: 3, size: [36, 44], motion: 'twinkle', speed: 3.8 },
    { svg: bubbles, zone: 'sides', count: 5, size: [16, 26], motion: 'rise', speed: 18 },
    { svg: champagne, zone: 'bottom', count: 1, size: [38, 44], motion: 'none' },
    { svg: clock, zone: 'bottom', count: 1, size: [38, 44], motion: 'none' },
  ],
};
