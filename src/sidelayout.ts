/**
 * Smart layout of the left sidebar: chat tabs on top, plugin section (saved HTTP requests) below.
 * - the splitter between them can be dragged (double-click = back to automatic);
 * - in automatic mode the area you are working in gets priority, the other one is squeezed;
 * - rows that do not fit are folded into a "ещё N" popup; picking one jumps straight to it.
 * Rows take part by having class `fitrow` (+ optional data-label); a row is "current" when it
 * has class `active` or `cur`. Picking from the popup just clicks the row.
 */
import { t } from './i18n';
export type Area = 'chat' | 'req';
interface Opts {
  side: HTMLElement; head: HTMLElement; tablist: HTMLElement; split: HTMLElement; plug: HTMLElement;
  getSplit(): number | null; setSplit(v: number | null): void;
}
const MIN = 96;
const MORE_H = 30;
const isCur = (r: HTMLElement) => r.classList.contains('active') || r.classList.contains('cur');

export function initSideLayout(o: Opts) {
  let area: Area = 'chat';
  let raf = 0;
  const obs = new MutationObserver(() => schedule());
  const watch = () => { obs.observe(o.tablist, { childList: true, subtree: true }); obs.observe(o.plug, { childList: true, subtree: true }); };
  let pop: HTMLElement | null = null;
  const closePop = () => { pop?.remove(); pop = null; };

  function openPop(btn: HTMLElement, rows: HTMLElement[]) {
    closePop();
    const p = document.createElement('div'); p.className = 'fitpop';
    for (const r of rows) {
      const it = document.createElement('div'); it.className = 'fitpop-i';
      it.textContent = r.dataset.label || (r.textContent ?? '').trim();
      it.onclick = () => { closePop(); r.click(); };
      p.append(it);
    }
    document.body.append(p); pop = p;
    const b = btn.getBoundingClientRect();
    p.style.left = Math.max(8, Math.min(b.left, window.innerWidth - p.offsetWidth - 8)) + 'px';
    const below = window.innerHeight - b.bottom;
    if (below > p.offsetHeight + 8 || below > b.top) { p.style.top = b.bottom + 4 + 'px'; p.style.maxHeight = below - 12 + 'px'; }
    else { p.style.bottom = window.innerHeight - b.top + 4 + 'px'; p.style.maxHeight = b.top - 12 + 'px'; }
  }
  window.addEventListener('mousedown', e => { if (pop && !pop.contains(e.target as Node)) closePop(); }, true);
  window.addEventListener('keydown', e => { if (e.key === 'Escape') closePop(); }, true);

  function reset(c: HTMLElement): HTMLElement[] {
    c.querySelectorAll('.fitmore').forEach(x => x.remove());
    const rows = [...c.querySelectorAll<HTMLElement>('.fitrow')];
    rows.forEach(r => { r.hidden = false; });
    return rows;
  }

  function fit(c: HTMLElement, rows: HTMLElement[]) {
    if (!rows.length) return;
    const room = c.clientHeight - 6;
    const last = rows[rows.length - 1];
    if (last.offsetTop + last.offsetHeight <= room) return;
    const tops = rows.map(r => r.offsetTop);
    const hs = rows.map((r, i) => (i < rows.length - 1 ? tops[i + 1] - tops[i] : r.offsetHeight));
    const budget = room - MORE_H - tops[0];
    const ai = rows.findIndex(isCur);
    let used = ai >= 0 ? hs[ai] : 0;
    let stop = false;
    const hide: HTMLElement[] = [];
    rows.forEach((r, i) => {
      if (i === ai) return;
      if (!stop && used + hs[i] <= budget) used += hs[i];
      else { stop = true; hide.push(r); }
    });
    hide.forEach(r => { r.hidden = true; });
    const items = hide.filter(r => !r.classList.contains('sgrp'));
    if (!items.length) return;
    const more = document.createElement('div'); more.className = 'fitmore';
    more.textContent = t('⋯ ещё {n} ▾', { n: items.length });
    more.onclick = () => openPop(more, items);
    c.append(more);
  }

  function layout() {
    raf = 0;
    if (o.side.hidden) return;
    obs.disconnect();
    // collapsing/expanding the panel below resets inner scrollers (tool trees): remember and put back
    const keep = [...o.plug.querySelectorAll<HTMLElement>('[data-keepscroll]')].map(e => [e, e.scrollTop] as const);
    const restore = () => { for (const [e, t] of keep) if (e.scrollTop !== t) e.scrollTop = t; };
    const plugOn = !o.plug.hidden;
    o.split.hidden = !plugOn;
    const crows = reset(o.tablist);
    const prows = plugOn ? reset(o.plug) : [];
    o.tablist.style.flex = 'none'; o.tablist.style.height = 'auto';
    o.plug.style.flex = 'none'; o.plug.style.height = 'auto';
    const avail = o.side.clientHeight - o.head.offsetHeight - (plugOn ? o.split.offsetHeight : 0);
    if (!plugOn) {
      o.tablist.style.flex = '1 1 0'; o.tablist.style.height = '';
      o.plug.style.flex = ''; o.plug.style.height = '';
      fit(o.tablist, crows);
      watch(); obs.takeRecords(); restore();
      return;
    }
    const natC = o.tablist.offsetHeight, natR = o.plug.offsetHeight;
    let chatH: number;
    const frac = o.getSplit();
    if (frac != null) chatH = Math.round(Math.min(avail - MIN, Math.max(MIN, frac * avail)));
    else if (natC + natR <= avail) chatH = natC;
    else if (area === 'chat') chatH = Math.min(natC, avail - Math.min(natR, MIN));
    else chatH = avail - Math.min(natR, avail - Math.min(natC, MIN));
    chatH = Math.max(Math.min(natC, MIN), chatH);
    o.tablist.style.flex = `0 0 ${chatH}px`; o.tablist.style.height = '';
    o.plug.style.flex = '1 1 0'; o.plug.style.height = '';
    fit(o.tablist, crows);
    fit(o.plug.querySelector<HTMLElement>('.sideplug-sec:not([hidden])') ?? o.plug, prows);
    watch(); obs.takeRecords(); restore();
  }
  function schedule() { if (!raf) raf = requestAnimationFrame(layout); }

  // priority follows where the user is working
  window.addEventListener('mousedown', e => {
    const t = e.target as HTMLElement;
    const a: Area | null = t.closest('#sideplug, #tools') ? 'req' : t.closest('#main, #tablist') ? 'chat' : null;
    if (a && a !== area) { area = a; schedule(); }
  }, true);

  // splitter
  o.split.addEventListener('mousedown', ev => {
    ev.preventDefault();
    const move = (m: MouseEvent) => {
      const top = o.tablist.getBoundingClientRect().top;
      const avail = o.side.clientHeight - o.head.offsetHeight - o.split.offsetHeight;
      o.setSplit(Math.min(0.9, Math.max(0.1, (m.clientY - top) / avail)));
      schedule();
    };
    const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); };
    window.addEventListener('mousemove', move); window.addEventListener('mouseup', up);
  });
  o.split.addEventListener('dblclick', () => { o.setSplit(null); schedule(); });

  new ResizeObserver(() => schedule()).observe(o.side);
  watch();
  schedule();
  return { schedule, setArea: (a: Area) => { area = a; schedule(); } };
}
