const salvo = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"><path d="M24 24l-2-17M24 24l11-12M24 24l17-2M24 24l13 12M24 24l2 18M24 24l-12 13M24 24l-17 1M24 24l-13-11"/><path d="M11 11l-1-6M11 11l6-1M11 11l5 5M11 11l-5 4"/><path d="M36 14l2-7M36 14l7-1M36 14l5 5M36 14l-5 5"/><circle class="glow" cx="22" cy="7" r="1.4" fill="currentColor" stroke="none"/><circle class="glow" cx="35" cy="12" r="1.3" fill="currentColor" stroke="none"/><circle class="glow" cx="41" cy="22" r="1.3" fill="currentColor" stroke="none"/><circle class="glow" cx="37" cy="36" r="1.4" fill="currentColor" stroke="none"/><circle class="glow" cx="26" cy="42" r="1.2" fill="currentColor" stroke="none"/><circle class="glow" cx="12" cy="37" r="1.3" fill="currentColor" stroke="none"/><circle class="glow" cx="7" cy="25" r="1.3" fill="currentColor" stroke="none"/><circle class="glow" cx="11" cy="13" r="1.4" fill="currentColor" stroke="none"/></svg>`;
const peony = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M24 24c0-6-1.5-11-4-14.5M24 24c4-5 8-8 12.5-9.5M24 24c6-1.5 11-.5 14 2.5M24 24c4.5 4 7.5 8 9 12.5M24 24c0 6-1.5 11-4 14.5M24 24c-4.5 4-8.5 6.5-13.5 7.5M24 24c-5.5 0-10.5-2-14-5.5M24 24c-4-4.5-6.5-9-7-14"/><circle class="glow" cx="20" cy="9.5" r="1.4" fill="currentColor" stroke="none"/><circle class="glow" cx="36.5" cy="14.5" r="1.3" fill="currentColor" stroke="none"/><circle class="glow" cx="38" cy="26.5" r="1.3" fill="currentColor" stroke="none"/><circle class="glow" cx="33" cy="36.5" r="1.2" fill="currentColor" stroke="none"/><circle class="glow" cx="20" cy="38.5" r="1.3" fill="currentColor" stroke="none"/><circle class="glow" cx="10.5" cy="31.5" r="1.2" fill="currentColor" stroke="none"/><circle class="glow" cx="10" cy="18.5" r="1.3" fill="currentColor" stroke="none"/></svg>`;
const spark = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><path d="M24 44c0-10 1.2-19 2.5-27"/><path d="M26.5 17c-3-4-7-6-11.5-5.5M26.5 17c1.5-5.5 5-9 10-9.5M26.5 17c4.5-2 8.5-.5 11.5 2.5M26.5 17c-4.5.5-8 2.8-10 6" stroke-width="1.2"/><circle class="glow" cx="15" cy="11.5" r="1.5" fill="currentColor" stroke="none"/><circle class="glow" cx="36.5" cy="7.5" r="1.5" fill="currentColor" stroke="none"/><circle class="glow" cx="38" cy="19.5" r="1.3" fill="currentColor" stroke="none"/></svg>`;

export default {
  kind: 'decor',
  id: 'fireworks',
  title: 'Салют',
  strings: { 'Салют': { uk: 'Салют', en: 'Fireworks' } },
  items: [
    { svg: salvo, zone: 'top', count: 3, size: [36, 44], motion: 'twinkle', speed: 3.8 },
    { svg: peony, zone: 'edges', count: 2, size: [28, 38], motion: 'twinkle', speed: 4.4 },
    { svg: spark, zone: 'sides', count: 3, size: [18, 28], motion: 'rise', speed: 15 },
  ],
};
