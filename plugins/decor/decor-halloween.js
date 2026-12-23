const bat = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><g class="bat-wing-l"><path d="M20.6 22.5c-5-5-11-6-16.5-2.5 2.8 2 3.8 5.2 2.5 8.5 3.2-1.5 6.5-1 9 1.5 1.8-2.2 3.8-2.5 5.4-1.5"/></g><g class="bat-wing-r"><path d="M27.4 22.5c5-5 11-6 16.5-2.5-2.8 2-3.8 5.2-2.5 8.5-3.2-1.5-6.5-1-9 1.5-1.8-2.2-3.8-2.5-5.4-1.5"/></g><path d="M20.5 21l-1.5-4.5 3.5 2.5h3l3.5-2.5-1.5 4.5"/><ellipse cx="24" cy="24.5" rx="3.4" ry="5.5"/><circle class="glow" cx="22.8" cy="22.5" r="0.9" fill="currentColor" stroke="none"/><circle class="glow" cx="25.2" cy="22.5" r="0.9" fill="currentColor" stroke="none"/></svg>`;
const ghost = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M12 39V22a12 12 0 0 1 24 0v17l-4-3.5-4 3.5-4-3.5-4 3.5-4-3.5z"/><path d="M12 24c-3.5-.5-5.5 1.8-4.5 4.2M36 24c3.5-.5 5.5 1.8 4.5 4.2"/><ellipse class="glow" cx="19.5" cy="20.5" rx="1.8" ry="2.6" fill="currentColor" stroke="none"/><ellipse class="glow" cx="28.5" cy="20.5" rx="1.8" ry="2.6" fill="currentColor" stroke="none"/><path d="M22 26.8c1 1.5 3 1.5 4 0" stroke-width="1.2"/></svg>`;
const web = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.15" stroke-linecap="round"><path d="M36 12L4 6M36 12L6 24M36 12L16 40M36 12L34 44M36 12L48 0M36 12L32 0M36 12L48 16"/><path d="M27 10.5Q29 15 26 17Q28 20 27 22Q30 22 33 20" stroke-width="0.95"/><path d="M19 9Q21 17 17 20Q20 25 22 29Q28 29 35 28" stroke-width="0.95"/><path d="M10 7.5Q13 18 11 22Q14 30 18 36Q26 36 34 36" stroke-width="0.9"/><circle class="glow" cx="26" cy="17" r="1" fill="currentColor" stroke="none"/><circle class="glow" cx="17" cy="20" r="0.9" fill="currentColor" stroke="none"/><g class="web-spider-dangle"><path d="M18 18v15" stroke-width="0.85"/><circle cx="18" cy="35" r="2.2" fill="currentColor" stroke="none"/><path d="M15.8 34l-2.5-1.5M15.8 35.5l-2.8.8M20.2 34l2.5-1.5M20.2 35.5l2.8.8" stroke-width="0.85"/></g></svg>`;
const pumpkin = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M24 14c0-4 2-6.5 5-7.5M21.5 14.5c1-3.5 3-5.2 5-5.8"/><path d="M18 14.5c-7 0-12 5.5-12 14s5 14 12 14c2.5 0 4.5-.8 6-2 1.5 1.2 3.5 2 6 2 7 0 12-5.5 12-14s-5-14-12-14c-2.5 0-4.5.8-6 2-1.5-1.2-3.5-2-6-2z"/><path d="M19 15c-3.5 4.5-4.5 21 0 26.5M29 15c3.5 4.5 4.5 21 0 26.5" stroke-width="1.1"/><g class="pumpkin-glow"><path d="M14.5 25l4-3.5 3 4zM33.5 25l-4-3.5-3 4zM24 27.5l-2 3.2h4z" fill="currentColor" stroke="none"/><path d="M14.5 33l3.2 2.8 3-2 3.3 2.2 3.3-2.2 3 2 3.2-2.8" fill="none" stroke="currentColor" stroke-width="1.5"/></g></svg>`;

export default {
  kind: 'decor',
  id: 'halloween',
  title: 'Хэллоуин',
  dates: { from: '10-25', to: '11-02' },
  strings: { 'Хэллоуин': { uk: 'Гелловін', en: 'Halloween' } },
  items: [
    { svg: bat, zone: 'top', count: 3, size: [22, 34], motion: 'drift', speed: 44 },
    { svg: ghost, zone: 'sides', count: 2, size: [24, 34], motion: 'float', speed: 6.5 },
    { svg: web, zone: 'corners', count: 2, size: [34, 44], motion: 'none', slots: [{r: '0px', t: '38px', w: 82}, {l: '0px', t: '38px', w: 82, flip: true}] },
    { svg: pumpkin, zone: 'bottom', count: 2, size: [34, 44], motion: 'none' },
  ],
};
